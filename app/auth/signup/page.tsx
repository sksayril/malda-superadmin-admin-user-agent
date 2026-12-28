"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  CreditCard,
  FileImage,
  KeyRound,
  Loader2,
  UploadCloud,
  UserCheck,
} from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";
import { useToast } from "@/components/ui/ToastProvider";
import { cn, formatINR } from "@/lib/utils";

interface PublicPlan {
  _id: string;
  name: string;
  entryFeeMinor?: number;
  perShareValueMinor?: number;
  maxShares?: number;
  feeMinor: number;
  validityMonths: number;
}

async function uploadKycFileToS3(file: File): Promise<{ key: string; mimeType: string; sizeBytes: number }> {
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch("/api/uploads/public-kyc", {
    method: "POST",
    body: formData,
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    throw new Error(json.message || "Failed to upload KYC document");
  }
  return {
    key: json.data.key,
    mimeType: json.data.mimeType || file.type,
    sizeBytes: json.data.sizeBytes || file.size,
  };
}

function SignupFormInner() {
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const initialRole = searchParams.get("role") === "SUPER_ADMIN" ? "SUPER_ADMIN" : "CUSTOMER";
  const [role, setRole] = useState<"CUSTOMER" | "SUPER_ADMIN">(initialRole);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    bootstrapKey: "",
    agentCode: "",
    address: "",
    city: "",
    state: "",
    nomineeName: "",
    nomineeRelation: "",
    panNumber: "",
    aadhaarNumber: "",
  });

  const [panFile, setPanFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);

  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [agentInfo, setAgentInfo] = useState<{
    businessId: string;
    name: string;
    branch?: { name: string; code: string };
  } | null>(null);

  const [registeredCustomer, setRegisteredCustomer] = useState<{
    customerId: string;
    businessId: string;
    branchName: string;
  } | null>(null);

  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [sharesCount, setSharesCount] = useState(1);
  const [paymentResult, setPaymentResult] = useState<{ membershipId: string; paymentReference: string } | null>(null);

  const [loading, setLoading] = useState(false);
  const [doneMsg, setDoneMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const code = form.agentCode.trim();
    const qs = code ? `?agentCode=${encodeURIComponent(code)}` : "";
    fetch(`/api/public/membership-plans${qs}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setPlans(j.data.plans || []);
          setAgentInfo(j.data.agentInfo || null);
          if (!selectedPlanId && j.data.plans?.length > 0) {
            setSelectedPlanId(j.data.plans[0]._id);
          }
        }
      })
      .catch(() => {});
  }, [form.agentCode, selectedPlanId]);

  async function handleSuperAdminSignup(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg("");
    setDoneMsg("");
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, role: "SUPER_ADMIN" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Signup failed");
        return;
      }
      setDoneMsg(json.message);
      toast({ title: "Super Admin created", type: "success" });
    } finally {
      setLoading(false);
    }
  }

  async function handleCustomerStep1(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    if (!panFile || !aadhaarFile) {
      setErrorMsg("Please upload both PAN Card photo and Aadhaar Card photo.");
      return;
    }

    setLoading(true);
    try {
      const [panUpload, aadhaarUpload, photoUpload] = await Promise.all([
        uploadKycFileToS3(panFile),
        uploadKycFileToS3(aadhaarFile),
        profilePhotoFile ? uploadKycFileToS3(profilePhotoFile) : Promise.resolve(null),
      ]);

      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          role: "CUSTOMER",
          profilePhotoS3Key: photoUpload?.key || "",
          panS3Key: panUpload.key,
          panMimeType: panUpload.mimeType,
          panSizeBytes: panUpload.sizeBytes,
          aadhaarS3Key: aadhaarUpload.key,
          aadhaarMimeType: aadhaarUpload.mimeType,
          aadhaarSizeBytes: aadhaarUpload.sizeBytes,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Registration failed");
        return;
      }

      setRegisteredCustomer({
        customerId: json.data.customerId,
        businessId: json.data.businessId,
        branchName: json.data.branchName,
      });
      toast({ title: "Details & KYC uploaded", description: "Now select your Membership Plan.", type: "success" });
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload or registration failed");
    } finally {
      setLoading(false);
    }
  }

  async function handlePlanPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!registeredCustomer || !selectedPlanId) return;
    setLoading(true);
    setErrorMsg("");
    try {
      const res = await fetch("/api/public/customer-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: registeredCustomer.customerId,
          planId: selectedPlanId,
          sharesCount,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Payment failed");
        return;
      }
      setPaymentResult({
        membershipId: json.data.membershipId,
        paymentReference: json.data.paymentReference,
      });
      toast({ title: "Payment submitted", description: "Sent to Branch Admin for approval.", type: "success" });
      setStep(3);
    } finally {
      setLoading(false);
    }
  }

  const activePlan = plans.find((p) => p._id === selectedPlanId);
  const entryMinor = activePlan ? activePlan.entryFeeMinor ?? activePlan.feeMinor : 0;
  const shareMinor = activePlan?.perShareValueMinor ?? 0;
  const maxShares = activePlan?.maxShares ?? 10;
  const totalPayableMinor = entryMinor + sharesCount * shareMinor;

  return (
    <AuthCard
      title={role === "SUPER_ADMIN" ? "Super Admin Setup / Signup" : "Customer / Member Registration"}
      subtitle={
        role === "SUPER_ADMIN"
          ? "Bootstrap Super Admin registration (requires setup key)"
          : step === 1
            ? "Step 1 of 2: Enter details, Agent code & upload PAN/Aadhaar"
            : step === 2
              ? "Step 2 of 2: Choose Membership Plan & Complete Payment"
              : "Registration Submitted for Branch Admin Approval"
      }
    >
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#2563EB]">
          <ArrowLeft className="h-3.5 w-3.5" />
          All Portals
        </Link>
        {role === "CUSTOMER" && (
          <span className="text-[11px] font-semibold text-[#2563EB]">Step {step} / 3</span>
        )}
      </div>

      {step === 1 && (
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 mb-4">
          <button
            type="button"
            onClick={() => {
              setRole("CUSTOMER");
              setErrorMsg("");
            }}
            className={cn(
              "rounded-lg py-2 text-xs font-semibold transition",
              role === "CUSTOMER" ? "bg-[#2563EB] text-white shadow-sm" : "text-slate-600"
            )}
          >
            Customer Signup
          </button>
          <button
            type="button"
            onClick={() => {
              setRole("SUPER_ADMIN");
              setErrorMsg("");
            }}
            className={cn(
              "rounded-lg py-2 text-xs font-semibold transition",
              role === "SUPER_ADMIN" ? "bg-[#2563EB] text-white shadow-sm" : "text-slate-600"
            )}
          >
            Super Admin Signup
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="mb-3 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">{errorMsg}</div>
      )}
      {doneMsg && (
        <div className="mb-3 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700">{doneMsg}</div>
      )}

      {role === "SUPER_ADMIN" ? (
        <form onSubmit={handleSuperAdminSignup} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="email"
            required
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="tel"
            required
            placeholder="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Password (min 8 chars)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="relative">
            <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="password"
              required
              placeholder="Bootstrap Setup Key"
              value={form.bootstrapKey}
              onChange={(e) => setForm({ ...form, bootstrapKey: e.target.value })}
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            Create Super Admin
          </button>
        </form>
      ) : step === 1 ? (
        <form onSubmit={handleCustomerStep1} className="space-y-3">
          {/* Agent Referral Code */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-1.5">
            <label className="block text-xs font-bold text-slate-800">Agent / Referral Code *</label>
            <div className="relative">
              <UserCheck className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#2563EB]" />
              <input
                type="text"
                required
                placeholder="e.g. AGT-1001"
                value={form.agentCode}
                onChange={(e) => setForm({ ...form, agentCode: e.target.value.toUpperCase() })}
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm uppercase"
              />
            </div>
            {agentInfo && (
              <p className="text-[11px] font-semibold text-emerald-700">
                ✓ Agent: {agentInfo.name} • Branch: {agentInfo.branch?.name} ({agentInfo.branch?.code})
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              placeholder="Full Name *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="tel"
              required
              placeholder="Mobile Number *"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email Address *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Password (min 8) *"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <input
            type="text"
            required
            placeholder="Full Address *"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />

          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="text"
              required
              placeholder="City *"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="State *"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Nominee Name"
              value={form.nomineeName}
              onChange={(e) => setForm({ ...form, nomineeName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Nominee Relation"
              value={form.nomineeRelation}
              onChange={(e) => setForm({ ...form, nomineeRelation: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          {/* PAN & Aadhaar Numbers + Photo Uploads */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
            <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <FileImage className="h-3.5 w-3.5 text-[#2563EB]" />
              KYC Details & Document Photos (AWS S3 Secure Upload)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <input
                  type="text"
                  required
                  placeholder="PAN Number (e.g. ABCDE1234F)"
                  value={form.panNumber}
                  onChange={(e) => setForm({ ...form, panNumber: e.target.value.toUpperCase() })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs uppercase"
                />
                <label className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 cursor-pointer hover:border-[#2563EB]">
                  <UploadCloud className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span className="truncate">{panFile ? panFile.name : "Upload PAN Photo *"}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setPanFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
              <div>
                <input
                  type="text"
                  required
                  placeholder="Aadhaar Number (12 digits)"
                  value={form.aadhaarNumber}
                  onChange={(e) => setForm({ ...form, aadhaarNumber: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                />
                <label className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 cursor-pointer hover:border-[#2563EB]">
                  <UploadCloud className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span className="truncate">{aadhaarFile ? aadhaarFile.name : "Upload Aadhaar Photo *"}</span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setAadhaarFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>
            </div>
            <div>
              <label className="mt-1 flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 py-1.5 text-[11px] text-slate-600 cursor-pointer hover:border-[#2563EB]">
                <UploadCloud className="h-3.5 w-3.5 text-[#2563EB]" />
                <span className="truncate">
                  {profilePhotoFile ? `Profile Photo: ${profilePhotoFile.name}` : "Upload Customer Profile Picture (Optional)"}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setProfilePhotoFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {loading ? "Uploading KYC & Saving..." : "Continue to Membership Plan"}
          </button>
        </form>
      ) : step === 2 ? (
        <form onSubmit={handlePlanPayment} className="space-y-4">
          <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-xs text-blue-900">
            Member ID: <span className="font-bold">{registeredCustomer?.businessId}</span> • Branch:{" "}
            <span className="font-bold">{registeredCustomer?.branchName}</span>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto">
            {plans.map((p) => {
              const pEntry = p.entryFeeMinor ?? p.feeMinor ?? 0;
              const pShare = p.perShareValueMinor ?? 0;
              const pMax = p.maxShares ?? 10;
              const isSelected = selectedPlanId === p._id;
              return (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => {
                    setSelectedPlanId(p._id);
                    setSharesCount(1);
                  }}
                  className={cn(
                    "w-full text-left rounded-xl border p-3 transition",
                    isSelected ? "border-[#2563EB] bg-blue-50/70 ring-2 ring-[#2563EB]/20" : "border-slate-200 bg-white"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-[#2563EB]" />
                      {p.name}
                    </span>
                    <span className="text-[11px] font-semibold text-[#2563EB]">{p.validityMonths}M</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                    <span>Entry: {formatINR(pEntry, true)}</span>
                    <span>Per Share: {formatINR(pShare, true)}</span>
                    <span>Max Shares: {pMax}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {activePlan && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                Select Number of Shares (1 to {maxShares})
              </label>
              <input
                type="number"
                min={1}
                max={maxShares}
                value={sharesCount}
                onChange={(e) => setSharesCount(Math.min(maxShares, Math.max(1, Number(e.target.value))))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                <div className="flex justify-between">
                  <span>First-Time Entry Fee:</span>
                  <span className="font-semibold">{formatINR(entryMinor, true)}</span>
                </div>
                <div className="flex justify-between">
                  <span>
                    Shares ({sharesCount} × {formatINR(shareMinor, true)}):
                  </span>
                  <span className="font-semibold">{formatINR(sharesCount * shareMinor, true)}</span>
                </div>
                <div className="flex justify-between border-t border-emerald-200 pt-1 text-sm font-bold">
                  <span>Total Payable:</span>
                  <span>{formatINR(totalPayableMinor, true)}</span>
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !selectedPlanId}
            className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
            {loading ? "Submitting Payment..." : `Pay ${formatINR(totalPayableMinor, true)} & Submit`}
          </button>
        </form>
      ) : (
        <div className="text-center space-y-4 py-2">
          <div className="mx-auto h-14 w-14 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">Registration & Payment Submitted!</h3>
            <p className="text-xs text-slate-500 mt-1">
              Member ID: <span className="font-semibold text-slate-800">{registeredCustomer?.businessId}</span> •
              Payment Ref: <span className="font-semibold text-slate-800">{paymentResult?.paymentReference}</span>
            </p>
            <p className="text-xs text-slate-600 mt-2">
              Your KYC documents and membership request have been sent to{" "}
              <span className="font-semibold">{registeredCustomer?.branchName}</span> Admin for approval. Once approved,
              you can log in to your Customer Dashboard.
            </p>
          </div>
          <Link
            href="/auth/login?role=CUSTOMER"
            className="inline-block w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold"
          >
            Go to Customer Login
          </Link>
        </div>
      )}

      {step === 1 && (
        <p className="mt-4 text-center text-xs text-slate-500">
          Already registered?{" "}
          <Link href={`/auth/login?role=${role}`} className="font-semibold text-[#2563EB] hover:underline">
            Sign In
          </Link>
        </p>
      )}
    </AuthCard>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F8FF]" />}>
      <SignupFormInner />
    </Suspense>
  );
}

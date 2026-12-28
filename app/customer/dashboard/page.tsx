"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Home,
  KeyRound,
  Landmark,
  LayoutGrid,
  ListChecks,
  Loader2,
  Lock,
  LogOut,
  PiggyBank,
  Plus,
  Printer,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { PassbookSheet, type PassbookData } from "@/components/passbook/PassbookSheet";
import { TransferMoneyModal } from "@/components/modals/TransferMoneyModal";
import { useToast } from "@/components/ui/ToastProvider";
import { calculateFDMaturity, calculateRDMaturity, cn, formatDate, formatDateTime, formatINR, getInitials } from "@/lib/utils";

interface PublicPlan {
  _id: string;
  name: string;
  entryFeeMinor?: number;
  perShareValueMinor?: number;
  maxShares?: number;
  feeMinor: number;
  validityMonths: number;
}

interface CustomerDashData {
  customer: {
    businessId: string;
    name: string;
    email?: string;
    phone: string;
    kycStatus: string;
    membershipStatus: string;
    branchId?: { name: string; code: string };
  } | null;
  account: { balanceMinor: number; availableBalanceMinor: number } | null;
  wallet: { balanceMinor: number; availableBalanceMinor: number } | null;
  loans: Array<{
    _id: string;
    businessId: string;
    loanType: string;
    repaymentFrequency?: "MONTHLY" | "DAILY";
    principalMinor: number;
    emiMinor: number;
    dailyEmiMinor?: number;
    outstandingMinor: number;
    paidInstallments?: number;
    tenureDays?: number;
    nextDueDate?: string;
    status: string;
  }>;
  fds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    depositAmountMinor: number;
    interestRatePercent?: number;
    tenureMonths?: number;
    maturityAmountMinor: number;
    maturityDate?: string;
    status: string;
  }>;
  rds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    frequency?: "MONTHLY" | "DAILY" | "WEEKLY";
    monthlyInstallmentMinor?: number;
    interestRatePercent?: number;
    tenureMonths?: number;
    paidInstallments?: number;
    totalDepositedMinor: number;
    maturityAmountMinor?: number;
    nextDueDate?: string;
    maturityDate?: string;
    status: string;
  }>;
  fdSchemes?: Array<{
    _id: string;
    businessId: string;
    name: string;
    minDepositMinor: number;
    maxDepositMinor: number;
    interestRatePercent: number;
    tenureMonths: number;
  }>;
  rdSchemes?: Array<{
    _id: string;
    businessId: string;
    name: string;
    minInstallmentMinor: number;
    maxInstallmentMinor?: number;
    interestRatePercent: number;
    tenureMonths: number;
    frequency: "MONTHLY" | "DAILY" | "WEEKLY";
  }>;
  dailyDeposits?: Array<{
    _id: string;
    businessId: string;
    planName: string;
    dailyAmountMinor: number;
    tenureDays: number;
    collectedDays: number;
    totalDepositedMinor: number;
    maturityAmountMinor: number;
    nextDueDate?: string;
    status: string;
  }>;
  transactions: Array<{
    _id: string;
    businessId: string;
    type: string;
    amountMinor: number;
    createdAt: string;
    status: string;
  }>;
}

type TabKey = "HOME" | "ACCOUNTS" | "TRANSACTIONS" | "MORE";

export default function CustomerDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<CustomerDashData | null>(null);
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [sharesCount, setSharesCount] = useState(1);
  const [paying, setPaying] = useState(false);
  const [addFundOpen, setAddFundOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [fundAmount, setFundAmount] = useState(1000);
  const [addingFund, setAddingFund] = useState(false);
  const [payEmiLoan, setPayEmiLoan] = useState<CustomerDashData["loans"][number] | null>(null);
  const [payRdAccount, setPayRdAccount] = useState<CustomerDashData["rds"][number] | null>(null);
  const [payDdAccount, setPayDdAccount] = useState<NonNullable<CustomerDashData["dailyDeposits"]>[number] | null>(null);
  const [upiRef, setUpiRef] = useState("");
  const [payingEmi, setPayingEmi] = useState(false);
  const [payingRd, setPayingRd] = useState(false);
  const [payingDd, setPayingDd] = useState(false);
  const [applyDeposit, setApplyDeposit] = useState<{ type: "FD" | "RD"; schemeId: string } | null>(null);
  const [depositAmount, setDepositAmount] = useState(5000);
  const [applyingDeposit, setApplyingDeposit] = useState(false);
  const [passbookData, setPassbookData] = useState<PassbookData | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("HOME");
  const [showBalance, setShowBalance] = useState(true);
  const [endOfTodayMs, setEndOfTodayMs] = useState<number | null>(null);

  const loadDash = useCallback(async () => {
    const [res, pbRes] = await Promise.all([
      fetch("/api/customer/dashboard"),
      fetch("/api/passbook"),
    ]);
    const j = await res.json();
    const pbJson = await pbRes.json();
    if (j.success) setData(j.data);
    if (pbJson.success) setPassbookData(pbJson.data);
  }, []);

  useEffect(() => {
    const t = new Date();
    t.setHours(23, 59, 59, 999);
    Promise.resolve().then(() => setEndOfTodayMs(t.getTime()));
    void Promise.resolve().then(() => loadDash());
    fetch("/api/public/membership-plans")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setPlans(j.data.plans || []);
          if (j.data.plans?.[0]?._id) setSelectedPlanId(j.data.plans[0]._id);
        }
      });
  }, [loadDash]);

  async function handlePayMembership(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlanId) return;
    setPaying(true);
    try {
      const res = await fetch("/api/customer/pay-membership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selectedPlanId, sharesCount }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Membership Activated", description: json.message, type: "success" });
      await loadDash();
    } finally {
      setPaying(false);
    }
  }

  async function handleAddFund(e: React.FormEvent) {
    e.preventDefault();
    setAddingFund(true);
    try {
      const res = await fetch("/api/customer/add-fund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: fundAmount }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Funds Added", description: json.message, type: "success" });
      setAddFundOpen(false);
      await loadDash();
    } finally {
      setAddingFund(false);
    }
  }

  async function handlePayEmiUpi(e: React.FormEvent) {
    e.preventDefault();
    if (!payEmiLoan) return;
    setPayingEmi(true);
    try {
      const res = await fetch("/api/customer/pay-emi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ loanId: payEmiLoan._id, upiReference: upiRef || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "EMI Paid", description: json.message, type: "success" });
      setPayEmiLoan(null);
      setUpiRef("");
      await loadDash();
    } finally {
      setPayingEmi(false);
    }
  }

  async function handlePayRdUpi(e: React.FormEvent) {
    e.preventDefault();
    if (!payRdAccount) return;
    setPayingRd(true);
    try {
      const res = await fetch("/api/customer/pay-rd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdId: payRdAccount._id, upiReference: upiRef || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "RD Installment Paid", description: json.message, type: "success" });
      setPayRdAccount(null);
      setUpiRef("");
      await loadDash();
    } finally {
      setPayingRd(false);
    }
  }

  async function handlePayDdUpi(e: React.FormEvent) {
    e.preventDefault();
    if (!payDdAccount) return;
    setPayingDd(true);
    try {
      const res = await fetch("/api/customer/pay-daily-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dailyDepositId: payDdAccount._id, upiReference: upiRef || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Daily Deposit Credited", description: json.message, type: "success" });
      setPayDdAccount(null);
      setUpiRef("");
      await loadDash();
    } finally {
      setPayingDd(false);
    }
  }

  async function handleApplyDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!applyDeposit) return;
    setApplyingDeposit(true);
    try {
      const res = await fetch("/api/customer/apply-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          depositType: applyDeposit.type,
          schemeId: applyDeposit.schemeId,
          amount: depositAmount,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Application failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Deposit Submitted", description: json.message, type: "success" });
      setApplyDeposit(null);
      await loadDash();
    } finally {
      setApplyingDeposit(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/auth/login?role=CUSTOMER");
  }

  const customer = data?.customer;
  const balanceMinor = data?.account?.balanceMinor || 0;

  if (data && customer && customer.membershipStatus !== "ACTIVE") {
    const activePlan = plans.find((p) => p._id === selectedPlanId);
    const entryMinor = activePlan ? activePlan.entryFeeMinor ?? activePlan.feeMinor : 0;
    const shareMinor = activePlan?.perShareValueMinor ?? 0;
    const maxShares = activePlan?.maxShares ?? 10;
    const totalPayableMinor = entryMinor + sharesCount * shareMinor;

    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] p-6 text-white flex items-center justify-between">
            <div>
              <p className="text-xs text-blue-100">Welcome, {customer.name}</p>
              <h1 className="text-lg font-bold">Activate Your Membership</h1>
              <p className="text-[11px] text-blue-100 mt-0.5">{customer.businessId} • KYC Approved</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold"
            >
              Logout
            </button>
          </div>
          <form onSubmit={handlePayMembership} className="p-6 space-y-4">
            <p className="text-xs text-slate-600">
              Select a Super Admin Membership Plan and number of shares to pay your entry fee and unlock your Customer Dashboard.
            </p>
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {plans.map((p) => {
                const pEntry = p.entryFeeMinor ?? p.feeMinor ?? 0;
                const pShare = p.perShareValueMinor ?? 0;
                const pMax = p.maxShares ?? 10;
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
                      selectedPlanId === p._id ? "border-[#2563EB] bg-blue-50/70" : "border-slate-200"
                    )}
                  >
                    <div className="flex justify-between text-xs font-bold text-slate-900">
                      <span className="flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5 text-[#2563EB]" />
                        {p.name}
                      </span>
                      <span>{p.validityMonths}M</span>
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-slate-600">
                      <span>Entry: {formatINR(pEntry, true)}</span>
                      <span>Share: {formatINR(pShare, true)}</span>
                      <span>Max: {pMax}</span>
                    </div>
                  </button>
                );
              })}
            </div>
            {activePlan && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Number of Shares (1 to {maxShares})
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
                    <span>Entry Fee:</span>
                    <span className="font-semibold">{formatINR(entryMinor, true)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Shares ({sharesCount} × {formatINR(shareMinor, true)}):</span>
                    <span className="font-semibold">{formatINR(sharesCount * shareMinor, true)}</span>
                  </div>
                  <div className="flex justify-between border-t border-emerald-200 pt-1 font-bold text-sm">
                    <span>Total Payable:</span>
                    <span>{formatINR(totalPayableMinor, true)}</span>
                  </div>
                </div>
              </div>
            )}
            <button
              type="submit"
              disabled={paying || !selectedPlanId}
              className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {paying ? "Processing..." : `Pay ${formatINR(totalPayableMinor, true)} & Open Dashboard`}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8FF] pb-20 md:pb-8 flex flex-col">
      {/* Desktop Top Navigation */}
      <header className="hidden md:flex bg-gradient-to-r from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-6 py-4 items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold text-base leading-tight tracking-tight">BankingPro • Personal Banking</p>
            <p className="text-[11px] text-blue-100">{customer?.branchId?.name || "Member Services"}</p>
          </div>
        </div>

        <nav className="flex items-center gap-1.5">
          {(
            [
              { key: "HOME", label: "Home" },
              { key: "ACCOUNTS", label: "Accounts & Loans" },
              { key: "TRANSACTIONS", label: "Passbook" },
              { key: "MORE", label: "Profile & More" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-semibold transition",
                activeTab === t.key ? "bg-white text-[#1D4ED8] shadow-sm" : "text-blue-100 hover:bg-white/10"
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/20 px-3.5 py-2 text-xs font-semibold hover:bg-white/25"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </header>

      {/* Banking Hero Header + Balance Card */}
      <div className="md:max-w-5xl md:mx-auto md:w-full md:mt-6">
        <div className="bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-4 sm:px-6 pt-5 pb-7 rounded-b-3xl md:rounded-3xl shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-white text-[#1D4ED8] font-bold text-sm flex items-center justify-center shadow">
                {getInitials(customer?.name || "Member")}
              </div>
              <div>
                <p className="font-bold text-base leading-tight">Hi, {customer?.name || "Member"}</p>
                <p className="text-[11px] text-blue-100">
                  CIF: {customer?.businessId || "MEM-100245"} • {customer?.branchId?.code || "BR-001"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("MORE")}
              className="h-9 w-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
            </button>
          </div>

          {/* Total Balance Card */}
          <div className="mt-4 rounded-2xl bg-white/15 backdrop-blur border border-white/20 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-blue-100 font-semibold">Available Savings Balance</p>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums mt-0.5">
                {showBalance ? formatINR(balanceMinor, true) : "₹ ••••••"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowBalance((s) => !s)}
              className="rounded-xl bg-white/15 border border-white/20 p-2.5 hover:bg-white/25 transition"
              aria-label="Toggle balance visibility"
            >
              {showBalance ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>
          </div>

          {/* 3 Primary Quick Action Tiles */}
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setAddFundOpen(true)}
              className="rounded-2xl bg-white text-slate-800 py-3 px-2 flex flex-col items-center gap-1.5 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <Plus className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Add Money</span>
            </button>
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="rounded-2xl bg-white text-slate-800 py-3 px-2 flex flex-col items-center gap-1.5 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-blue-100 text-[#2563EB] flex items-center justify-center">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Transfer My Money</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("TRANSACTIONS")}
              className="rounded-2xl bg-white text-slate-800 py-3 px-2 flex flex-col items-center gap-1.5 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                <BookOpen className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Passbook</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="max-w-5xl w-full mx-auto px-4 pt-5 space-y-5 flex-1">
        {activeTab === "HOME" && (
          <>
            {/* 3x2 Service Grid (Mobile App Style + Responsive Web) */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Deposit (FD/RD)", icon: Building2, tone: "bg-blue-50 text-[#2563EB]", tab: "ACCOUNTS" as TabKey },
                { label: "Loan", icon: Landmark, tone: "bg-amber-50 text-amber-600", tab: "ACCOUNTS" as TabKey },
                { label: "My Accounts", icon: Wallet, tone: "bg-rose-50 text-rose-600", tab: "ACCOUNTS" as TabKey },
                { label: "Statements", icon: FileText, tone: "bg-emerald-50 text-emerald-600", tab: "TRANSACTIONS" as TabKey },
                { label: "My Requests", icon: ListChecks, tone: "bg-violet-50 text-violet-600", tab: "MORE" as TabKey },
                { label: "Support", icon: HelpCircle, tone: "bg-orange-50 text-orange-600", tab: "MORE" as TabKey },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setActiveTab(item.tab)}
                    className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm hover:border-[#2563EB] transition flex flex-col items-center justify-center gap-2 text-center"
                  >
                    <span className={cn("h-10 w-10 rounded-xl flex items-center justify-center", item.tone)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-800">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* EMI Due & Next EMI Due Card on Customer Home */}
            {(data?.loans || []).filter((l) => l.status === "ACTIVE" || l.status === "PENDING").length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900">My Loan & EMI Due</h2>
                {(data?.loans || [])
                  .filter((l) => l.status === "ACTIVE" || l.status === "PENDING")
                  .map((l) => {
                    const isDueToday =
                      l.status === "ACTIVE" &&
                      (!l.nextDueDate || (endOfTodayMs !== null && new Date(l.nextDueDate).getTime() <= endOfTodayMs));
                    const emiAmt = l.dailyEmiMinor || l.emiMinor;
                    return (
                      <div
                        key={l._id}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {l.businessId} • {l.loanType}
                          </p>
                          <p className="text-slate-600 mt-0.5">
                            {l.status === "PENDING" ? (
                              <span className="text-amber-700 font-semibold">Pending Admin Approval</span>
                            ) : isDueToday ? (
                              <span className="text-rose-600 font-bold">
                                EMI Due Today: {formatINR(emiAmt, true)}
                              </span>
                            ) : (
                              <span className="text-[#2563EB] font-semibold">
                                Next EMI Due ({l.nextDueDate ? new Date(l.nextDueDate).toLocaleDateString("en-IN") : "Tomorrow"}):{" "}
                                {formatINR(emiAmt, true)}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Pending Balance: {formatINR(l.outstandingMinor, true)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={l.status} />
                          {l.status === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => setPayEmiLoan(l)}
                              className="rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                            >
                              Pay EMI
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Summary Preview on Home */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900">Recent Activity</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("TRANSACTIONS")}
                  className="text-xs font-semibold text-[#2563EB]"
                >
                  View All
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {(data?.transactions || []).slice(0, 4).map((t) => (
                  <div key={t._id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="font-semibold text-slate-900">{t.type.replace(/_/g, " ")}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(t.createdAt)}</p>
                    </div>
                    <span className="font-bold text-slate-900">{formatINR(t.amountMinor, true)}</span>
                  </div>
                ))}
                {(!data?.transactions || data.transactions.length === 0) && (
                  <p className="text-slate-400 py-4 text-center">No transactions yet.</p>
                )}
              </div>
            </div>
          </>
        )}

        {activeTab === "ACCOUNTS" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Landmark className="h-4 w-4 text-[#2563EB]" /> Active Loans
                </p>
                <p className="text-xl font-bold mt-1">{data?.loans?.length || 0}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-emerald-600" /> Fixed Deposits
                </p>
                <p className="text-xl font-bold mt-1">{data?.fds?.length || 0}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <PiggyBank className="h-4 w-4 text-violet-600" /> Recurring Deposits
                </p>
                <p className="text-xl font-bold mt-1">{data?.rds?.length || 0}</p>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
              <h3 className="font-bold text-slate-900 text-sm">Loans & Deposits</h3>
              {(data?.loans || []).map((l) => (
                <div key={l._id} className="flex items-center justify-between py-2 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {l.businessId} ({l.loanType})
                    </p>
                    <p className="text-slate-500">
                      {l.repaymentFrequency === "DAILY"
                        ? `Daily EMI: ${formatINR(l.dailyEmiMinor || l.emiMinor, true)}/day • Paid: ${l.paidInstallments || 0}/${l.tenureDays || "—"}d`
                        : `Monthly EMI: ${formatINR(l.emiMinor || 0, true)}`}
                    </p>
                    <p className="text-slate-400">Pending Outstanding: {formatINR(l.outstandingMinor, true)}</p>
                  </div>
                  <StatusBadge status={l.status} />
                </div>
              ))}
              {(data?.fds || []).map((f) => (
                <div key={f._id} className="flex items-center justify-between py-2.5 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">{f.businessId} ({f.planName})</p>
                    <p className="text-slate-500">
                      Deposit: {formatINR(f.depositAmountMinor, true)}
                      {f.interestRatePercent ? ` • ${f.interestRatePercent}% p.a.` : ""}
                    </p>
                    <p className="text-emerald-700 font-semibold">
                      Maturity: {formatINR(f.maturityAmountMinor, true)}
                      {f.maturityDate ? ` • Matures: ${formatDate(f.maturityDate)}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={f.status} />
                </div>
              ))}
              {(data?.rds || []).map((r) => (
                <div key={r._id} className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {r.businessId} ({r.planName})
                    </p>
                    <p className="text-slate-500">
                      {r.monthlyInstallmentMinor ? `${formatINR(r.monthlyInstallmentMinor, true)}/${r.frequency || "MONTHLY"}` : ""}
                      {` • Paid ${r.paidInstallments || 1}/${r.tenureMonths || "—"} • Deposited: ${formatINR(r.totalDepositedMinor, true)}`}
                    </p>
                    <p className="text-emerald-700 font-semibold">
                      Maturity: {formatINR(r.maturityAmountMinor || r.totalDepositedMinor, true)}
                      {r.nextDueDate ? ` • Next Due: ${formatDate(r.nextDueDate)}` : ""}
                    </p>
                    {r.status === "ACTIVE" && (
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        For Cash payment, please pay your Agent.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={r.status} />
                    {r.status === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => {
                          setUpiRef("");
                          setPayRdAccount(r);
                        }}
                        className="rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Pay via UPI
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {(data?.dailyDeposits || []).map((dd) => (
                <div key={dd._id} className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {dd.businessId} ({dd.planName})
                    </p>
                    <p className="text-slate-500">
                      Daily: {formatINR(dd.dailyAmountMinor, true)}/day • Collected {dd.collectedDays}/{dd.tenureDays} days
                    </p>
                    <p className="text-emerald-700 font-semibold">
                      Collection Fund: {formatINR(dd.totalDepositedMinor, true)}
                      {dd.nextDueDate ? ` • Next Due: ${formatDate(dd.nextDueDate)}` : ""}
                    </p>
                    {dd.status === "ACTIVE" && (
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        For Cash payment, please pay your Agent.
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={dd.status} />
                    {dd.status === "ACTIVE" && (
                      <button
                        type="button"
                        onClick={() => {
                          setUpiRef("");
                          setPayDdAccount(dd);
                        }}
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                      >
                        Pay Daily (UPI)
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {((data?.fdSchemes?.length || 0) > 0 || (data?.rdSchemes?.length || 0) > 0) && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <h3 className="font-bold text-slate-900 text-sm">Available FD & RD Plans</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(data?.fdSchemes || []).map((s) => (
                    <div key={s._id} className="rounded-xl border border-blue-100 bg-blue-50/50 p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{s.name} (FD)</p>
                        <p className="text-[#2563EB] font-semibold">
                          {s.interestRatePercent}% p.a. • {s.tenureMonths} Months
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatINR(s.minDepositMinor, true)} – {formatINR(s.maxDepositMinor, true)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDepositAmount(s.minDepositMinor / 100);
                          setApplyDeposit({ type: "FD", schemeId: s._id });
                        }}
                        className="rounded-lg bg-[#2563EB] text-white px-3 py-1.5 text-[11px] font-semibold"
                      >
                        Apply FD
                      </button>
                    </div>
                  ))}
                  {(data?.rdSchemes || []).map((s) => (
                    <div key={s._id} className="rounded-xl border border-violet-100 bg-violet-50/50 p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{s.name} (RD)</p>
                        <p className="text-violet-700 font-semibold">
                          {s.interestRatePercent}% p.a. • {s.tenureMonths} {s.frequency}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Min {formatINR(s.minInstallmentMinor, true)} / inst
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDepositAmount(s.minInstallmentMinor / 100);
                          setApplyDeposit({ type: "RD", schemeId: s._id });
                        }}
                        className="rounded-lg bg-violet-600 text-white px-3 py-1.5 text-[11px] font-semibold"
                      >
                        Apply RD
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "TRANSACTIONS" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Member Passbook</h2>
              <Link
                href="/passbook"
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold shadow-sm"
              >
                <Printer className="h-3.5 w-3.5" />
                Open Print / PDF View
              </Link>
            </div>
            {passbookData ? (
              <PassbookSheet data={passbookData} showPrintButton={false} />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                Loading passbook...
              </div>
            )}
          </div>
        )}

        {activeTab === "MORE" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{customer?.name}</p>
                <p className="text-slate-500">{customer?.phone} • {customer?.email}</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
                <ShieldCheck className="h-3.5 w-3.5" /> KYC: {customer?.kycStatus || "PENDING"}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Link
                href="/auth/change-password"
                className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 font-semibold text-slate-700 hover:bg-slate-50"
              >
                <KeyRound className="h-4 w-4 text-[#2563EB]" />
                Change Password
              </Link>
              <button
                type="button"
                onClick={logout}
                className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/50 p-3 font-semibold text-rose-700 hover:bg-rose-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Mobile App Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-2 py-2 grid grid-cols-4 gap-1 shadow-lg">
        {(
          [
            { key: "HOME", label: "Home", icon: Home },
            { key: "ACCOUNTS", label: "Accounts", icon: Building2 },
            { key: "TRANSACTIONS", label: "Transactions", icon: FileText },
            { key: "MORE", label: "More", icon: LayoutGrid },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-semibold transition",
                active ? "text-[#2563EB]" : "text-slate-500"
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      {/* Add Funds to Wallet Modal */}
      <Modal
        open={addFundOpen}
        onClose={() => setAddFundOpen(false)}
        title="Add Money to Wallet"
        subtitle="Funds are credited to your wallet and posted to your passbook ledger"
      >
        <form onSubmit={handleAddFund} className="space-y-4">
          <div className="grid grid-cols-4 gap-2">
            {[500, 1000, 5000, 10000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setFundAmount(amt)}
                className={cn(
                  "rounded-xl border py-2 text-xs font-semibold transition",
                  fundAmount === amt
                    ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                    : "border-slate-200 text-slate-700 hover:bg-slate-50"
                )}
              >
                ₹{amt.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
            <input
              type="number"
              required
              min={1}
              value={fundAmount}
              onChange={(e) => setFundAmount(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={addingFund}
            className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {addingFund && <Loader2 className="h-4 w-4 animate-spin" />}
            {addingFund ? "Adding..." : `Add ${formatINR(fundAmount)} to Wallet`}
          </button>
        </form>
      </Modal>
      {/* Pay EMI Modal (UPI Only + Cash Note) */}
      <Modal
        open={Boolean(payEmiLoan)}
        onClose={() => setPayEmiLoan(null)}
        title="Pay Loan EMI (UPI Only)"
        subtitle={payEmiLoan ? `${payEmiLoan.businessId} • ${payEmiLoan.loanType}` : undefined}
      >
        {payEmiLoan && (
          <form onSubmit={handlePayEmiUpi} className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Payment Mode:</span>
                <span className="text-[#2563EB] font-bold">UPI Only (Online)</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                <span>EMI Amount:</span>
                <span>{formatINR(payEmiLoan.dailyEmiMinor || payEmiLoan.emiMinor, true)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                UPI Transaction / Reference ID (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. UPI-9876543210"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 font-medium">
              Note: For Cash payment, please hand over the cash directly to your Agent. (Online UPI payments do not
              deduct your Agent&apos;s wallet.)
            </div>

            <button
              type="submit"
              disabled={payingEmi}
              className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {payingEmi && <Loader2 className="h-4 w-4 animate-spin" />}
              {payingEmi
                ? "Processing UPI Payment..."
                : `Pay ${formatINR(payEmiLoan.dailyEmiMinor || payEmiLoan.emiMinor, true)} via UPI`}
            </button>
          </form>
        )}
      </Modal>
      <TransferMoneyModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        availableBalanceMinor={data?.wallet?.availableBalanceMinor ?? balanceMinor}
        onSuccess={loadDash}
      />

      {/* Pay RD Installment Modal (UPI Only + Cash Note) */}
      <Modal
        open={Boolean(payRdAccount)}
        onClose={() => setPayRdAccount(null)}
        title="Pay RD Installment (UPI Only)"
        subtitle={payRdAccount ? `${payRdAccount.businessId} • ${payRdAccount.planName}` : undefined}
      >
        {payRdAccount && (
          <form onSubmit={handlePayRdUpi} className="space-y-4">
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Payment Mode:</span>
                <span className="text-[#2563EB] font-bold">UPI Only (Online)</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                <span>Installment Amount:</span>
                <span>{formatINR(payRdAccount.monthlyInstallmentMinor || 0, true)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                UPI Transaction / Reference ID (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. UPI-9876543210"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 font-medium">
              Note: For Cash payment, please pay your Agent directly. (Online UPI payments do not deduct your
              Agent&apos;s wallet.)
            </div>

            <button
              type="submit"
              disabled={payingRd}
              className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {payingRd && <Loader2 className="h-4 w-4 animate-spin" />}
              {payingRd
                ? "Processing UPI Payment..."
                : `Pay ${formatINR(payRdAccount.monthlyInstallmentMinor || 0, true)} via UPI`}
            </button>
          </form>
        )}
      </Modal>

      {/* Apply FD / RD Plan Modal */}
      <Modal
        open={Boolean(applyDeposit)}
        onClose={() => setApplyDeposit(null)}
        title={applyDeposit?.type === "FD" ? "Apply for Fixed Deposit" : "Apply for Recurring Deposit"}
      >
        {applyDeposit && (() => {
          const fdPlan = applyDeposit.type === "FD"
            ? (data?.fdSchemes || []).find((s) => s._id === applyDeposit.schemeId)
            : null;
          const rdPlan = applyDeposit.type === "RD"
            ? (data?.rdSchemes || []).find((s) => s._id === applyDeposit.schemeId)
            : null;
          const planName = fdPlan?.name || rdPlan?.name || "";
          const rate = fdPlan?.interestRatePercent || rdPlan?.interestRatePercent || 7.5;
          const tenure = fdPlan?.tenureMonths || rdPlan?.tenureMonths || 12;
          const previewMat =
            applyDeposit.type === "FD"
              ? calculateFDMaturity(depositAmount, rate, tenure)
              : calculateRDMaturity(depositAmount, rate, tenure);

          return (
            <form onSubmit={handleApplyDeposit} className="space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
                <p className="font-bold text-slate-900 text-sm">{planName}</p>
                <p className="text-slate-600">
                  Interest: {rate}% p.a. • Tenure: {tenure} {rdPlan ? rdPlan.frequency : "Months"}
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {applyDeposit.type === "FD" ? "Deposit Amount (₹)" : "Installment Amount (₹)"}
                </label>
                <input
                  type="number"
                  required
                  min={50}
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 flex justify-between items-center text-xs">
                <span className="font-medium text-emerald-800">Estimated Maturity Value</span>
                <span className="text-base font-bold text-emerald-700">{formatINR(previewMat)}</span>
              </div>
              <button
                type="submit"
                disabled={applyingDeposit}
                className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingDeposit && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingDeposit ? "Submitting..." : "Submit for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>

      {/* Pay Daily Deposit Modal (UPI Only + Cash Note) */}
      <Modal
        open={Boolean(payDdAccount)}
        onClose={() => setPayDdAccount(null)}
        title="Pay Daily Deposit (UPI Only)"
        subtitle={payDdAccount ? `${payDdAccount.businessId} • ${payDdAccount.planName}` : undefined}
      >
        {payDdAccount && (
          <form onSubmit={handlePayDdUpi} className="space-y-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs space-y-1">
              <div className="flex justify-between font-semibold text-slate-700">
                <span>Payment Mode:</span>
                <span className="text-emerald-700 font-bold">UPI Only (Online)</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                <span>Daily Deposit Amount:</span>
                <span>{formatINR(payDdAccount.dailyAmountMinor, true)}</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                UPI Transaction / Reference ID (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. UPI-9876543210"
                value={upiRef}
                onChange={(e) => setUpiRef(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 font-medium">
              Note: For Cash payment, please hand over the cash to your Agent. (Online UPI payments go directly to
              your Collection Fund without deducting your Agent&apos;s wallet.)
            </div>

            <button
              type="submit"
              disabled={payingDd}
              className="w-full rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {payingDd && <Loader2 className="h-4 w-4 animate-spin" />}
              {payingDd
                ? "Processing UPI Payment..."
                : `Deposit ${formatINR(payDdAccount.dailyAmountMinor, true)} via UPI`}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}

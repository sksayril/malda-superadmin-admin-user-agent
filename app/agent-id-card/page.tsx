"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Award, Building2, Loader2, Phone, Printer, ShieldCheck } from "lucide-react";
import { formatDate, getInitials } from "@/lib/utils";

interface AgentIdCardData {
  organizationName: string;
  photoUrl: string | null;
  issuedAt: string;
  agent: {
    _id: string;
    businessId: string;
    name: string;
    email: string;
    phone: string;
    levelName: string;
    joinedAt: string;
    status: string;
    branchId?: {
      name?: string;
      code?: string;
      address?: string;
      city?: string;
      state?: string;
      phone?: string;
      email?: string;
    };
  };
}

function AgentIdCardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const agentId = searchParams.get("agentId") || "";

  const [data, setData] = useState<AgentIdCardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : "";
    fetch(`/api/agent-id-card${qs}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) {
          setError(j.message || "Unable to load Agent ID Card");
        } else {
          setData(j.data);
        }
      })
      .catch(() => setError("Network error loading Agent ID Card"))
      .finally(() => setLoading(false));
  }, [agentId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          Loading Agent ID Card...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center p-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 max-w-md w-full text-center space-y-3">
          <p className="text-sm font-bold text-rose-600">{error || "Agent ID Card not available"}</p>
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] text-white px-4 py-2 text-xs font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const { organizationName, agent, photoUrl, issuedAt } = data;
  const branch = agent.branchId;

  return (
    <div className="min-h-screen bg-[#F5F8FF] print:bg-white py-8 px-4 print:p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="print:hidden flex items-center justify-between bg-white rounded-2xl border border-slate-200 px-5 py-3 shadow-sm">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <div className="text-center hidden sm:block">
            <p className="text-xs font-bold text-slate-900">Agent Identity Card (Front & Back)</p>
            <p className="text-[11px] text-slate-500">Print or Save as PDF in A4 / Card layout</p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold shadow-sm"
          >
            <Printer className="h-4 w-4" />
            Print / Save ID Card PDF
          </button>
        </div>

        {/* Front & Back Cards */}
        <div className="flex flex-wrap items-center justify-center gap-8 print:gap-6">
          {/* FRONT SIDE */}
          <div className="w-[340px] rounded-2xl border-2 border-slate-300 bg-white shadow-lg print:shadow-none overflow-hidden flex flex-col justify-between">
            <div className="bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-5 py-4 text-center">
              <div className="flex items-center justify-center gap-2">
                <Building2 className="h-5 w-5 text-blue-200" />
                <h1 className="text-sm font-extrabold uppercase tracking-wider">{organizationName}</h1>
              </div>
              <p className="text-[10px] font-semibold tracking-widest uppercase text-blue-100 mt-1">
                Authorized Field Agent ID Card
              </p>
            </div>

            <div className="px-5 py-5 flex flex-col items-center text-center space-y-3">
              <div className="relative">
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={photoUrl}
                    alt={agent.name}
                    className="h-24 w-24 rounded-2xl object-cover border-4 border-blue-100 shadow-sm"
                  />
                ) : (
                  <div className="h-24 w-24 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white text-2xl font-extrabold flex items-center justify-center border-4 border-blue-100 shadow-sm">
                    {getInitials(agent.name)}
                  </div>
                )}
                <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-emerald-600 text-white px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider shadow">
                  {agent.status}
                </span>
              </div>

              <div className="pt-1">
                <h2 className="text-lg font-extrabold text-slate-900 leading-tight">{agent.name}</h2>
                <p className="text-xs font-bold text-[#2563EB] mt-0.5">{agent.businessId}</p>
                <span className="inline-flex items-center gap-1 mt-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
                  <Award className="h-3 w-3" />
                  {agent.levelName} Tier Agent
                </span>
              </div>

              <div className="w-full rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] space-y-1.5 text-left">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Branch:</span>
                  <span className="font-bold text-slate-800 text-right">
                    {branch?.name || "Main"} ({branch?.code || "BR"})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Mobile:</span>
                  <span className="font-semibold text-slate-800">{agent.phone}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Joined On:</span>
                  <span className="font-semibold text-slate-800">{formatDate(agent.joinedAt)}</span>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 flex items-end justify-between text-[10px] text-slate-600">
              <div>
                <p className="font-bold text-slate-800">ID: {agent.businessId}</p>
                <p>Valid Financial Representative</p>
              </div>
              <div className="text-right">
                <div className="h-5 w-24 border-b border-slate-400 mb-0.5" />
                <p className="font-semibold text-slate-700">Authorized Signatory</p>
              </div>
            </div>
          </div>

          {/* BACK SIDE */}
          <div className="w-[340px] rounded-2xl border-2 border-slate-300 bg-white shadow-lg print:shadow-none overflow-hidden flex flex-col justify-between min-h-[458px]">
            <div className="bg-[#0F172A] text-white px-5 py-3.5 flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider">Verification & Terms</span>
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
            </div>

            <div className="p-5 space-y-4 text-xs flex-1">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-[11px]">
                <p className="font-bold text-slate-900 uppercase text-[10px] tracking-wider">Issuing Branch</p>
                <p className="font-semibold text-slate-800">
                  {branch?.name || "Main Branch"} {branch?.code ? `(${branch.code})` : ""}
                </p>
                <p className="text-slate-600">
                  {[branch?.address, branch?.city, branch?.state].filter(Boolean).join(", ") || "Registered Office"}
                </p>
                {branch?.phone && (
                  <p className="text-slate-700 flex items-center gap-1 font-medium">
                    <Phone className="h-3 w-3 text-[#2563EB]" /> {branch.phone}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-dashed border-slate-300 p-3 text-center space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Official Agent Code</p>
                <p className="text-lg font-extrabold tracking-widest text-[#0F172A] font-mono">{agent.businessId}</p>
                <p className="text-[10px] text-slate-500">Email: {agent.email}</p>
              </div>

              <div className="space-y-1.5 text-[10px] text-slate-600 leading-relaxed">
                <p className="font-bold text-slate-800 uppercase">Important Instructions:</p>
                <p>1. This card is the official property of {organizationName}.</p>
                <p>2. Valid only while the bearer&apos;s status is ACTIVE in branch records.</p>
                <p>3. Always verify receipts & passbook entries for cash collections.</p>
                <p>4. If found, please return to the issuing branch address above.</p>
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 flex items-center justify-between text-[10px] text-slate-500">
              <span>Issued: {formatDate(issuedAt)}</span>
              <span className="font-bold text-slate-700">{organizationName}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AgentIdCardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center text-sm text-slate-600">
          Loading Agent ID Card...
        </div>
      }
    >
      <AgentIdCardContent />
    </Suspense>
  );
}

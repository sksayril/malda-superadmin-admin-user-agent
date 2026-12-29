"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Building2, Loader2, Printer, ShieldCheck } from "lucide-react";
import { formatDate, formatDateTime, formatINR } from "@/lib/utils";

interface PolicyResponse {
  organizationName: string;
  policyType: "LOAN" | "FD" | "RD" | "DAILY_DEPOSIT";
  issuedAt: string;
  policy: {
    _id: string;
    businessId: string;
    planName?: string;
    loanType?: string;
    repaymentFrequency?: string;
    frequency?: string;
    principalMinor?: number;
    depositAmountMinor?: number;
    monthlyInstallmentMinor?: number;
    dailyAmountMinor?: number;
    emiMinor?: number;
    dailyEmiMinor?: number;
    interestRatePercent?: number;
    tenureMonths?: number;
    tenureDays?: number;
    paidInstallments?: number;
    collectedDays?: number;
    totalDepositedMinor?: number;
    totalRepaidMinor?: number;
    outstandingMinor?: number;
    maturityAmountMinor?: number;
    startDate?: string;
    disbursedAt?: string;
    nextDueDate?: string;
    maturityDate?: string;
    createdAt: string;
    status: string;
  };
  customer: {
    businessId: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    nomineeName?: string;
    nomineeRelation?: string;
  } | null;
  branch: {
    name?: string;
    code?: string;
    address?: string;
    city?: string;
    state?: string;
    phone?: string;
  } | null;
  agent: {
    businessId?: string;
    name?: string;
    phone?: string;
    levelName?: string;
  } | null;
  transactions?: Array<{
    _id: string;
    businessId: string;
    referenceNumber: string;
    type: string;
    senderName: string;
    receiverName: string;
    amountMinor: number;
    description: string;
    createdAt: string;
    status: string;
  }>;
}

function PolicyContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const type = searchParams.get("type") || "";
  const id = searchParams.get("id") || "";

  const [data, setData] = useState<PolicyResponse | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/policy?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) setError(j.message || "Unable to load policy");
        else setData(j.data);
      })
      .catch(() => setError("Network error loading policy"))
      .finally(() => setLoading(false));
  }, [type, id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          Loading Policy Certificate...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center p-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 max-w-md w-full text-center space-y-3">
          <p className="text-sm font-bold text-rose-600">{error || "Policy not found"}</p>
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

  const { organizationName, policyType, policy, customer, branch, agent, transactions = [], issuedAt } = data;
  const policyTitle =
    policyType === "LOAN"
      ? `Loan Policy (${policy.loanType || "Loan"})`
      : policyType === "FD"
        ? `Fixed Deposit / MIS Policy (${policy.planName || "FD"})`
        : policyType === "RD"
          ? `Recurring Deposit Policy (${policy.planName || "RD"})`
          : `Daily Collection / Deposit Policy (${policy.planName || "DRD"})`;

  return (
    <div className="min-h-screen bg-[#F5F8FF] print:bg-white py-6 px-4 print:p-0">
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="print:hidden flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold shadow-sm"
          >
            <Printer className="h-4 w-4" />
            Print / Save Policy PDF
          </button>
        </div>

        <div className="bg-white rounded-2xl border-2 border-[#0F172A] shadow-sm print:shadow-none print:rounded-none p-6 sm:p-8 space-y-6 text-xs text-slate-900">
          {/* Organization Header */}
          <div className="border-b-2 border-[#0F172A] pb-4 flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-12 w-12 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold uppercase tracking-tight text-[#0F172A]">
                  {organizationName}
                </h1>
                <p className="font-semibold text-slate-700">
                  {branch?.name || "Main Branch"} {branch?.code ? `(${branch.code})` : ""}
                </p>
                <p className="text-[11px] text-slate-500">
                  {[branch?.address, branch?.city, branch?.state].filter(Boolean).join(", ")}
                  {branch?.phone ? ` • Ph: ${branch.phone}` : ""}
                </p>
              </div>
            </div>
            <div className="text-right">
              <span className="inline-flex items-center gap-1 rounded border border-[#0F172A] px-2.5 py-1 text-[11px] font-bold uppercase text-[#0F172A]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                Official Policy Certificate
              </span>
              <p className="font-bold text-[#2563EB] text-sm mt-1.5">{policy.businessId}</p>
              <p className="text-[11px] text-slate-500">Issued: {formatDate(issuedAt)}</p>
            </div>
          </div>

          <div className="rounded-xl bg-blue-50/70 border border-blue-200 px-4 py-2.5 flex items-center justify-between">
            <span className="font-bold text-sm text-[#0F172A]">{policyTitle}</span>
            <span className="rounded-full bg-white border border-blue-200 px-3 py-0.5 font-bold text-[#2563EB]">
              Status: {policy.status}
            </span>
          </div>

          {/* Holder & Agent Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-300 bg-slate-50/60 p-4">
            <div className="space-y-1.5">
              <p className="font-bold uppercase text-[10px] text-slate-500">Policy Holder Details</p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Member Name:</span>
                <span className="font-bold">{customer?.name || "—"}</span>
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Member ID:</span>
                <span className="font-bold text-[#2563EB]">{customer?.businessId || "—"}</span>
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Mobile:</span>
                <span className="font-medium">{customer?.phone || "—"}</span>
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Address:</span>
                <span className="font-medium text-right">
                  {[customer?.address, customer?.city, customer?.state].filter(Boolean).join(", ") || "—"}
                </span>
              </p>
            </div>
            <div className="space-y-1.5 sm:border-l sm:border-slate-300 sm:pl-4">
              <p className="font-bold uppercase text-[10px] text-slate-500">Nominee &amp; Servicing Agent</p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Nominee:</span>
                <span className="font-semibold">
                  {customer?.nomineeName
                    ? `${customer.nomineeName} (${customer.nomineeRelation || "—"})`
                    : "—"}
                </span>
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Servicing Agent:</span>
                <span className="font-bold">
                  {agent ? `${agent.name} (${agent.businessId})` : "Direct Branch"}
                </span>
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Agent Phone:</span>
                <span className="font-medium">{agent?.phone || branch?.phone || "—"}</span>
              </p>
              <p className="flex justify-between gap-2">
                <span className="text-slate-500">Policy Created:</span>
                <span className="font-semibold">{formatDate(policy.createdAt)}</span>
              </p>
            </div>
          </div>

          {/* Policy Schedule Details */}
          <div className="border border-slate-300 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-4 py-2 font-bold uppercase text-[11px] text-slate-700 border-b border-slate-300">
              Policy Financial Terms &amp; Schedule
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4">
              {policyType === "LOAN" && (
                <>
                  <div>
                    <p className="text-slate-500">Principal Sanctioned</p>
                    <p className="font-bold text-sm">{formatINR(policy.principalMinor || 0, true)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">EMI ({policy.repaymentFrequency || "MONTHLY"})</p>
                    <p className="font-bold text-sm text-[#2563EB]">
                      {formatINR(policy.dailyEmiMinor || policy.emiMinor || 0, true)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Interest Rate</p>
                    <p className="font-bold text-sm">{policy.interestRatePercent}% p.a.</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Tenure / Paid</p>
                    <p className="font-bold">
                      {policy.paidInstallments || 0} / {policy.tenureDays || policy.tenureMonths}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Disbursed Date</p>
                    <p className="font-bold">{policy.disbursedAt ? formatDate(policy.disbursedAt) : "Pending"}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Outstanding Balance</p>
                    <p className="font-bold text-rose-700">{formatINR(policy.outstandingMinor || 0, true)}</p>
                  </div>
                </>
              )}

              {policyType === "FD" && (
                <>
                  <div>
                    <p className="text-slate-500">Deposit Amount</p>
                    <p className="font-bold text-sm">{formatINR(policy.depositAmountMinor || 0, true)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Maturity Value</p>
                    <p className="font-bold text-sm text-emerald-700">
                      {formatINR(policy.maturityAmountMinor || 0, true)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Interest Rate</p>
                    <p className="font-bold text-sm">{policy.interestRatePercent}% p.a.</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Tenure</p>
                    <p className="font-bold">{policy.tenureMonths} Months</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Start Date</p>
                    <p className="font-bold">{policy.startDate ? formatDate(policy.startDate) : formatDate(policy.createdAt)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Maturity Date</p>
                    <p className="font-bold text-[#2563EB]">{policy.maturityDate ? formatDate(policy.maturityDate) : "—"}</p>
                  </div>
                </>
              )}

              {policyType === "RD" && (
                <>
                  <div>
                    <p className="text-slate-500">Installment ({policy.frequency || "MONTHLY"})</p>
                    <p className="font-bold text-sm">{formatINR(policy.monthlyInstallmentMinor || 0, true)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Maturity Value</p>
                    <p className="font-bold text-sm text-emerald-700">
                      {formatINR(policy.maturityAmountMinor || 0, true)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Interest Rate</p>
                    <p className="font-bold text-sm">{policy.interestRatePercent}% p.a.</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Paid / Total Installments</p>
                    <p className="font-bold">
                      {policy.paidInstallments || 0} / {policy.tenureMonths}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Next Due Date</p>
                    <p className="font-bold">{policy.nextDueDate ? formatDate(policy.nextDueDate) : "—"}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Maturity Date</p>
                    <p className="font-bold text-[#2563EB]">{policy.maturityDate ? formatDate(policy.maturityDate) : "—"}</p>
                  </div>
                </>
              )}

              {policyType === "DAILY_DEPOSIT" && (
                <>
                  <div>
                    <p className="text-slate-500">Daily Collection Amount</p>
                    <p className="font-bold text-sm">{formatINR(policy.dailyAmountMinor || 0, true)} / day</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Collection Fund Deposited</p>
                    <p className="font-bold text-sm text-emerald-700">
                      {formatINR(policy.totalDepositedMinor || 0, true)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Est. Maturity Value</p>
                    <p className="font-bold text-sm text-[#2563EB]">
                      {formatINR(policy.maturityAmountMinor || 0, true)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Collected Days / Tenure</p>
                    <p className="font-bold">
                      {policy.collectedDays || 0} / {policy.tenureDays} Days
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Next Collection Due</p>
                    <p className="font-bold">{policy.nextDueDate ? formatDate(policy.nextDueDate) : "—"}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Maturity Date</p>
                    <p className="font-bold text-[#2563EB]">{policy.maturityDate ? formatDate(policy.maturityDate) : "—"}</p>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Policy Updates & Transaction History Hardcopy Table */}
          <div className="border border-slate-300 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-4 py-2 font-bold uppercase text-[11px] text-slate-700 border-b border-slate-300 flex items-center justify-between">
              <span>Transaction History &amp; Collection Updates ({transactions.length})</span>
              <span>Hardcopy Statement</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                    <th className="py-2 px-3 font-bold">#</th>
                    <th className="py-2 px-3 font-bold">Date &amp; Time</th>
                    <th className="py-2 px-3 font-bold">Txn ID / Ref</th>
                    <th className="py-2 px-3 font-bold">Particulars</th>
                    <th className="py-2 px-3 font-bold text-right">Amount</th>
                    <th className="py-2 px-3 font-bold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 text-center text-slate-400">
                        No collection transactions recorded yet for this policy.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((t, idx) => (
                      <tr key={t._id}>
                        <td className="py-2 px-3 font-semibold text-slate-600">{idx + 1}</td>
                        <td className="py-2 px-3 whitespace-nowrap text-slate-600">{formatDateTime(t.createdAt)}</td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          <span className="font-bold text-[#2563EB]">{t.businessId}</span>
                          <span className="block text-[10px] text-slate-400">{t.referenceNumber}</span>
                        </td>
                        <td className="py-2 px-3 text-slate-800">{t.description}</td>
                        <td className="py-2 px-3 text-right font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                          {formatINR(t.amountMinor, true)}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-700">{t.status}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="pt-8 border-t border-slate-300 grid grid-cols-3 gap-4 text-center text-[11px] text-slate-600">
            <div>
              <div className="h-8 border-b border-slate-400 mx-4 mb-1" />
              <p className="font-semibold">Member Signature</p>
            </div>
            <div>
              <div className="h-8 border-b border-slate-400 mx-4 mb-1" />
              <p className="font-semibold">Agent Signature</p>
            </div>
            <div>
              <div className="h-8 border-b border-slate-400 mx-4 mb-1" />
              <p className="font-semibold">Authorized Branch Signatory</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function PolicyPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center text-sm text-slate-600">
          Loading Policy Certificate...
        </div>
      }
    >
      <PolicyContent />
    </Suspense>
  );
}

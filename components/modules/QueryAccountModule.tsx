"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Award,
  Building2,
  CalendarClock,
  FileSearch,
  Landmark,
  Loader2,
  Lock,
  PiggyBank,
  Printer,
  Search,
  ShieldCheck,
  UserCheck,
  UserCog,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { cn, formatDate, formatDateTime, formatINR } from "@/lib/utils";

interface MatchCustomer {
  _id: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  status: string;
  branchId?: { name: string; code: string };
  agentId?: { name: string; businessId: string };
}

interface QueryAccountSelected {
  customer: {
    _id: string;
    businessId: string;
    name: string;
    phone: string;
    email?: string;
    address?: string;
    city?: string;
    state?: string;
    nomineeName?: string;
    nomineeRelation?: string;
    panNumber?: string;
    aadhaarLast4?: string;
    kycStatus: string;
    membershipStatus: string;
    status: string;
    joinedAt: string;
    branchId?: { _id: string; name: string; code: string; city?: string; phone?: string };
    agentId?: { _id: string; name: string; businessId: string; phone?: string; levelName?: string };
  };
  branchAdmins: Array<{ _id: string; businessId: string; name: string; email?: string; phone?: string }>;
  account: { businessId: string; balanceMinor: number; availableBalanceMinor: number } | null;
  wallet: { businessId: string; balanceMinor: number; availableBalanceMinor: number } | null;
  memberships: Array<{
    _id: string;
    businessId: string;
    sharesCount: number;
    shareAmountMinor: number;
    entryFeeMinor: number;
    feeMinor: number;
    startDate: string;
    endDate: string;
    status: string;
    planId?: { name?: string };
  }>;
  totalSharesCount: number;
  totalShareAmountMinor: number;
  dailyDeposits: Array<{
    _id: string;
    businessId: string;
    planName: string;
    dailyAmountMinor: number;
    interestRatePercent: number;
    tenureDays: number;
    collectedDays: number;
    totalDepositedMinor: number;
    maturityAmountMinor: number;
    nextDueDate: string;
    maturityDate: string;
    createdAt: string;
    status: string;
  }>;
  rds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    frequency?: string;
    monthlyInstallmentMinor: number;
    interestRatePercent: number;
    tenureMonths: number;
    paidInstallments: number;
    totalDepositedMinor: number;
    maturityAmountMinor: number;
    nextDueDate: string;
    maturityDate: string;
    createdAt: string;
    status: string;
  }>;
  fds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    depositAmountMinor: number;
    interestRatePercent: number;
    tenureMonths: number;
    maturityAmountMinor: number;
    startDate?: string;
    maturityDate: string;
    createdAt: string;
    status: string;
  }>;
  loans: Array<{
    _id: string;
    businessId: string;
    loanType: string;
    repaymentFrequency?: string;
    principalMinor: number;
    interestRatePercent: number;
    tenureMonths: number;
    tenureDays?: number;
    emiMinor: number;
    dailyEmiMinor?: number;
    paidInstallments?: number;
    totalRepaidMinor?: number;
    outstandingMinor: number;
    disbursedAt?: string;
    nextDueDate?: string;
    createdAt: string;
    status: string;
  }>;
  loanRepayments: Array<{
    _id: string;
    businessId: string;
    installmentNumber: number;
    amountMinor: number;
    paidAt?: string;
    createdAt: string;
    status: string;
  }>;
  kycDocuments: Array<{
    _id: string;
    businessId: string;
    documentType: string;
    documentNumberMasked: string;
    status: string;
    createdAt: string;
  }>;
  transactions: Array<{
    _id: string;
    businessId: string;
    type: string;
    senderName: string;
    receiverName: string;
    amountMinor: number;
    description: string;
    createdAt: string;
    status: string;
  }>;
}

export function QueryAccountModule({ isCustomer = false }: { isCustomer?: boolean }) {
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<MatchCustomer[]>([]);
  const [selected, setSelected] = useState<QueryAccountSelected | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [detailTab, setDetailTab] = useState<"DRD" | "MIS" | "LOANS" | "SHARES" | "LEDGER">("DRD");

  const runQuery = useCallback(async (qValue = "", customerId = "") => {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams();
      if (qValue.trim()) qs.set("q", qValue.trim());
      if (customerId) qs.set("customerId", customerId);
      const res = await fetch(`/api/query-account?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Unable to fetch account query");
        return;
      }
      setMatches(json.data.matches || []);
      if (json.data.selected) {
        setSelected(json.data.selected);
      } else if (!customerId && !qValue && (json.data.matches || []).length > 0) {
        const firstId = json.data.matches[0]._id;
        const firstRes = await fetch(`/api/query-account?customerId=${encodeURIComponent(firstId)}`);
        const firstJson = await firstRes.json();
        if (firstJson.success && firstJson.data.selected) {
          setSelected(firstJson.data.selected);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => runQuery());
  }, [runQuery]);

  const totalDepositsMinor =
    (selected?.dailyDeposits || []).reduce((s, d) => s + (d.totalDepositedMinor || 0), 0) +
    (selected?.rds || []).reduce((s, r) => s + (r.totalDepositedMinor || 0), 0) +
    (selected?.fds || []).reduce((s, f) => s + (f.depositAmountMinor || 0), 0);
  const totalLoanOutMinor = (selected?.loans || []).reduce((s, l) => s + (l.outstandingMinor || 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileSearch className="h-6 w-6 text-[#2563EB]" />
            Query Account (A-to-Z Member Overview)
          </h1>
          <p className="text-xs text-slate-500">
            Complete DRD, RD, MIS/FD, Loan, Shares, Branch Admin &amp; Agent hierarchy with creation &amp; maturity dates.
          </p>
        </div>
        {selected && (
          <a
            href={`/passbook?customerId=${selected.customer._id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold shadow-sm"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Passbook
          </a>
        )}
      </div>

      {!isCustomer && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-sm">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runQuery(query);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by Member ID (MEM-...), Name, Phone, or Email..."
                className="w-full rounded-xl border border-slate-200 pl-10 pr-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold disabled:opacity-60"
            >
              {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Search
            </button>
          </form>

          {matches.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {matches.map((m) => {
                const isActive = selected?.customer?._id === m._id;
                return (
                  <button
                    key={m._id}
                    type="button"
                    onClick={() => void runQuery(query, m._id)}
                    className={cn(
                      "rounded-xl border px-3 py-1.5 text-left text-xs transition",
                      isActive
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB] font-bold"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <span>{m.name}</span>{" "}
                    <span className="text-[10px] opacity-80">({m.businessId})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {loading && !selected ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 flex items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          Loading account query details...
        </div>
      ) : selected ? (
        <div className="space-y-5">
          {/* Hierarchy & Member Profile Banner */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg font-extrabold text-slate-900">{selected.customer.name}</h2>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-[#2563EB]">
                    {selected.customer.businessId}
                  </span>
                  <StatusBadge status={selected.customer.status} />
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  {selected.customer.phone} {selected.customer.email ? `• ${selected.customer.email}` : ""} • Joined:{" "}
                  {formatDate(selected.customer.joinedAt)}
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Address: {[selected.customer.address, selected.customer.city, selected.customer.state].filter(Boolean).join(", ") || "—"}
                  {selected.customer.nomineeName
                    ? ` • Nominee: ${selected.customer.nomineeName} (${selected.customer.nomineeRelation || "—"})`
                    : ""}
                </p>
              </div>
              <div className="text-right text-xs space-y-1">
                <p className="font-bold text-[#2563EB]">
                  Shares Held: {selected.totalSharesCount} ({formatINR(selected.totalShareAmountMinor, true)})
                </p>
                <p className="text-slate-500">
                  KYC: <strong>{selected.customer.kycStatus}</strong> • Membership:{" "}
                  <strong>{selected.customer.membershipStatus}</strong>
                </p>
              </div>
            </div>

            {/* Reporting Hierarchy: Branch, Branch Admin, Agent */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1">
                <p className="text-[11px] font-bold uppercase text-slate-500 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-[#2563EB]" /> Under Branch
                </p>
                <p className="font-bold text-slate-900">
                  {selected.customer.branchId?.name || "—"} ({selected.customer.branchId?.code || "—"})
                </p>
                <p className="text-slate-500">{selected.customer.branchId?.city || ""}</p>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-1">
                <p className="text-[11px] font-bold uppercase text-[#2563EB] flex items-center gap-1.5">
                  <UserCog className="h-3.5 w-3.5" /> Under Branch Admin
                </p>
                {selected.branchAdmins.length > 0 ? (
                  selected.branchAdmins.map((adm) => (
                    <div key={adm._id}>
                      <p className="font-bold text-slate-900">
                        {adm.name} <span className="text-[#2563EB]">({adm.businessId})</span>
                      </p>
                      <p className="text-slate-600">{adm.phone || adm.email || "Active Branch Admin"}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500">Head Office / Super Admin</p>
                )}
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 space-y-1">
                <p className="text-[11px] font-bold uppercase text-emerald-700 flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5" /> Under Agent
                </p>
                {selected.customer.agentId ? (
                  <>
                    <p className="font-bold text-slate-900">
                      {selected.customer.agentId.name}{" "}
                      <span className="text-emerald-700">({selected.customer.agentId.businessId})</span>
                    </p>
                    <p className="text-slate-600">
                      {selected.customer.agentId.levelName || "Agent"} Tier • {selected.customer.agentId.phone || ""}
                    </p>
                  </>
                ) : (
                  <p className="text-slate-500">Direct Member (No Agent)</p>
                )}
              </div>
            </div>
          </div>

          {/* 4 Summary KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <Wallet className="h-4 w-4 text-[#2563EB] mb-1.5" />
              <p className="text-lg font-extrabold text-slate-900">
                {formatINR(selected.account?.balanceMinor ?? selected.wallet?.balanceMinor ?? 0, true)}
              </p>
              <p className="text-[11px] text-slate-500">Savings / Wallet ({selected.account?.businessId || "ACC"})</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <Award className="h-4 w-4 text-violet-600 mb-1.5" />
              <p className="text-lg font-extrabold text-slate-900">
                {selected.totalSharesCount} Shares ({formatINR(selected.totalShareAmountMinor, true)})
              </p>
              <p className="text-[11px] text-slate-500">Total Shareholding</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <PiggyBank className="h-4 w-4 text-emerald-600 mb-1.5" />
              <p className="text-lg font-extrabold text-slate-900">{formatINR(totalDepositsMinor, true)}</p>
              <p className="text-[11px] text-slate-500">
                DRD ({selected.dailyDeposits.length + selected.rds.length}) &amp; FD/MIS ({selected.fds.length})
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <Landmark className="h-4 w-4 text-amber-600 mb-1.5" />
              <p className="text-lg font-extrabold text-slate-900">{formatINR(totalLoanOutMinor, true)}</p>
              <p className="text-[11px] text-slate-500">Loan Outstanding ({selected.loans.length} Loans)</p>
            </div>
          </div>

          {/* Detail Section Tabs */}
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-200/70 p-1">
            {(
              [
                { key: "DRD", label: `DRD & RD (${selected.dailyDeposits.length + selected.rds.length})` },
                { key: "MIS", label: `FD / MIS (${selected.fds.length})` },
                { key: "LOANS", label: `Loans (${selected.loans.length})` },
                { key: "SHARES", label: `Shares & KYC (${selected.memberships.length})` },
                { key: "LEDGER", label: `Ledger (${selected.transactions.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setDetailTab(t.key)}
                className={cn(
                  "rounded-lg px-3 py-2 text-xs font-bold transition",
                  detailTab === t.key ? "bg-[#2563EB] text-white shadow-sm" : "text-slate-600 hover:text-slate-900"
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* DRD (Daily Deposit & RD) */}
          {detailTab === "DRD" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <CalendarClock className="h-4 w-4 text-emerald-600" />
                  Daily Deposit Accounts (DRD Daily)
                </h3>
                {selected.dailyDeposits.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">No Daily Deposit accounts.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {selected.dailyDeposits.map((dd) => (
                      <div key={dd._id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#2563EB]">
                            {dd.businessId} • {dd.planName}
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={`/policy?type=DAILY_DEPOSIT&id=${dd._id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                            >
                              <Printer className="h-3 w-3" /> Print Policy &amp; Txns
                            </a>
                            <StatusBadge status={dd.status} />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                          <p>Daily: <strong className="text-slate-900">{formatINR(dd.dailyAmountMinor, true)}</strong></p>
                          <p>Collected: <strong>{dd.collectedDays}/{dd.tenureDays} days</strong></p>
                          <p>Fund: <strong className="text-emerald-700">{formatINR(dd.totalDepositedMinor, true)}</strong></p>
                          <p>Est. Maturity: <strong>{formatINR(dd.maturityAmountMinor, true)}</strong></p>
                          <p>Created: <strong>{formatDate(dd.createdAt)}</strong></p>
                          <p>Next Due: <strong>{formatDate(dd.nextDueDate)}</strong></p>
                          <p>Matures On: <strong>{formatDate(dd.maturityDate)}</strong></p>
                          <p>Rate: <strong>{dd.interestRatePercent}% p.a.</strong></p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <PiggyBank className="h-4 w-4 text-[#2563EB]" />
                  Recurring Deposit Accounts (RD)
                </h3>
                {selected.rds.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">No Recurring Deposit accounts.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {selected.rds.map((r) => (
                      <div key={r._id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#2563EB]">
                            {r.businessId} • {r.planName} ({r.frequency || "MONTHLY"})
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={`/policy?type=RD&id=${r._id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                            >
                              <Printer className="h-3 w-3" /> Print Policy
                            </a>
                            <StatusBadge status={r.status} />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                          <p>Installment: <strong className="text-slate-900">{formatINR(r.monthlyInstallmentMinor, true)}</strong></p>
                          <p>Paid: <strong>{r.paidInstallments}/{r.tenureMonths}</strong></p>
                          <p>Deposited: <strong className="text-emerald-700">{formatINR(r.totalDepositedMinor, true)}</strong></p>
                          <p>Maturity: <strong>{formatINR(r.maturityAmountMinor, true)}</strong></p>
                          <p>Created: <strong>{formatDate(r.createdAt)}</strong></p>
                          <p>Next Due: <strong>{formatDate(r.nextDueDate)}</strong></p>
                          <p>Matures On: <strong>{formatDate(r.maturityDate)}</strong></p>
                          <p>Rate: <strong>{r.interestRatePercent}% p.a.</strong></p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* MIS / FD */}
          {detailTab === "MIS" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Lock className="h-4 w-4 text-emerald-600" />
                Fixed Deposit / MIS Accounts
              </h3>
              {selected.fds.length === 0 ? (
                <p className="text-xs text-slate-400 py-3">No Fixed Deposit / MIS accounts.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {selected.fds.map((f) => (
                    <div key={f._id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#2563EB]">
                          {f.businessId} • {f.planName}
                        </span>
                        <div className="flex items-center gap-2">
                          <a
                            href={`/policy?type=FD&id=${f._id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            <Printer className="h-3 w-3" /> Print Policy
                          </a>
                          <StatusBadge status={f.status} />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                        <p>Deposit: <strong className="text-slate-900">{formatINR(f.depositAmountMinor, true)}</strong></p>
                        <p>Maturity: <strong className="text-emerald-700">{formatINR(f.maturityAmountMinor, true)}</strong></p>
                        <p>Rate: <strong>{f.interestRatePercent}% p.a.</strong></p>
                        <p>Tenure: <strong>{f.tenureMonths} Months</strong></p>
                        <p>Created: <strong>{formatDate(f.createdAt)}</strong></p>
                        <p>Start Date: <strong>{f.startDate ? formatDate(f.startDate) : "—"}</strong></p>
                        <p>Matures On: <strong>{formatDate(f.maturityDate)}</strong></p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* LOANS */}
          {detailTab === "LOANS" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Landmark className="h-4 w-4 text-[#2563EB]" />
                  Loan Accounts (Regular &amp; Daily Loans)
                </h3>
                {selected.loans.length === 0 ? (
                  <p className="text-xs text-slate-400 py-3">No loan accounts.</p>
                ) : (
                  <div className="space-y-2.5 text-xs">
                    {selected.loans.map((l) => (
                      <div key={l._id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#2563EB]">
                            {l.businessId} • {l.loanType} ({l.repaymentFrequency || "MONTHLY"})
                          </span>
                          <div className="flex items-center gap-2">
                            <a
                              href={`/policy?type=LOAN&id=${l._id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
                            >
                              <Printer className="h-3 w-3" /> Print Policy
                            </a>
                            <StatusBadge status={l.status} />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                          <p>Principal: <strong className="text-slate-900">{formatINR(l.principalMinor, true)}</strong></p>
                          <p>EMI: <strong>{formatINR(l.dailyEmiMinor || l.emiMinor, true)}</strong></p>
                          <p>Outstanding: <strong className="text-rose-700">{formatINR(l.outstandingMinor, true)}</strong></p>
                          <p>Repaid: <strong className="text-emerald-700">{formatINR(l.totalRepaidMinor || 0, true)}</strong></p>
                          <p>Created: <strong>{formatDate(l.createdAt)}</strong></p>
                          <p>Disbursed: <strong>{l.disbursedAt ? formatDate(l.disbursedAt) : "—"}</strong></p>
                          <p>Next Due: <strong>{l.nextDueDate ? formatDate(l.nextDueDate) : "—"}</strong></p>
                          <p>
                            Paid Inst.:{" "}
                            <strong>
                              {l.paidInstallments || 0}/{l.tenureDays || l.tenureMonths}
                            </strong>
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {selected.loanRepayments.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
                  <h4 className="font-bold text-slate-800">Recent EMI Repayments</h4>
                  {selected.loanRepayments.map((rep) => (
                    <div key={rep._id} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                      <span>
                        {rep.businessId} • Installment #{rep.installmentNumber} ({formatDateTime(rep.paidAt || rep.createdAt)})
                      </span>
                      <span className="font-bold text-emerald-700">{formatINR(rep.amountMinor, true)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* SHARES & KYC */}
          {detailTab === "SHARES" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-[#2563EB]" />
                  Memberships &amp; Shares
                </h3>
                {selected.memberships.length === 0 ? (
                  <p className="text-slate-400 py-3">No membership records.</p>
                ) : (
                  selected.memberships.map((m) => (
                    <div key={m._id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                      <div className="flex justify-between">
                        <span className="font-bold text-slate-900">
                          {m.planId?.name || "Membership"} ({m.businessId})
                        </span>
                        <StatusBadge status={m.status} />
                      </div>
                      <p className="text-slate-600">
                        Shares: <strong>{m.sharesCount}</strong> • Share Value:{" "}
                        <strong>{formatINR(m.shareAmountMinor, true)}</strong> • Entry:{" "}
                        <strong>{formatINR(m.entryFeeMinor, true)}</strong>
                      </p>
                      <p className="text-slate-400">
                        Valid: {formatDate(m.startDate)} → {formatDate(m.endDate)}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  KYC Documents
                </h3>
                {selected.kycDocuments.length === 0 ? (
                  <p className="text-slate-400 py-3">No KYC documents uploaded.</p>
                ) : (
                  selected.kycDocuments.map((k) => (
                    <div key={k._id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                      <div>
                        <p className="font-bold text-slate-900">
                          {k.documentType} ({k.businessId})
                        </p>
                        <p className="text-slate-500">
                          {k.documentNumberMasked} • {formatDate(k.createdAt)}
                        </p>
                      </div>
                      <StatusBadge status={k.status} />
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* LEDGER */}
          {detailTab === "LEDGER" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
              <h3 className="text-sm font-bold text-slate-900 mb-2">Recent Account Transactions</h3>
              {selected.transactions.length === 0 ? (
                <p className="text-slate-400 py-4 text-center">No transactions recorded.</p>
              ) : (
                selected.transactions.map((t) => (
                  <div key={t._id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="font-semibold text-slate-900">
                        {t.businessId} • {t.type.replace(/_/g, " ")}
                      </p>
                      <p className="text-slate-500">{t.description}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(t.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900">{formatINR(t.amountMinor, true)}</p>
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

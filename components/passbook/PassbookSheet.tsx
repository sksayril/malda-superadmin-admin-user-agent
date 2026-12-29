"use client";

import React from "react";
import { Building2, Printer } from "lucide-react";
import { formatDate, formatDateTime, formatINR } from "@/lib/utils";

export interface PassbookData {
  organizationName: string;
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
    branchId?: {
      name?: string;
      code?: string;
      address?: string;
      city?: string;
      state?: string;
      phone?: string;
      email?: string;
    };
    agentId?: {
      name?: string;
      businessId?: string;
    };
  };
  account: { businessId: string; balanceMinor: number; availableBalanceMinor: number } | null;
  currentBalanceMinor: number;
  entries: Array<{
    _id: string;
    businessId: string;
    referenceNumber: string;
    date: string;
    type: string;
    particulars: string;
    debitMinor: number;
    creditMinor: number;
    balanceMinor: number;
    status: string;
  }>;
  loans: Array<{
    _id: string;
    businessId: string;
    loanType: string;
    principalMinor: number;
    outstandingMinor: number;
    status: string;
  }>;
  fds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    depositAmountMinor: number;
    maturityAmountMinor: number;
    maturityDate?: string;
    status: string;
  }>;
  rds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    monthlyInstallmentMinor: number;
    totalDepositedMinor: number;
    maturityAmountMinor: number;
    nextDueDate?: string;
    status: string;
  }>;
  totalSharesCount?: number;
  totalShareAmountMinor?: number;
  generatedAt: string;
}

export function PassbookSheet({
  data,
  showPrintButton = true,
}: {
  data: PassbookData;
  showPrintButton?: boolean;
}) {
  const { organizationName, customer, account, currentBalanceMinor, entries, loans, fds, rds, generatedAt } = data;
  const branch = customer.branchId;

  return (
    <div className="bg-white text-slate-900 rounded-2xl border border-slate-300 shadow-sm print:shadow-none print:border-0 print:rounded-none overflow-hidden">
      {showPrintButton && (
        <div className="print:hidden flex items-center justify-between bg-slate-50 border-b border-slate-200 px-6 py-3">
          <p className="text-xs text-slate-600 font-medium">
            Official Banking Passbook Format • Ready for Print / Save as PDF
          </p>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2 text-xs font-semibold shadow-sm"
          >
            <Printer className="h-4 w-4" />
            Print / Save Passbook PDF
          </button>
        </div>
      )}

      <div className="p-6 sm:p-8 print:p-4 space-y-6">
        {/* Bank / Samiti Passbook Header */}
        <div className="border-b-2 border-[#0F172A] pb-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="h-12 w-12 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0 print:border print:border-slate-900">
              <Building2 className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight uppercase text-[#0F172A]">
                {organizationName}
              </h1>
              <p className="text-xs font-semibold text-slate-700">
                {branch?.name || "Main Branch"} {branch?.code ? `(${branch.code})` : ""}
              </p>
              <p className="text-[11px] text-slate-500">
                {[branch?.address, branch?.city, branch?.state].filter(Boolean).join(", ")}
                {branch?.phone ? ` • Ph: ${branch.phone}` : ""}
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="inline-block border border-[#0F172A] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0F172A] rounded">
              Member Passbook
            </span>
            <p className="text-[11px] text-slate-500 mt-1.5">Printed: {formatDateTime(generatedAt)}</p>
          </div>
        </div>

        {/* Account Holder Details Box */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-300 bg-slate-50/60 p-4 text-xs">
          <div className="space-y-1.5">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Account Holder:</span>
              <span className="font-bold text-slate-900">{customer.name}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Member ID / CIF:</span>
              <span className="font-bold text-[#2563EB]">{customer.businessId}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Account Number:</span>
              <span className="font-bold text-slate-900">{account?.businessId || `ACC-${customer.businessId}`}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Mobile / Email:</span>
              <span className="font-medium text-slate-800">
                {customer.phone}
                {customer.email ? ` • ${customer.email}` : ""}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Address:</span>
              <span className="font-medium text-slate-800 text-right">
                {[customer.address, customer.city, customer.state].filter(Boolean).join(", ") || "—"}
              </span>
            </div>
          </div>

          <div className="space-y-1.5 sm:border-l sm:border-slate-300 sm:pl-4">
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Account Opening Date:</span>
              <span className="font-medium text-slate-800">{formatDate(customer.joinedAt)}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Nominee:</span>
              <span className="font-medium text-slate-800">
                {customer.nomineeName
                  ? `${customer.nomineeName}${customer.nomineeRelation ? ` (${customer.nomineeRelation})` : ""}`
                  : "—"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Assigned Agent:</span>
              <span className="font-medium text-slate-800">
                {customer.agentId ? `${customer.agentId.name} (${customer.agentId.businessId})` : "Direct"}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">KYC / Membership:</span>
              <span className="font-semibold text-slate-900">
                {customer.kycStatus} / {customer.membershipStatus}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-slate-500">Total Shares Held:</span>
              <span className="font-bold text-[#2563EB]">
                {data.totalSharesCount ?? 0} Shares ({formatINR(data.totalShareAmountMinor || 0, true)})
              </span>
            </div>
            <div className="flex justify-between gap-2 pt-1 border-t border-slate-200">
              <span className="font-bold text-slate-700">Available Balance:</span>
              <span className="text-sm font-extrabold text-emerald-700">{formatINR(currentBalanceMinor, true)}</span>
            </div>
          </div>
        </div>

        {/* Passbook Statement Table */}
        <div>
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
            Statement of Account / Passbook Entries
          </h2>
          <div className="overflow-x-auto border border-slate-300 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-[11px] uppercase text-slate-700">
                  <th className="py-2.5 px-3 font-bold">Date</th>
                  <th className="py-2.5 px-3 font-bold">Txn ID / Ref</th>
                  <th className="py-2.5 px-3 font-bold">Particulars</th>
                  <th className="py-2.5 px-3 font-bold text-right">Debit (Dr)</th>
                  <th className="py-2.5 px-3 font-bold text-right">Credit (Cr)</th>
                  <th className="py-2.5 px-3 font-bold text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {entries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400">
                      No transactions recorded yet.
                    </td>
                  </tr>
                ) : (
                  entries.map((entry) => (
                    <tr key={entry._id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600">{formatDate(entry.date)}</td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <p className="font-semibold text-[#2563EB]">{entry.businessId}</p>
                        <p className="text-[10px] text-slate-400">{entry.referenceNumber}</p>
                      </td>
                      <td className="py-2 px-3 text-slate-800 max-w-[260px]">{entry.particulars}</td>
                      <td className="py-2 px-3 text-right font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                        {entry.debitMinor > 0 ? formatINR(entry.debitMinor, true) : "—"}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                        {entry.creditMinor > 0 ? formatINR(entry.creditMinor, true) : "—"}
                      </td>
                      <td className="py-2 px-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatINR(entry.balanceMinor, true)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Summary of Loans, FDs, RDs */}
        {(loans.length > 0 || fds.length > 0 || rds.length > 0) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl border border-slate-300 p-3">
              <p className="font-bold text-slate-800 mb-1.5 uppercase text-[11px]">Loans ({loans.length})</p>
              {loans.length === 0 ? (
                <p className="text-slate-400">None</p>
              ) : (
                loans.slice(0, 3).map((l) => (
                  <p key={l._id} className="text-[11px] text-slate-700">
                    {l.businessId} ({l.loanType}) • Out: {formatINR(l.outstandingMinor, true)} [{l.status}]
                  </p>
                ))
              )}
            </div>
            <div className="rounded-xl border border-slate-300 p-3">
              <p className="font-bold text-slate-800 mb-1.5 uppercase text-[11px]">Fixed Deposits ({fds.length})</p>
              {fds.length === 0 ? (
                <p className="text-slate-400">None</p>
              ) : (
                fds.slice(0, 3).map((f) => (
                  <p key={f._id} className="text-[11px] text-slate-700">
                    {f.businessId} • Mat: {formatINR(f.maturityAmountMinor, true)} [{f.status}]
                  </p>
                ))
              )}
            </div>
            <div className="rounded-xl border border-slate-300 p-3">
              <p className="font-bold text-slate-800 mb-1.5 uppercase text-[11px]">Recurring Deposits ({rds.length})</p>
              {rds.length === 0 ? (
                <p className="text-slate-400">None</p>
              ) : (
                rds.slice(0, 3).map((r) => (
                  <p key={r._id} className="text-[11px] text-slate-700">
                    {r.businessId} • Dep: {formatINR(r.totalDepositedMinor, true)} [{r.status}]
                  </p>
                ))
              )}
            </div>
          </div>
        )}

        {/* Official Footer & Stamp Area */}
        <div className="pt-6 border-t border-slate-300 flex flex-wrap items-end justify-between gap-4 text-[11px] text-slate-500">
          <div>
            <p className="font-semibold text-slate-700">{organizationName}</p>
            <p>This is a computer-generated passbook statement. Please verify entries with branch records.</p>
          </div>
          <div className="text-right">
            <div className="h-10 w-40 border-b border-slate-400 ml-auto mb-1" />
            <p className="font-semibold text-slate-700">Authorized Signatory / Branch Stamp</p>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { BookOpen, Loader2, Plus, Scale } from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTime, formatINR } from "@/lib/utils";

interface CoaItem {
  _id: string;
  code: string;
  name: string;
  category: string;
  normalBalance: string;
  balanceMinor: number;
}

interface JournalItem {
  _id: string;
  businessId: string;
  entryType: string;
  narration: string;
  totalDebitMinor: number;
  totalCreditMinor: number;
  postedAt: string;
  status: string;
}

export function AccountingModule() {
  const { toast } = useToast();
  const [tab, setTab] = useState<"COA" | "JOURNALS" | "STATEMENTS">("COA");
  const [accounts, setAccounts] = useState<CoaItem[]>([]);
  const [journals, setJournals] = useState<JournalItem[]>([]);
  const [statements, setStatements] = useState({
    assetsMinor: 0,
    liabilitiesMinor: 0,
    equityMinor: 0,
    incomeMinor: 0,
    expenseMinor: 0,
    netProfitMinor: 0,
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [entryType, setEntryType] = useState<"JOURNAL" | "PAYMENT" | "RECEIPT" | "CONTRA">("JOURNAL");
  const [narration, setNarration] = useState("");
  const [debitAccountId, setDebitAccountId] = useState("");
  const [creditAccountId, setCreditAccountId] = useState("");
  const [amount, setAmount] = useState(1000);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/accounting");
    const json = await res.json();
    if (json.success) {
      setAccounts(json.data.accounts || []);
      setJournals(json.data.journals || []);
      setStatements(json.data.statements);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handlePostJournal(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/accounting", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entryType,
          narration,
          lines: [
            { accountId: debitAccountId, debit: amount, credit: 0 },
            { accountId: creditAccountId, debit: 0, credit: amount },
          ],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Balanced journal posted", type: "success" });
      setModalOpen(false);
      loadData();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Accounting & Double-Entry Ledger</h1>
          <p className="text-xs text-slate-500">
            Chart of Accounts, balanced Journal Entries, Trial Balance, Profit & Loss and Balance Sheet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] text-white px-4 py-2.5 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          Post Journal Entry
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Assets" value={formatINR(statements.assetsMinor, true)} icon={Scale} tone="blue" />
        <KpiCard title="Total Liabilities" value={formatINR(statements.liabilitiesMinor, true)} icon={BookOpen} tone="amber" />
        <KpiCard title="Total Income" value={formatINR(statements.incomeMinor, true)} icon={BookOpen} tone="green" />
        <KpiCard title="Net Profit" value={formatINR(statements.netProfitMinor, true)} icon={Scale} tone="violet" />
      </div>

      <div className="flex gap-2">
        {(["COA", "JOURNALS", "STATEMENTS"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              tab === t ? "bg-[#2563EB] text-white" : "bg-white border border-slate-200 text-slate-600"
            }`}
          >
            {t === "COA" ? "Chart of Accounts" : t === "JOURNALS" ? "Journal Entries" : "Financial Statements"}
          </button>
        ))}
      </div>

      {tab === "COA" && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-100 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Account Name</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Normal Balance</th>
                <th className="px-4 py-3 text-right">Current Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((acc) => (
                <tr key={acc._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#2563EB]">{acc.code}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{acc.name}</td>
                  <td className="px-4 py-3 text-xs">{acc.category}</td>
                  <td className="px-4 py-3 text-xs">{acc.normalBalance}</td>
                  <td className="px-4 py-3 text-right font-bold">{formatINR(acc.balanceMinor, true)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "JOURNALS" && (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 border-b border-slate-100 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Journal ID</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Narration</th>
                <th className="px-4 py-3 text-right">Debit</th>
                <th className="px-4 py-3 text-right">Credit</th>
                <th className="px-4 py-3">Posted At</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {journals.map((j) => (
                <tr key={j._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-[#2563EB]">{j.businessId}</td>
                  <td className="px-4 py-3 text-xs">{j.entryType}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">{j.narration}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatINR(j.totalDebitMinor, true)}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatINR(j.totalCreditMinor, true)}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatDateTime(j.postedAt)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={j.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "STATEMENTS" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-bold text-slate-900">Profit & Loss Statement</h3>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Total Income</span>
              <span className="font-semibold text-emerald-700">{formatINR(statements.incomeMinor, true)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Total Expenses</span>
              <span className="font-semibold text-rose-700">{formatINR(statements.expenseMinor, true)}</span>
            </div>
            <div className="border-t pt-2 flex justify-between text-base font-bold">
              <span>Net Profit / Loss</span>
              <span>{formatINR(statements.netProfitMinor, true)}</span>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
            <h3 className="font-bold text-slate-900">Balance Sheet Summary</h3>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Total Assets</span>
              <span className="font-semibold">{formatINR(statements.assetsMinor, true)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Total Liabilities</span>
              <span className="font-semibold">{formatINR(statements.liabilitiesMinor, true)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Equity Capital</span>
              <span className="font-semibold">{formatINR(statements.equityMinor, true)}</span>
            </div>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Post Balanced Journal Entry">
        <form onSubmit={handlePostJournal} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Entry Type</label>
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as typeof entryType)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="JOURNAL">Journal</option>
                <option value="PAYMENT">Payment</option>
                <option value="RECEIPT">Receipt</option>
                <option value="CONTRA">Contra</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Debit Account</label>
            <select
              required
              value={debitAccountId}
              onChange={(e) => setDebitAccountId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select debit account...</option>
              {accounts.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.code} - {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Credit Account</label>
            <select
              required
              value={creditAccountId}
              onChange={(e) => setCreditAccountId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select credit account...</option>
              {accounts.map((a) => (
                <option key={a._id} value={a._id}>
                  {a.code} - {a.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Narration</label>
            <input
              required
              value={narration}
              onChange={(e) => setNarration(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? "Posting..." : "Post Entry"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

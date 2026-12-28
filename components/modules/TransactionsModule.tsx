"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, RotateCcw } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTime, formatINR } from "@/lib/utils";

interface TxnRow {
  _id: string;
  businessId: string;
  referenceNumber: string;
  type: string;
  senderName: string;
  receiverName: string;
  amountMinor: number;
  description: string;
  status: string;
  createdAt: string;
  branchId?: { name: string; code: string };
}

export function TransactionsModule() {
  const { toast } = useToast();
  const [items, setItems] = useState<TxnRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ _id: string; name: string; businessId: string }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    customerId: "",
    type: "DEPOSIT" as "DEPOSIT" | "WITHDRAWAL",
    amount: 5000,
    description: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search,
        type: typeFilter,
      });
      const res = await fetch(`/api/transactions?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, typeFilter]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    fetch("/api/customers?limit=100")
      .then((r) => r.json())
      .then((j) => j.success && setCustomers(j.data.items));
  }, [loadData]);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          idempotencyKey: `TX-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Transaction posted", description: json.data.businessId, type: "success" });
      setModalOpen(false);
      loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReverse(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/transactions/${id}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "Reversal entry requested by administrator" }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Reversal failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Reversal posted", description: `Created ${json.data.businessId}`, type: "success" });
      loadData();
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<TxnRow>[] = [
    {
      header: "Transaction ID",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-[#2563EB]">{row.original.businessId}</p>
          <p className="text-[11px] text-slate-400">{row.original.referenceNumber}</p>
        </div>
      ),
    },
    {
      header: "Type",
      cell: ({ row }) => (
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
          {row.original.type.replace(/_/g, " ")}
        </span>
      ),
    },
    {
      header: "Parties",
      cell: ({ row }) => (
        <div className="text-xs">
          <p className="font-medium text-slate-800">{row.original.senderName} → {row.original.receiverName}</p>
          <p className="text-[11px] text-slate-400 truncate max-w-[220px]">{row.original.description}</p>
        </div>
      ),
    },
    {
      header: "Branch",
      cell: ({ row }) => row.original.branchId?.code || "—",
    },
    {
      header: "Amount",
      cell: ({ row }) => <span className="font-bold text-slate-900">{formatINR(row.original.amountMinor, true)}</span>,
    },
    { header: "Timestamp", cell: ({ row }) => <span className="text-xs text-slate-500">{formatDateTime(row.original.createdAt)}</span> },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) => {
        const isBusy = busyId === row.original._id;
        return row.original.status === "POSTED" && row.original.type !== "REVERSAL" ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => handleReverse(row.original._id)}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 disabled:opacity-60"
          >
            {isBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <RotateCcw className="h-3 w-3" />}
            Reverse
          </button>
        ) : null;
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Transactions</h1>
          <p className="text-xs text-slate-500">
            Immutable financial transaction ledger. Posted transactions can only be corrected via reversal entries.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] text-white px-4 py-2.5 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          New Ledger Entry
        </button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={loading}
        searchValue={search}
        onSearchChange={(v) => {
          setPage(1);
          setSearch(v);
        }}
        searchPlaceholder="Search by transaction ID, reference, sender or receiver..."
        selectFilters={[
          {
            key: "type",
            label: "All Types",
            value: typeFilter,
            onChange: (v) => {
              setPage(1);
              setTypeFilter(v);
            },
            options: [
              { label: "Deposit", value: "DEPOSIT" },
              { label: "Withdrawal", value: "WITHDRAWAL" },
              { label: "Transfer", value: "TRANSFER" },
              { label: "Loan Disbursement", value: "LOAN_DISBURSEMENT" },
              { label: "Loan Repayment", value: "LOAN_REPAYMENT" },
              { label: "FD Entry", value: "FD_ENTRY" },
              { label: "RD Installment", value: "RD_INSTALLMENT" },
              { label: "Reversal", value: "REVERSAL" },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearch("");
          setTypeFilter("");
          setPage(1);
        }}
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Post Member Transaction">
        <form onSubmit={handlePost} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Member</label>
            <select
              required
              value={form.customerId}
              onChange={(e) => setForm({ ...form, customerId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Choose member...</option>
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.businessId})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as "DEPOSIT" | "WITHDRAWAL" })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="DEPOSIT">Deposit</option>
                <option value="WITHDRAWAL">Withdrawal</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <input
              required
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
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
              {submitting ? "Posting..." : "Post Transaction"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

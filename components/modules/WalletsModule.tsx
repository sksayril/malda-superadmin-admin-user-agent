"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Loader2, Plus, Wallet } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatINR } from "@/lib/utils";

interface WalletRow {
  _id: string;
  businessId: string;
  ownerType: string;
  ownerName: string;
  balanceMinor: number;
  availableBalanceMinor: number;
  pendingBalanceMinor: number;
  status: string;
  branchId?: { name: string; code: string };
}

export function WalletsModule({ panelType = "BRANCH_ADMIN" }: { panelType?: "SUPER_ADMIN" | "BRANCH_ADMIN" }) {
  const { toast } = useToast();
  const [items, setItems] = useState<WalletRow[]>([]);
  const [summary, setSummary] = useState<Array<{ _id: string; totalBalance: number; count: number }>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [ownerType, setOwnerType] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    walletId: "",
    operation: "CREDIT" as "CREDIT" | "DEBIT" | "RECHARGE_REQUEST" | "TRANSFER" | "WITHDRAWAL_REQUEST",
    amount: 5000,
    targetWalletId: "",
    description: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit), search, ownerType });
      const res = await fetch(`/api/wallets?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setSummary(json.data.summary || []);
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, ownerType]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handleOperate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/wallets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          idempotencyKey: `WOP-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Operation failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: json.message, type: "success" });
      setModalOpen(false);
      loadData();
    } finally {
      setSubmitting(false);
    }
  }

  const byType = Object.fromEntries(summary.map((s) => [s._id, s.totalBalance]));

  const columns: ColumnDef<WalletRow>[] = [
    { header: "Wallet ID", cell: ({ row }) => <span className="font-semibold text-[#2563EB]">{row.original.businessId}</span> },
    {
      header: "Owner",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.ownerName}</p>
          <p className="text-[11px] text-slate-400">{row.original.ownerType}</p>
        </div>
      ),
    },
    { header: "Branch", cell: ({ row }) => row.original.branchId?.name || "—" },
    {
      header: "Available Balance",
      cell: ({ row }) => (
        <span className="font-bold text-slate-900">{formatINR(row.original.availableBalanceMinor, true)}</span>
      ),
    },
    {
      header: "Pending",
      cell: ({ row }) => <span className="text-amber-700">{formatINR(row.original.pendingBalanceMinor, true)}</span>,
    },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => {
            setForm({ ...form, walletId: row.original._id, description: `Wallet operation for ${row.original.ownerName}` });
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB]"
        >
          <ArrowUpRight className="h-3.5 w-3.5" />
          Transact
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Wallet Management</h1>
          <p className="text-xs text-slate-500">
            Manage Agent, Admin & Customer ledger wallets. All movements post to double-entry accounting.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {items.some((w) => w.ownerType === "ADMIN") && (
            <button
              type="button"
              onClick={() => {
                const adminWallet = items.find((w) => w.ownerType === "ADMIN");
                if (adminWallet) {
                  setForm({
                    walletId: adminWallet._id,
                    operation: "WITHDRAWAL_REQUEST",
                    amount: 5000,
                    targetWalletId: "",
                    description: "Admin wallet withdrawal request to Super Admin",
                  });
                  setModalOpen(true);
                }
              }}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2563EB] bg-blue-50 text-[#2563EB] px-4 py-2.5 text-xs font-semibold hover:bg-blue-100"
            >
              <ArrowUpRight className="h-4 w-4" />
              Request Admin Withdrawal
            </button>
          )}
          {panelType === "SUPER_ADMIN" && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] text-white px-4 py-2.5 text-xs font-semibold"
            >
              <Plus className="h-4 w-4" />
              Wallet Operation
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard title="Admin Wallets Total" value={formatINR(byType.ADMIN || 0, true)} icon={Wallet} tone="blue" />
        <KpiCard title="Agent Wallets Total" value={formatINR(byType.AGENT || 0, true)} icon={Wallet} tone="green" />
        <KpiCard title="Customer Wallets Total" value={formatINR(byType.CUSTOMER || 0, true)} icon={Wallet} tone="violet" />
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
        selectFilters={[
          {
            key: "ownerType",
            label: "All Owner Types",
            value: ownerType,
            onChange: (v) => {
              setPage(1);
              setOwnerType(v);
            },
            options: [
              { label: "Admin", value: "ADMIN" },
              { label: "Agent", value: "AGENT" },
              { label: "Customer", value: "CUSTOMER" },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearch("");
          setOwnerType("");
          setPage(1);
        }}
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Wallet Ledger Operation">
        <form onSubmit={handleOperate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Source Wallet</label>
            <select
              required
              value={form.walletId}
              onChange={(e) => setForm({ ...form, walletId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Select wallet...</option>
              {items.map((w) => (
                <option key={w._id} value={w._id}>
                  {w.ownerName} ({w.ownerType} • {formatINR(w.availableBalanceMinor, true)})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Operation</label>
              <select
                value={form.operation}
                disabled={panelType !== "SUPER_ADMIN"}
                onChange={(e) => setForm({ ...form, operation: e.target.value as typeof form.operation })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
              >
                {panelType === "SUPER_ADMIN" && (
                  <>
                    <option value="CREDIT">Direct Credit (Add Fund)</option>
                    <option value="DEBIT">Direct Debit</option>
                    <option value="RECHARGE_REQUEST">Recharge Request (Approval)</option>
                    <option value="TRANSFER">Wallet Transfer</option>
                  </>
                )}
                <option value="WITHDRAWAL_REQUEST">Withdrawal Request (To Super Admin)</option>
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
          {form.operation === "TRANSFER" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Target Wallet</label>
              <select
                required
                value={form.targetWalletId}
                onChange={(e) => setForm({ ...form, targetWalletId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select recipient wallet...</option>
                {items
                  .filter((w) => w._id !== form.walletId)
                  .map((w) => (
                    <option key={w._id} value={w._id}>
                      {w.ownerName} ({w.businessId})
                    </option>
                  ))}
              </select>
            </div>
          )}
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
              {submitting ? "Processing..." : "Submit Operation"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

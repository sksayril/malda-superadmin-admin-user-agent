"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, Lock, Plus, Printer, Trash2 } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { calculateFDMaturity, formatDate, formatINR } from "@/lib/utils";

interface FdSchemeRow {
  _id: string;
  businessId: string;
  name: string;
  minDepositMinor: number;
  maxDepositMinor: number;
  interestRatePercent: number;
  tenureMonths: number;
  prematurePenaltyPercent: number;
  status: "ACTIVE" | "INACTIVE";
}

interface FdRow {
  _id: string;
  businessId: string;
  planName: string;
  depositAmountMinor: number;
  interestRatePercent: number;
  tenureMonths: number;
  maturityAmountMinor: number;
  maturityDate: string;
  status: string;
  customerId?: { name: string; businessId: string };
  branchId?: { name: string; code: string };
}

export function FdModule({ panelType = "BRANCH_ADMIN" }: { panelType?: "SUPER_ADMIN" | "BRANCH_ADMIN" }) {
  const { toast } = useToast();
  const [items, setItems] = useState<FdRow[]>([]);
  const [schemes, setSchemes] = useState<FdSchemeRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ _id: string; name: string; businessId: string }>>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [totalDepositMinor, setTotalDepositMinor] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [planSubmitting, setPlanSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [planModalOpen, setPlanModalOpen] = useState(false);

  const [form, setForm] = useState({
    customerId: "",
    schemeId: "",
    planName: "Regular FD",
    depositAmount: 100000,
    interestRatePercent: 7.5,
    tenureMonths: 12,
  });

  const [planForm, setPlanForm] = useState({
    name: "",
    minDeposit: 5000,
    maxDeposit: 5000000,
    interestRatePercent: 8.0,
    tenureMonths: 12,
    prematurePenaltyPercent: 1.0,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit), search, status: statusTab });
      const [fdRes, schemeRes] = await Promise.all([
        fetch(`/api/fd?${qs.toString()}`),
        fetch(panelType === "SUPER_ADMIN" ? "/api/fd-schemes?all=1" : "/api/fd-schemes"),
      ]);
      const json = await fdRes.json();
      const sJson = await schemeRes.json();
      if (json.success) {
        setItems(json.data.items);
        setStatusCounts(json.data.statusCounts || {});
        setTotalDepositMinor(json.data.totalDepositMinor || 0);
        setTotal(json.pagination?.total || 0);
      }
      if (sJson.success) {
        setSchemes(sJson.data.schemes || []);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusTab, panelType]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    fetch("/api/customers?limit=100")
      .then((r) => r.json())
      .then((j) => j.success && setCustomers(j.data.items));
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/fd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "FD application created", type: "success" });
      setModalOpen(false);
      loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    setPlanSubmitting(true);
    try {
      const res = await fetch("/api/fd-schemes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(planForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: json.message, type: "success" });
      setPlanModalOpen(false);
      setPlanForm({
        name: "",
        minDeposit: 5000,
        maxDeposit: 5000000,
        interestRatePercent: 8.0,
        tenureMonths: 12,
        prematurePenaltyPercent: 1.0,
      });
      loadData();
    } finally {
      setPlanSubmitting(false);
    }
  }

  async function togglePlanStatus(scheme: FdSchemeRow) {
    setBusyId(scheme._id);
    try {
      const nextStatus = scheme.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
      const res = await fetch(`/api/fd-schemes/${scheme._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: `Plan ${nextStatus.toLowerCase()}`, type: "success" });
        loadData();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function deletePlan(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/fd-schemes/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (json.success) {
        toast({ title: "FD Plan deleted", type: "success" });
        loadData();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function fdAction(id: string, action: "APPROVE" | "CLOSE") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/fd/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: json.message, type: "success" });
        loadData();
      } else {
        toast({ title: "Action failed", description: json.message, type: "error" });
      }
    } finally {
      setBusyId(null);
    }
  }

  const previewMaturity = calculateFDMaturity(form.depositAmount, form.interestRatePercent, form.tenureMonths);

  const columns: ColumnDef<FdRow>[] = [
    { header: "FD No", cell: ({ row }) => <span className="font-semibold text-[#2563EB]">{row.original.businessId}</span> },
    {
      header: "Member",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.customerId?.name || "—"}</p>
          <p className="text-[11px] text-slate-400">{row.original.customerId?.businessId}</p>
        </div>
      ),
    },
    { header: "FD Plan", accessorKey: "planName" },
    { header: "Deposit", cell: ({ row }) => formatINR(row.original.depositAmountMinor, true) },
    {
      header: "Rate / Tenure",
      cell: ({ row }) => `${row.original.interestRatePercent}% • ${row.original.tenureMonths}M`,
    },
    {
      header: "Maturity Value",
      cell: ({ row }) => (
        <div>
          <p className="font-bold text-emerald-700">{formatINR(row.original.maturityAmountMinor, true)}</p>
          <p className="text-[11px] text-slate-400">Matures: {formatDate(row.original.maturityDate)}</p>
        </div>
      ),
    },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) => {
        const isBusy = busyId === row.original._id;
        return (
          <div className="flex gap-1.5">
            <a
              href={`/policy?type=FD&id=${row.original._id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
              title="Print FD / MIS Policy"
            >
              <Printer className="h-3 w-3" />
              Policy
            </a>
            {row.original.status === "PENDING" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => fdAction(row.original._id, "APPROVE")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
              >
                {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                Approve
              </button>
            )}
            {row.original.status === "ACTIVE" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => fdAction(row.original._id, "CLOSE")}
                className="inline-flex items-center gap-1 rounded-lg bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-700 disabled:opacity-60"
              >
                {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                Close FD
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const totalAll = Object.values(statusCounts).reduce((a, b) => a + b, 0);
  const activeSchemes = schemes.filter((s) => s.status === "ACTIVE");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Fixed Deposit (FD) Management</h1>
          <p className="text-xs text-slate-500">Manage FD plans, applications, deposits and maturity payouts.</p>
        </div>
        <div className="flex items-center gap-2">
          {panelType === "SUPER_ADMIN" && (
            <button
              type="button"
              onClick={() => setPlanModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#2563EB] bg-blue-50 text-[#2563EB] px-4 py-2.5 text-xs font-semibold hover:bg-blue-100"
            >
              <Plus className="h-4 w-4" />
              Create FD Plan
            </button>
          )}
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] text-white px-4 py-2.5 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            New FD
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total FD Accounts" value={totalAll} icon={Lock} tone="blue" />
        <KpiCard title="Active FD" value={statusCounts.ACTIVE || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Pending Approval" value={statusCounts.PENDING || 0} icon={Clock} tone="amber" />
        <KpiCard title="Total FD Amount" value={formatINR(totalDepositMinor, true)} icon={Lock} tone="violet" />
      </div>

      {schemes.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-slate-900">Available FD Plans ({schemes.length})</h2>
            <span className="text-[11px] text-slate-500">Visible to Agents & Customers</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {schemes.map((s) => (
              <div key={s._id} className="rounded-xl border border-slate-200 p-3 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-slate-900 text-sm">{s.name}</p>
                    <StatusBadge status={s.status} />
                  </div>
                  <p className="text-xs font-semibold text-[#2563EB] mt-1">
                    {s.interestRatePercent}% p.a. • {s.tenureMonths} Months
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Deposit: {formatINR(s.minDepositMinor, true)} – {formatINR(s.maxDepositMinor, true)}
                  </p>
                </div>
                {panelType === "SUPER_ADMIN" && (
                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={busyId === s._id}
                      onClick={() => togglePlanStatus(s)}
                      className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 disabled:opacity-60"
                    >
                      {s.status === "ACTIVE" ? "Deactivate" : "Activate"}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === s._id}
                      onClick={() => deletePlan(s._id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 disabled:opacity-60"
                    >
                      {busyId === s._id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />}
                      Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <DataTable
        data={items}
        columns={columns}
        loading={loading}
        searchValue={search}
        onSearchChange={(v) => {
          setPage(1);
          setSearch(v);
        }}
        tabs={[
          { key: "ALL", label: "All FD", count: totalAll },
          { key: "ACTIVE", label: "Active", count: statusCounts.ACTIVE || 0 },
          { key: "PENDING", label: "Pending", count: statusCounts.PENDING || 0 },
          { key: "CLOSED", label: "Closed", count: statusCounts.CLOSED || 0 },
        ]}
        activeTab={statusTab}
        onTabChange={(k) => {
          setPage(1);
          setStatusTab(k);
        }}
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Fixed Deposit">
        <form onSubmit={handleCreate} className="space-y-3.5">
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">FD Plan</label>
              <select
                value={form.schemeId || form.planName}
                onChange={(e) => {
                  const matched = activeSchemes.find((s) => s._id === e.target.value);
                  if (matched) {
                    setForm({
                      ...form,
                      schemeId: matched._id,
                      planName: matched.name,
                      interestRatePercent: matched.interestRatePercent,
                      tenureMonths: matched.tenureMonths,
                      depositAmount: Math.max(form.depositAmount, matched.minDepositMinor / 100),
                    });
                  } else {
                    setForm({ ...form, schemeId: "", planName: e.target.value });
                  }
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                {activeSchemes.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.interestRatePercent}% • {s.tenureMonths}M)
                  </option>
                ))}
                <option value="Regular FD">Regular FD (Custom)</option>
                <option value="Senior Citizen">Senior Citizen (Custom)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Deposit Amount (₹)</label>
              <input
                type="number"
                required
                min={100}
                value={form.depositAmount}
                onChange={(e) => setForm({ ...form, depositAmount: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (%)</label>
              <input
                type="number"
                step="0.25"
                value={form.interestRatePercent}
                onChange={(e) => setForm({ ...form, interestRatePercent: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tenure (Months)</label>
              <input
                type="number"
                min={1}
                value={form.tenureMonths}
                onChange={(e) => setForm({ ...form, tenureMonths: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 flex items-center justify-between text-xs">
            <span className="font-medium text-emerald-800">Estimated Maturity Payout</span>
            <span className="text-base font-bold text-emerald-700">{formatINR(previewMaturity)}</span>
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
              {submitting ? "Submitting..." : "Submit FD"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={planModalOpen} onClose={() => setPlanModalOpen(false)} title="Create FD Plan (Super Admin)">
        <form onSubmit={handleCreatePlan} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Name</label>
            <input
              required
              placeholder="e.g. Golden 12M FD"
              value={planForm.name}
              onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Min Deposit (₹)</label>
              <input
                type="number"
                required
                min={100}
                value={planForm.minDeposit}
                onChange={(e) => setPlanForm({ ...planForm, minDeposit: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Max Deposit (₹)</label>
              <input
                type="number"
                required
                min={100}
                value={planForm.maxDeposit}
                onChange={(e) => setPlanForm({ ...planForm, maxDeposit: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
              <input
                type="number"
                required
                step="0.25"
                value={planForm.interestRatePercent}
                onChange={(e) => setPlanForm({ ...planForm, interestRatePercent: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tenure (Months)</label>
              <input
                type="number"
                required
                min={1}
                value={planForm.tenureMonths}
                onChange={(e) => setPlanForm({ ...planForm, tenureMonths: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPlanModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={planSubmitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {planSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {planSubmitting ? "Creating..." : "Create FD Plan"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

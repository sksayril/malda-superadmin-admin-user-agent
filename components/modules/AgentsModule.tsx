"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Ban, CheckCircle2, IdCard, Loader2, Plus, UserCheck, Wallet } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate, formatINR } from "@/lib/utils";

interface AgentRow {
  _id: string;
  businessId: string;
  name: string;
  email: string;
  phone: string;
  levelName: "Bronze" | "Silver" | "Gold" | "Platinum";
  commissionRatePercent: number;
  monthlyMemberTarget: number;
  monthlyCollectionTargetMinor: number;
  walletBalanceMinor: number;
  joinedAt: string;
  status: string;
  branchId?: { _id: string; name: string; code: string };
}

const LEVEL_STYLES: Record<string, string> = {
  Platinum: "bg-violet-50 text-violet-700 border-violet-200",
  Gold: "bg-amber-50 text-amber-700 border-amber-200",
  Silver: "bg-slate-100 text-slate-700 border-slate-200",
  Bronze: "bg-orange-50 text-orange-700 border-orange-200",
};

export function AgentsModule({ panelType }: { panelType: "SUPER_ADMIN" | "BRANCH_ADMIN" }) {
  const { toast } = useToast();
  const [items, setItems] = useState<AgentRow[]>([]);
  const [branches, setBranches] = useState<Array<{ _id: string; name: string; code: string }>>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [totalWalletMinor, setTotalWalletMinor] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [levelFilter, setLevelFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    branchId: "",
    levelName: "Bronze" as "Bronze" | "Silver" | "Gold" | "Platinum",
    commissionRatePercent: 1.0,
    monthlyMemberTarget: 20,
    monthlyCollectionTarget: 100000,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search,
        status: statusTab,
        levelName: levelFilter,
      });
      const res = await fetch(`/api/agents?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setStatusCounts(json.data.statusCounts || {});
        setTotalWalletMinor(json.data.totalAgentWalletMinor || 0);
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusTab, levelFilter]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    if (panelType === "SUPER_ADMIN") {
      fetch("/api/branches?limit=100")
        .then((r) => r.json())
        .then((j) => j.success && setBranches(j.data.items));
    }
  }, [loadData, panelType]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Agent created", type: "success" });
      setModalOpen(false);
      loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/agents/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: `Agent ${status.toLowerCase()}`, type: "success" });
        loadData();
      } else {
        toast({ title: "Action failed", description: json.message, type: "error" });
      }
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<AgentRow>[] = [
    {
      header: "Agent Details",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-[11px] text-slate-400">{row.original.businessId}</p>
        </div>
      ),
    },
    {
      header: "Branch",
      cell: ({ row }) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{row.original.branchId?.name || "—"}</p>
          <p className="text-[11px] text-[#2563EB] font-semibold">{row.original.branchId?.code}</p>
        </div>
      ),
    },
    {
      header: "Level",
      cell: ({ row }) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
            LEVEL_STYLES[row.original.levelName] || ""
          }`}
        >
          <Award className="h-3 w-3" />
          {row.original.levelName}
        </span>
      ),
    },
    {
      header: "Targets (Monthly)",
      cell: ({ row }) => (
        <div className="text-xs">
          <p>Join: {row.original.monthlyMemberTarget}</p>
          <p className="text-slate-500">Collection: {formatINR(row.original.monthlyCollectionTargetMinor, true)}</p>
        </div>
      ),
    },
    {
      header: "Commission",
      cell: ({ row }) => <span className="text-xs font-semibold">{row.original.commissionRatePercent}%</span>,
    },
    {
      header: "Wallet Balance",
      cell: ({ row }) => (
        <span className="text-xs font-bold text-slate-900">
          {formatINR(row.original.walletBalanceMinor || 0, true)}
        </span>
      ),
    },
    {
      header: "Joined On",
      cell: ({ row }) => <span className="text-xs text-slate-500">{formatDate(row.original.joinedAt)}</span>,
    },
    {
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      header: "Actions",
      cell: ({ row }) => {
        const isBusy = busyId === row.original._id;
        return (
          <div className="flex items-center gap-1.5">
            <a
              href={`/agent-id-card?agentId=${row.original._id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
              title="Print Agent Identity Card"
            >
              <IdCard className="h-3.5 w-3.5" />
              ID Card
            </a>
            {row.original.status !== "ACTIVE" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => updateStatus(row.original._id, "ACTIVE")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
              >
                {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                Activate
              </button>
            )}
            {row.original.status !== "BLOCKED" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => updateStatus(row.original._id, "BLOCKED")}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 disabled:opacity-60"
              >
                {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                Block
              </button>
            )}
          </div>
        );
      },
    },
  ];

  const totalAll = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agent Management</h1>
          <p className="text-xs text-slate-500">Manage agents, assign branches, set levels, targets and commissions.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Create Agent
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Agents" value={totalAll} icon={UserCheck} tone="blue" />
        <KpiCard title="Active Agents" value={statusCounts.ACTIVE || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Blocked Agents" value={statusCounts.BLOCKED || 0} icon={Ban} tone="rose" />
        <KpiCard title="Total Agent Wallet" value={formatINR(totalWalletMinor, true)} icon={Wallet} tone="violet" />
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
        searchPlaceholder="Search by name, agent ID or mobile..."
        tabs={[
          { key: "ALL", label: "All Agents", count: totalAll },
          { key: "ACTIVE", label: "Active", count: statusCounts.ACTIVE || 0 },
          { key: "INACTIVE", label: "Inactive", count: statusCounts.INACTIVE || 0 },
          { key: "BLOCKED", label: "Blocked", count: statusCounts.BLOCKED || 0 },
        ]}
        activeTab={statusTab}
        onTabChange={(k) => {
          setPage(1);
          setStatusTab(k);
        }}
        selectFilters={[
          {
            key: "level",
            label: "All Levels",
            value: levelFilter,
            onChange: (val) => {
              setPage(1);
              setLevelFilter(val);
            },
            options: [
              { label: "Platinum", value: "Platinum" },
              { label: "Gold", value: "Gold" },
              { label: "Silver", value: "Silver" },
              { label: "Bronze", value: "Bronze" },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearch("");
          setStatusTab("ALL");
          setLevelFilter("");
          setPage(1);
        }}
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={(l) => {
          setLimit(l);
          setPage(1);
        }}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Agent">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          {panelType === "SUPER_ADMIN" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Branch</label>
              <select
                required
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Select branch...</option>
                {branches.map((b) => (
                  <option key={b._id} value={b._id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Agent Level</label>
              <select
                value={form.levelName}
                onChange={(e) =>
                  setForm({
                    ...form,
                    levelName: e.target.value as "Bronze" | "Silver" | "Gold" | "Platinum",
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Bronze">Bronze</option>
                <option value="Silver">Silver</option>
                <option value="Gold">Gold</option>
                <option value="Platinum">Platinum</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Commission (%)</label>
              <input
                type="number"
                step="0.25"
                value={form.commissionRatePercent}
                onChange={(e) => setForm({ ...form, commissionRatePercent: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? "Creating..." : "Create Agent"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

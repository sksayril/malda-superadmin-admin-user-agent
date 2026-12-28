"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Ban, CheckCircle2, Loader2, PauseCircle, Plus, UserCog } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTime } from "@/lib/utils";

interface AdminRow {
  _id: string;
  businessId: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  status: string;
  lastLoginAt?: string;
  createdAt: string;
  branchId?: { _id: string; name: string; code: string };
}

function AdminsModuleInner({ panelType }: { panelType: "SUPER_ADMIN" | "BRANCH_ADMIN" }) {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [items, setItems] = useState<AdminRow[]>([]);
  const [branches, setBranches] = useState<Array<{ _id: string; name: string; code: string }>>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    branchId: "",
    designation: "Branch Admin",
    canManageSubAdmins: false,
  });

  const loadAdmins = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search,
        status: statusTab,
      });
      const res = await fetch(`/api/admins?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setStatusCounts(json.data.statusCounts || {});
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusTab]);

  useEffect(() => {
    const action = searchParams.get("action");
    const tab = searchParams.get("tab");
    if (action === "create") {
      Promise.resolve().then(() => setModalOpen(true));
    } else if (tab === "approvals") {
      Promise.resolve().then(() => setStatusTab("INACTIVE"));
    }
  }, [searchParams]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAdmins());
    if (panelType === "SUPER_ADMIN") {
      fetch("/api/branches?limit=100")
        .then((r) => r.json())
        .then((j) => {
          if (j.success) setBranches(j.data.items);
        });
    }
  }, [loadAdmins, panelType]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          branchId: panelType === "SUPER_ADMIN" ? form.branchId : "SESSION_BRANCH",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Admin created", description: `Credentials issued for ${form.email}`, type: "success" });
      setModalOpen(false);
      setForm({
        name: "",
        email: "",
        phone: "",
        password: "",
        branchId: "",
        designation: "Branch Admin",
        canManageSubAdmins: false,
      });
      await loadAdmins();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateStatus(id: string, status: "ACTIVE" | "INACTIVE" | "BLOCKED") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admins/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: `Admin ${status.toLowerCase()}`, type: "success" });
        await loadAdmins();
      }
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<AdminRow>[] = [
    {
      header: "Admin Details",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-[11px] text-slate-400">
            {row.original.businessId} • {row.original.designation}
          </p>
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
      header: "Contact",
      cell: ({ row }) => (
        <div className="text-xs">
          <p className="text-slate-700">{row.original.phone}</p>
          <p className="text-slate-400">{row.original.email}</p>
        </div>
      ),
    },
    {
      header: "Last Login",
      cell: ({ row }) => <span className="text-xs text-slate-500">{formatDateTime(row.original.lastLoginAt)}</span>,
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
          <h1 className="text-2xl font-bold text-slate-900">Admin Management</h1>
          <p className="text-xs text-slate-500">Manage branch administrators, access and credentials.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Create Admin
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Admins" value={totalAll} icon={UserCog} tone="blue" />
        <KpiCard title="Active Admins" value={statusCounts.ACTIVE || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Inactive Admins" value={statusCounts.INACTIVE || 0} icon={PauseCircle} tone="amber" />
        <KpiCard title="Blocked Admins" value={statusCounts.BLOCKED || 0} icon={Ban} tone="rose" />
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
        searchPlaceholder="Search by name, email or mobile..."
        tabs={[
          { key: "ALL", label: "All Admins", count: totalAll },
          { key: "ACTIVE", label: "Active", count: statusCounts.ACTIVE || 0 },
          { key: "INACTIVE", label: "Inactive", count: statusCounts.INACTIVE || 0 },
          { key: "BLOCKED", label: "Blocked", count: statusCounts.BLOCKED || 0 },
        ]}
        activeTab={statusTab}
        onTabChange={(k) => {
          setPage(1);
          setStatusTab(k);
        }}
        onResetFilters={() => {
          setSearch("");
          setStatusTab("ALL");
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Branch Admin">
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
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Initial Password</label>
            <input
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          {panelType === "SUPER_ADMIN" && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                checked={form.canManageSubAdmins}
                onChange={(e) => setForm({ ...form, canManageSubAdmins: e.target.checked })}
              />
              Allow managing subordinate branch admins
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? "Creating..." : "Create Admin"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function AdminsModule({ panelType }: { panelType: "SUPER_ADMIN" | "BRANCH_ADMIN" }) {
  return (
    <Suspense fallback={<div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />}>
      <AdminsModuleInner panelType={panelType} />
    </Suspense>
  );
}

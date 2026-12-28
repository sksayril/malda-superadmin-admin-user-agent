"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Building2, CheckCircle2, Loader2, PauseCircle, Plus, Ban, Pencil } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";

interface BranchRow {
  _id: string;
  businessId: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  status: "ACTIVE" | "INACTIVE" | "BLOCKED";
  managerAdminId?: { name: string; email: string };
}

function BranchesModuleInner() {
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const [items, setItems] = useState<BranchRow[]>([]);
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
  const [editing, setEditing] = useState<BranchRow | null>(null);
  const [form, setForm] = useState({
    name: "",
    code: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
    phone: "",
    email: "",
  });

  const loadBranches = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search,
        status: statusTab,
      });
      const res = await fetch(`/api/branches?${qs.toString()}`);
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
      Promise.resolve().then(() => {
        setEditing(null);
        setModalOpen(true);
      });
    } else if (tab === "approvals") {
      Promise.resolve().then(() => setStatusTab("INACTIVE"));
    }
  }, [searchParams]);

  useEffect(() => {
    void Promise.resolve().then(() => loadBranches());
  }, [loadBranches]);

  function openCreate() {
    setEditing(null);
    setForm({ name: "", code: "", address: "", city: "", state: "", pincode: "", phone: "", email: "" });
    setModalOpen(true);
  }

  function openEdit(b: BranchRow) {
    setEditing(b);
    setForm({
      name: b.name,
      code: b.code,
      address: b.address,
      city: b.city,
      state: b.state,
      pincode: b.pincode,
      phone: b.phone,
      email: b.email,
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const url = editing ? `/api/branches/${editing._id}` : "/api/branches";
      const method = editing ? "PATCH" : "POST";
      const payload = {
        ...form,
        code: form.code.trim() || undefined,
      };
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        const firstIssue = Array.isArray(json.details) && json.details[0]?.message ? json.details[0].message : null;
        toast({ title: "Error", description: firstIssue || json.message, type: "error" });
        return;
      }
      toast({ title: editing ? "Branch updated" : "Branch created", type: "success" });
      setModalOpen(false);
      await loadBranches();
    } finally {
      setSubmitting(false);
    }
  }

  async function updateBranchStatus(id: string, status: "ACTIVE" | "INACTIVE" | "BLOCKED") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/branches/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: `Branch ${status.toLowerCase()}`, type: "success" });
        await loadBranches();
      }
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<BranchRow>[] = [
    {
      header: "Branch Code",
      accessorKey: "code",
      cell: ({ row }) => (
        <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-[#2563EB]">
          {row.original.code}
        </span>
      ),
    },
    {
      header: "Branch Name",
      accessorKey: "name",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-[11px] text-slate-400">{row.original.businessId}</p>
        </div>
      ),
    },
    {
      header: "Location",
      cell: ({ row }) => (
        <span className="text-xs text-slate-600">
          {row.original.city}, {row.original.state}
        </span>
      ),
    },
    {
      header: "Branch Admin",
      cell: ({ row }) => (
        <span className="text-xs font-medium text-slate-700">
          {row.original.managerAdminId?.name || "Unassigned"}
        </span>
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
      header: "Status",
      cell: ({ row }) => <StatusBadge status={row.original.status} />,
    },
    {
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openEdit(row.original)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
            title="Edit Branch"
          >
            <Pencil className="h-4 w-4" />
          </button>
          {row.original.status !== "ACTIVE" && (
            <button
              type="button"
              disabled={busyId === row.original._id}
              onClick={() => updateBranchStatus(row.original._id, "ACTIVE")}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
            >
              {busyId === row.original._id && <Loader2 className="h-3 w-3 animate-spin" />}
              Activate
            </button>
          )}
          {row.original.status !== "BLOCKED" && (
            <button
              type="button"
              disabled={busyId === row.original._id}
              onClick={() => updateBranchStatus(row.original._id, "BLOCKED")}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            >
              {busyId === row.original._id && <Loader2 className="h-3 w-3 animate-spin" />}
              Block
            </button>
          )}
        </div>
      ),
    },
  ];

  const totalAll = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Branch Management</h1>
          <p className="text-xs text-slate-500">Create, manage and monitor all branches of your organization.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Create Branch
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Branches" value={totalAll} icon={Building2} tone="blue" />
        <KpiCard title="Active Branches" value={statusCounts.ACTIVE || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Inactive Branches" value={statusCounts.INACTIVE || 0} icon={PauseCircle} tone="amber" />
        <KpiCard title="Blocked Branches" value={statusCounts.BLOCKED || 0} icon={Ban} tone="rose" />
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
        searchPlaceholder="Search by branch name, code or city..."
        tabs={[
          { key: "ALL", label: "All Branches", count: totalAll },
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

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Edit Branch" : "Create New Branch"}
        subtitle="Branch code and unique business ID are managed automatically"
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Branch Code (Optional)</label>
            <input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="Auto-generated e.g. BR-009"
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
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <input
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
            <input
              required
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label>
            <input
              required
              value={form.pincode}
              onChange={(e) => setForm({ ...form, pincode: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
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
              {submitting ? "Saving..." : editing ? "Save Changes" : "Create Branch"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function BranchesModule() {
  return (
    <Suspense fallback={<div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />}>
      <BranchesModuleInner />
    </Suspense>
  );
}

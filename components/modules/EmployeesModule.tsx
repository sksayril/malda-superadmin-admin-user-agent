"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Ban, CheckCircle2, KeyRound, Loader2, PauseCircle, Plus, ShieldCheck, Trash2, Users } from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable, type ColumnDef } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate } from "@/lib/utils";
import { getModulesForScope } from "@/lib/employee-modules";

interface EmployeeRow {
  _id: string;
  businessId: string;
  employeeScope: "SUPER_ADMIN" | "BRANCH_ADMIN";
  name: string;
  email: string;
  phone: string;
  roleName: string;
  department: string;
  permissions: string[];
  joinedAt: string;
  status: string;
  branchId?: { _id: string; name: string; code: string };
}

export function EmployeesModule({ panelType }: { panelType: "SUPER_ADMIN" | "BRANCH_ADMIN" }) {
  const { toast } = useToast();
  const [items, setItems] = useState<EmployeeRow[]>([]);
  const [branches, setBranches] = useState<Array<{ _id: string; name: string; code: string }>>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<EmployeeRow | null>(null);

  const availableModules = getModulesForScope(panelType);

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    employeeScope: panelType,
    branchId: "",
    roleName: "Accountant",
    department: "Operations",
    permissions: ["MOD_CUSTOMERS", "MOD_LOANS", "MOD_TRANSACTIONS"] as string[],
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search,
        status: statusTab,
      });
      const res = await fetch(`/api/employees?${qs.toString()}`);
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
    void Promise.resolve().then(() => loadData());
    if (panelType === "SUPER_ADMIN") {
      fetch("/api/branches?limit=100")
        .then((r) => r.json())
        .then((j) => j.success && setBranches(j.data.items));
    }
  }, [loadData, panelType]);

  function openCreate() {
    setEditingEmp(null);
    setForm({
      name: "",
      email: "",
      phone: "",
      password: "",
      employeeScope: panelType,
      branchId: "",
      roleName: "Accountant",
      department: "Operations",
      permissions: ["MOD_CUSTOMERS", "MOD_LOANS", "MOD_TRANSACTIONS"],
    });
    setModalOpen(true);
  }

  function openEditAccess(emp: EmployeeRow) {
    setEditingEmp(emp);
    setForm({
      name: emp.name,
      email: emp.email,
      phone: emp.phone,
      password: "",
      employeeScope: emp.employeeScope || panelType,
      branchId: emp.branchId?._id || "",
      roleName: emp.roleName,
      department: emp.department || "Operations",
      permissions: emp.permissions || [],
    });
    setModalOpen(true);
  }

  function togglePerm(key: string) {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(key)
        ? prev.permissions.filter((p) => p !== key)
        : [...prev.permissions, key],
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingEmp) {
        const res = await fetch(`/api/employees/${editingEmp._id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            phone: form.phone,
            roleName: form.roleName,
            department: form.department,
            permissions: form.permissions,
            ...(form.password.length >= 8 ? { resetPassword: form.password } : {}),
          }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          toast({ title: "Error", description: json.message, type: "error" });
          return;
        }
        toast({ title: "Employee access & credentials updated", type: "success" });
      } else {
        const res = await fetch("/api/employees", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          toast({ title: "Error", description: json.message, type: "error" });
          return;
        }
        toast({
          title: "Employee created",
          description: `Login ID: ${json.data.businessId} (${form.email})`,
          type: "success",
        });
      }
      setModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteEmployee(emp: EmployeeRow) {
    setDeletingId(emp._id);
    try {
      const res = await fetch(`/api/employees/${emp._id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Delete failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Employee deleted", description: json.message, type: "success" });
      await loadData();
    } finally {
      setDeletingId(null);
    }
  }

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/employees/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (json.success) {
      toast({ title: `Employee ${status.toLowerCase()}`, type: "success" });
      loadData();
    }
  }

  const columns: ColumnDef<EmployeeRow>[] = [
    {
      header: "Employee Details",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-[11px] text-[#2563EB] font-semibold">{row.original.businessId}</p>
        </div>
      ),
    },
    {
      header: "Scope / Branch",
      cell: ({ row }) => (
        <div>
          <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
            {row.original.employeeScope === "SUPER_ADMIN" ? "Super Admin Staff" : "Branch Staff"}
          </span>
          {row.original.branchId && (
            <p className="text-[11px] text-slate-500 mt-0.5">
              {row.original.branchId.name} ({row.original.branchId.code})
            </p>
          )}
        </div>
      ),
    },
    {
      header: "Role & Access",
      cell: ({ row }) => (
        <div>
          <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#2563EB]">
            {row.original.roleName}
          </span>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {row.original.permissions?.length || 0} modules granted
          </p>
        </div>
      ),
    },
    {
      header: "Contact",
      cell: ({ row }) => (
        <div className="text-xs">
          <p>{row.original.phone}</p>
          <p className="text-slate-400">{row.original.email}</p>
        </div>
      ),
    },
    {
      header: "Joined On",
      cell: ({ row }) => <span className="text-xs text-slate-600">{formatDate(row.original.joinedAt)}</span>,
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
            onClick={() => openEditAccess(row.original)}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
          >
            <ShieldCheck className="h-3 w-3" />
            Access & PIN
          </button>
          {row.original.status !== "ACTIVE" && (
            <button
              type="button"
              onClick={() => updateStatus(row.original._id, "ACTIVE")}
              className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700"
            >
              Activate
            </button>
          )}
          {row.original.status !== "BLOCKED" && (
            <button
              type="button"
              onClick={() => updateStatus(row.original._id, "BLOCKED")}
              className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
            >
              Block
            </button>
          )}
          <button
            type="button"
            disabled={deletingId === row.original._id}
            onClick={() => handleDeleteEmployee(row.original)}
            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
            title="Delete Employee"
          >
            {deletingId === row.original._id ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      ),
    },
  ];

  const totalAll = Object.values(statusCounts).reduce((a, b) => a + b, 0);
  const modalModules = getModulesForScope(
    panelType === "SUPER_ADMIN" && form.employeeScope === "SUPER_ADMIN" ? "SUPER_ADMIN" : "BRANCH_ADMIN"
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {panelType === "SUPER_ADMIN" ? "Super Admin Employee Management" : "Branch Employee Management"}
          </h1>
          <p className="text-xs text-slate-500">
            Create employee login ID & password, assign roles and control exact dashboard module access.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Create Employee
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Employees" value={totalAll} icon={Users} tone="blue" />
        <KpiCard title="Active Employees" value={statusCounts.ACTIVE || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Inactive Employees" value={statusCounts.INACTIVE || 0} icon={PauseCircle} tone="amber" />
        <KpiCard title="Blocked Employees" value={statusCounts.BLOCKED || 0} icon={Ban} tone="rose" />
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
        searchPlaceholder="Search by name, employee ID, mobile or email..."
        tabs={[
          { key: "ALL", label: "All Employees", count: totalAll },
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
        title={editingEmp ? `Edit Access: ${editingEmp.name}` : "Create Employee & Login Credentials"}
        subtitle={editingEmp ? editingEmp.businessId : "Employee can sign in via the Employee Login portal"}
        maxWidth="2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email (Login ID)</label>
              <input
                type="email"
                required
                disabled={Boolean(editingEmp)}
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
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
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                <span className="inline-flex items-center gap-1">
                  <KeyRound className="h-3 w-3 text-[#2563EB]" />
                  {editingEmp ? "Reset Password (Optional, min 8)" : "Login Password (min 8 chars)"}
                </span>
              </label>
              <input
                type="password"
                required={!editingEmp}
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {panelType === "SUPER_ADMIN" && !editingEmp && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Employee Scope</label>
                <select
                  value={form.employeeScope}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      employeeScope: e.target.value as "SUPER_ADMIN" | "BRANCH_ADMIN",
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="SUPER_ADMIN">Super Admin Staff (Global)</option>
                  <option value="BRANCH_ADMIN">Branch Staff (Assigned Branch)</option>
                </select>
              </div>
              {form.employeeScope === "BRANCH_ADMIN" && (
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
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <select
                value={form.roleName}
                onChange={(e) => setForm({ ...form, roleName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option>Accountant</option>
                <option>Loan Officer</option>
                <option>Collection Executive</option>
                <option>KYC Officer</option>
                <option>Customer Service</option>
                <option>Operations Executive</option>
                <option>Compliance Manager</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <input
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Dashboard Module Access Permissions */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-bold text-slate-800">
                Dashboard Feature Access ({form.permissions.length} selected)
              </label>
              <div className="flex gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setForm({ ...form, permissions: modalModules.map((m) => m.key) })}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, permissions: [] })}
                  className="font-semibold text-slate-500 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
              {(modalModules.length ? modalModules : availableModules).map((mod) => (
                <label
                  key={mod.key}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs cursor-pointer hover:border-[#2563EB]"
                >
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(mod.key)}
                    onChange={() => togglePerm(mod.key)}
                  />
                  <span className="truncate">{mod.label}</span>
                </label>
              ))}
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
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? "Saving..." : editingEmp ? "Save Changes" : "Create Employee"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

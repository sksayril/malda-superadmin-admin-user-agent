"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";

interface RoleItem {
  _id: string;
  businessId: string;
  name: string;
  description: string;
  scope: string;
  permissions: string[];
}

export function EmployeeRolesModule() {
  const { toast } = useToast();
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [availablePermissions, setAvailablePermissions] = useState<string[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: "",
    description: "",
    scope: "OWN_BRANCH",
    permissions: [] as string[],
  });

  const loadData = useCallback(async () => {
    const res = await fetch("/api/roles");
    const json = await res.json();
    if (json.success) {
      setRoles(json.data.roles || []);
      setAvailablePermissions(json.data.availablePermissions || []);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  function togglePerm(code: string) {
    setForm((prev) => ({
      ...prev,
      permissions: prev.permissions.includes(code)
        ? prev.permissions.filter((p) => p !== code)
        : [...prev.permissions, code],
    }));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Failed to create role", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Role created", description: `"${form.name}" added successfully.`, type: "success" });
      setModalOpen(false);
      setForm({ name: "", description: "", scope: "OWN_BRANCH", permissions: [] });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteRole(role: RoleItem) {
    setDeletingId(role._id);
    try {
      const res = await fetch(`/api/roles/${role._id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Cannot delete role", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Role deleted", description: json.message, type: "success" });
      await loadData();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employee Roles & Permissions</h1>
          <p className="text-xs text-slate-500">Dynamic RBAC roles with server-enforced branch and record scopes.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Create Role
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {roles.map((r) => (
          <div key={r._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="h-5 w-5 text-[#2563EB] shrink-0" />
                <h3 className="font-bold text-slate-900 truncate">{r.name}</h3>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#2563EB]">
                  {r.scope.replace(/_/g, " ")}
                </span>
                <button
                  type="button"
                  disabled={deletingId === r._id}
                  onClick={() => handleDeleteRole(r)}
                  className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                  title="Delete Role"
                >
                  {deletingId === r._id ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-500">{r.description || "Custom branch role"}</p>
            <div className="flex flex-wrap gap-1.5">
              {r.permissions.map((p) => (
                <span key={p} className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-700">
                  {p}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Employee Role" maxWidth="xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Record Scope</label>
              <select
                value={form.scope}
                onChange={(e) => setForm({ ...form, scope: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="OWN_RECORDS">Own Records</option>
                <option value="ASSIGNED_RECORDS">Assigned Records</option>
                <option value="OWN_BRANCH">Own Branch</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <input
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">Permissions</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-1">
              {availablePermissions.map((code) => (
                <label
                  key={code}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(code)}
                    onChange={() => togglePerm(code)}
                  />
                  <span>{code.replace(/_/g, " ")}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? "Creating..." : "Create Role"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

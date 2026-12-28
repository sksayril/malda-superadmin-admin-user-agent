"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTime } from "@/lib/utils";

interface ComplaintRow {
  _id: string;
  businessId: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  customerId?: { name: string; businessId: string };
}

export function ComplaintsModule() {
  const { toast } = useToast();
  const [items, setItems] = useState<ComplaintRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    subject: "",
    category: "ACCOUNT",
    priority: "MEDIUM",
    description: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit), search });
      const res = await fetch(`/api/complaints?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Complaint registered", type: "success" });
        setModalOpen(false);
        loadData();
      } else {
        toast({ title: "Error", description: json.message, type: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function resolveComplaint(id: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/complaints/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "RESOLVED", resolution: "Resolved by administrator" }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "Complaint resolved", type: "success" });
        loadData();
      } else {
        toast({ title: "Error", description: json.message, type: "error" });
      }
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<ComplaintRow>[] = [
    { header: "Complaint ID", cell: ({ row }) => <span className="font-semibold text-[#2563EB]">{row.original.businessId}</span> },
    { header: "Subject", accessorKey: "subject" },
    { header: "Category", accessorKey: "category" },
    { header: "Priority", accessorKey: "priority" },
    { header: "Created", cell: ({ row }) => formatDateTime(row.original.createdAt) },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) => {
        const isBusy = busyId === row.original._id;
        return row.original.status !== "RESOLVED" ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => resolveComplaint(row.original._id)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
          >
            {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
            Resolve
          </button>
        ) : null;
      },
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Complaint Management</h1>
          <p className="text-xs text-slate-500">Track customer complaints, assign staff and record resolutions.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] text-white px-4 py-2.5 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          New Complaint
        </button>
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={loading}
        searchValue={search}
        onSearchChange={setSearch}
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Register Complaint">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
            <input
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="ACCOUNT">Account</option>
                <option value="LOAN">Loan</option>
                <option value="FD_RD">FD / RD</option>
                <option value="WALLET">Wallet</option>
                <option value="KYC">KYC</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              required
              rows={3}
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
              {submitting ? "Submitting..." : "Submit"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

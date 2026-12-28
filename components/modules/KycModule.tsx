"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Eye, Loader2, Plus, ShieldCheck, XCircle } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";

interface KycRow {
  _id: string;
  businessId: string;
  documentType: string;
  documentNumberMasked: string;
  s3Key: string;
  status: string;
  customerId?: { name: string; businessId: string };
  branchId?: { name: string; code: string };
}

export function KycModule() {
  const { toast } = useToast();
  const [items, setItems] = useState<KycRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ _id: string; name: string; businessId: string }>>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [statusTab, setStatusTab] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    customerId: "",
    documentType: "PAN",
    documentNumberMasked: "",
  });
  const [file, setFile] = useState<File | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit), status: statusTab });
      const res = await fetch(`/api/kyc?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setStatusCounts(json.data.statusCounts || {});
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusTab]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    fetch("/api/customers?limit=100")
      .then((r) => r.json())
      .then((j) => j.success && setCustomers(j.data.items));
  }, [loadData]);

  async function handleSubmitKyc(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      let s3Key = "bankingpro/global/sample-kyc.pdf";
      let mimeType = "application/pdf";
      let sizeBytes = 1024;

      if (file) {
        const formData = new FormData();
        formData.append("file", file);
        const uploadRes = await fetch("/api/uploads/public-kyc", {
          method: "POST",
          body: formData,
        });
        const uploadJson = await uploadRes.json();
        if (!uploadRes.ok || !uploadJson.success) {
          toast({ title: "Upload validation failed", description: uploadJson.message, type: "error" });
          return;
        }
        s3Key = uploadJson.data.key;
        mimeType = uploadJson.data.mimeType || file.type;
        sizeBytes = uploadJson.data.sizeBytes || file.size;
      }

      const res = await fetch("/api/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, s3Key, mimeType, sizeBytes }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: "KYC document uploaded", type: "success" });
        setModalOpen(false);
        loadData();
      } else {
        toast({ title: "Error", description: json.message, type: "error" });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function verifyDoc(id: string, status: "APPROVED" | "REJECTED") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/kyc/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (json.success) {
        toast({ title: `KYC ${status.toLowerCase()}`, type: "success" });
        loadData();
      } else {
        toast({ title: "Verification failed", description: json.message, type: "error" });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function previewDoc(s3Key: string) {
    const res = await fetch("/api/uploads/download", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key: s3Key }),
    });
    const json = await res.json();
    if (json.success && json.data.downloadUrl) {
      window.open(json.data.downloadUrl, "_blank", "noopener,noreferrer");
    } else {
      toast({ title: "Preview unavailable", description: json.message, type: "error" });
    }
  }

  const columns: ColumnDef<KycRow>[] = [
    { header: "KYC ID", cell: ({ row }) => <span className="font-semibold text-[#2563EB]">{row.original.businessId}</span> },
    {
      header: "Member",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.customerId?.name || "—"}</p>
          <p className="text-[11px] text-slate-400">{row.original.customerId?.businessId}</p>
        </div>
      ),
    },
    { header: "Document Type", accessorKey: "documentType" },
    { header: "Masked Number", accessorKey: "documentNumberMasked" },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) => {
        const isBusy = busyId === row.original._id;
        return (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => previewDoc(row.original.s3Key)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
              title="Secure S3 Preview"
            >
              <Eye className="h-4 w-4" />
            </button>
            {row.original.status === "PENDING" && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => verifyDoc(row.original._id, "APPROVED")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
                >
                  {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => verifyDoc(row.original._id, "REJECTED")}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 disabled:opacity-60"
                >
                  {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Reject
                </button>
              </>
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
          <h1 className="text-2xl font-bold text-slate-900">KYC & Compliance</h1>
          <p className="text-xs text-slate-500">Private S3-backed KYC document verification and compliance workflow.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] text-white px-4 py-2.5 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          Upload KYC Document
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total KYC Docs" value={totalAll} icon={ShieldCheck} tone="blue" />
        <KpiCard title="Pending Verification" value={statusCounts.PENDING || 0} icon={Clock} tone="amber" />
        <KpiCard title="Approved KYC" value={statusCounts.APPROVED || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Rejected KYC" value={statusCounts.REJECTED || 0} icon={XCircle} tone="rose" />
      </div>

      <DataTable
        data={items}
        columns={columns}
        loading={loading}
        tabs={[
          { key: "ALL", label: "All KYC", count: totalAll },
          { key: "PENDING", label: "Pending", count: statusCounts.PENDING || 0 },
          { key: "APPROVED", label: "Approved", count: statusCounts.APPROVED || 0 },
          { key: "REJECTED", label: "Rejected", count: statusCounts.REJECTED || 0 },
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Upload Member KYC Document">
        <form onSubmit={handleSubmitKyc} className="space-y-3.5">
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Document Type</label>
              <select
                value={form.documentType}
                onChange={(e) => setForm({ ...form, documentType: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="PAN">PAN Card</option>
                <option value="AADHAAR">Aadhaar</option>
                <option value="PASSPORT">Passport</option>
                <option value="ADDRESS_PROOF">Address Proof</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Masked Number</label>
              <input
                required
                placeholder="ABCDE****F"
                value={form.documentNumberMasked}
                onChange={(e) => setForm({ ...form, documentNumberMasked: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Document File (PDF/JPG/PNG, max 10MB)</label>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="w-full text-xs text-slate-600"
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
              {submitting ? "Submitting..." : "Submit KYC"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

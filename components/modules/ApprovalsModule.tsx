"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Loader2, XCircle } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTime, formatINR } from "@/lib/utils";

interface ApprovalRow {
  _id: string;
  businessId: string;
  approvalType: string;
  entityLabel: string;
  amountMinor?: number;
  requestedByName: string;
  status: string;
  createdAt: string;
  branchId?: { name: string; code: string };
}

export function ApprovalsModule() {
  const { toast } = useToast();
  const [items, setItems] = useState<ApprovalRow[]>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit), search, status: statusTab });
      const res = await fetch(`/api/approvals?${qs.toString()}`);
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
  }, [loadData]);

  async function takeAction(id: string, action: "APPROVE" | "REJECT" | "UNDER_REVIEW") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/approvals/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Action failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: json.message, type: "success" });
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  const columns: ColumnDef<ApprovalRow>[] = [
    { header: "Request ID", cell: ({ row }) => <span className="font-semibold text-[#2563EB]">{row.original.businessId}</span> },
    {
      header: "Type",
      cell: ({ row }) => (
        <span className="text-xs font-semibold text-slate-700">{row.original.approvalType.replace(/_/g, " ")}</span>
      ),
    },
    { header: "Details", accessorKey: "entityLabel" },
    {
      header: "Amount",
      cell: ({ row }) => (row.original.amountMinor ? formatINR(row.original.amountMinor, true) : "—"),
    },
    { header: "Requested By", accessorKey: "requestedByName" },
    { header: "Submitted", cell: ({ row }) => <span className="text-xs text-slate-500">{formatDateTime(row.original.createdAt)}</span> },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) =>
        row.original.status === "PENDING" || row.original.status === "UNDER_REVIEW" ? (
          <div className="flex gap-1.5">
            <button
              type="button"
              disabled={busyId === row.original._id}
              onClick={() => takeAction(row.original._id, "APPROVE")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
            >
              {busyId === row.original._id && <Loader2 className="h-3 w-3 animate-spin" />}
              Approve
            </button>
            <button
              type="button"
              disabled={busyId === row.original._id}
              onClick={() => takeAction(row.original._id, "REJECT")}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        ) : null,
    },
  ];

  const totalAll = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Approval Management</h1>
        <p className="text-xs text-slate-500">Centralized Maker-Checker approval inbox with full audit trail.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard title="Pending Requests" value={statusCounts.PENDING || 0} icon={Clock} tone="amber" />
        <KpiCard title="Approved" value={statusCounts.APPROVED || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Rejected" value={statusCounts.REJECTED || 0} icon={XCircle} tone="rose" />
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
        tabs={[
          { key: "ALL", label: "All Requests", count: totalAll },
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
    </div>
  );
}

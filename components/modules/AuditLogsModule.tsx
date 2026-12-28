"use client";

import React, { useCallback, useEffect, useState } from "react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime } from "@/lib/utils";

interface AuditRow {
  _id: string;
  businessId: string;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  details: string;
  ipAddress?: string;
  status: string;
  createdAt: string;
}

export function AuditLogsModule({ title = "Audit Logs" }: { title?: string }) {
  const [items, setItems] = useState<AuditRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: String(limit), search });
      const res = await fetch(`/api/audit-logs?${qs.toString()}`);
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

  const columns: ColumnDef<AuditRow>[] = [
    { header: "Log ID", cell: ({ row }) => <span className="font-mono text-xs text-[#2563EB]">{row.original.businessId}</span> },
    {
      header: "Actor",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.actorName}</p>
          <p className="text-[11px] text-slate-400">{row.original.actorRole}</p>
        </div>
      ),
    },
    { header: "Module", accessorKey: "module" },
    { header: "Action", accessorKey: "action" },
    { header: "Details", accessorKey: "details" },
    { header: "Timestamp", cell: ({ row }) => <span className="text-xs text-slate-500">{formatDateTime(row.original.createdAt)}</span> },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        <p className="text-xs text-slate-500">Append-only security & financial activity trail.</p>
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
        searchPlaceholder="Search by actor, action, module or details..."
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Loader2, Lock, Unlock } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDateTime } from "@/lib/utils";

interface PinRow {
  _id: string;
  businessId: string;
  userId: string;
  userName: string;
  userRole: string;
  lastChangedAt: string;
  status: string;
}

export function PinManagementModule() {
  const { toast } = useToast();
  const [items, setItems] = useState<PinRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [targetUserId, setTargetUserId] = useState("");
  const [pin, setPin] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/pins");
      const json = await res.json();
      if (json.success) setItems(json.data.items || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function pinAction(userId: string, action: "CREATE" | "RESET" | "LOCK" | "UNLOCK", pinCode?: string) {
    if (action === "RESET" || action === "CREATE") {
      setSubmitting(true);
    } else {
      setBusyId(userId);
    }
    try {
      const res = await fetch("/api/pins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUserId: userId, action, ...(pinCode ? { pin: pinCode } : {}) }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: json.message, type: "success" });
      setModalOpen(false);
      setPin("");
      loadData();
    } finally {
      setSubmitting(false);
      setBusyId(null);
    }
  }

  const columns: ColumnDef<PinRow>[] = [
    { header: "PIN ID", cell: ({ row }) => <span className="font-semibold text-[#2563EB]">{row.original.businessId}</span> },
    { header: "User", accessorKey: "userName" },
    { header: "Role", accessorKey: "userRole" },
    { header: "Last Changed", cell: ({ row }) => formatDateTime(row.original.lastChangedAt) },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => {
              setTargetUserId(row.original.userId);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#2563EB]"
          >
            <KeyRound className="h-3 w-3" />
            Reset PIN
          </button>
          {row.original.status !== "LOCKED" ? (
            <button
              type="button"
              disabled={busyId === row.original.userId}
              onClick={() => pinAction(row.original.userId, "LOCK")}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 disabled:opacity-60"
            >
              {busyId === row.original.userId ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Lock className="h-3 w-3" />
              )}
              Lock
            </button>
          ) : (
            <button
              type="button"
              disabled={busyId === row.original.userId}
              onClick={() => pinAction(row.original.userId, "UNLOCK")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 disabled:opacity-60"
            >
              {busyId === row.original.userId ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Unlock className="h-3 w-3" />
              )}
              Unlock
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">PIN Management</h1>
        <p className="text-xs text-slate-500">
          Secure transaction PIN lifecycle. PINs are hashed with bcrypt and never stored or displayed in plaintext.
        </p>
      </div>

      <DataTable data={items} columns={columns} loading={loading} />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Reset Transaction PIN">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            pinAction(targetUserId, "RESET", pin);
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">New 4-6 Digit PIN</label>
            <input
              type="password"
              required
              pattern="\d{4,6}"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="Enter 4 to 6 digits"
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
              {submitting ? "Saving..." : "Save Encrypted PIN"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

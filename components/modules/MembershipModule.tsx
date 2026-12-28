"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Layers, Loader2, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { DataTable, type ColumnDef } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate, formatINR } from "@/lib/utils";

interface MembershipPlanItem {
  _id: string;
  businessId: string;
  name: string;
  entryFeeMinor?: number;
  perShareValueMinor?: number;
  maxShares?: number;
  feeMinor: number;
  validityMonths: number;
}

interface MembershipRow {
  _id: string;
  businessId: string;
  sharesCount?: number;
  entryFeeMinor?: number;
  shareAmountMinor?: number;
  feeMinor: number;
  startDate: string;
  endDate: string;
  status: string;
  customerId?: { name: string; businessId: string };
  planId?: { name: string; validityMonths: number };
  branchId?: { name: string; code: string };
}

export function MembershipModule() {
  const { toast } = useToast();
  const [plans, setPlans] = useState<MembershipPlanItem[]>([]);
  const [items, setItems] = useState<MembershipRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ _id: string; name: string; businessId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [planModal, setPlanModal] = useState(false);
  const [editingPlan, setEditingPlan] = useState<MembershipPlanItem | null>(null);
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null);
  const [assignModal, setAssignModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [planForm, setPlanForm] = useState({
    name: "",
    entryFeeRupees: 500,
    perShareValueRupees: 100,
    maxShares: 10,
    validityMonths: 12,
  });

  const [assignForm, setAssignForm] = useState({
    customerId: "",
    planId: "",
    sharesCount: 1,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/memberships");
      const json = await res.json();
      if (json.success) {
        setPlans(json.data.plans || []);
        setItems(json.data.items || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    fetch("/api/customers?limit=100")
      .then((r) => r.json())
      .then((j) => j.success && setCustomers(j.data.items));
  }, [loadData]);

  function openCreatePlan() {
    setEditingPlan(null);
    setPlanForm({ name: "", entryFeeRupees: 500, perShareValueRupees: 100, maxShares: 10, validityMonths: 12 });
    setPlanModal(true);
  }

  function openEditPlan(plan: MembershipPlanItem) {
    setEditingPlan(plan);
    setPlanForm({
      name: plan.name,
      entryFeeRupees: Math.round((plan.entryFeeMinor ?? plan.feeMinor ?? 0) / 100),
      perShareValueRupees: Math.round((plan.perShareValueMinor ?? 0) / 100),
      maxShares: plan.maxShares ?? 10,
      validityMonths: plan.validityMonths ?? 12,
    });
    setPlanModal(true);
  }

  async function savePlan(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const url = editingPlan ? `/api/memberships/plans/${editingPlan._id}` : "/api/memberships";
      const method = editingPlan ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingPlan ? planForm : { kind: "PLAN", ...planForm }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({
        title: editingPlan ? "Membership plan updated" : "Membership plan created",
        type: "success",
      });
      setPlanModal(false);
      setEditingPlan(null);
      setPlanForm({ name: "", entryFeeRupees: 500, perShareValueRupees: 100, maxShares: 10, validityMonths: 12 });
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function deletePlan(plan: MembershipPlanItem) {
    setDeletingPlanId(plan._id);
    try {
      const res = await fetch(`/api/memberships/plans/${plan._id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Cannot delete plan", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Membership plan deleted", description: json.message, type: "success" });
      await loadData();
    } finally {
      setDeletingPlanId(null);
    }
  }

  async function assignMembership(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/memberships", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(assignForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Membership submitted for approval", type: "success" });
      setAssignModal(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  const selectedPlan = plans.find((p) => p._id === assignForm.planId);
  const selectedEntryMinor = selectedPlan ? selectedPlan.entryFeeMinor ?? selectedPlan.feeMinor : 0;
  const selectedShareMinor = selectedPlan?.perShareValueMinor ?? 0;
  const selectedMaxShares = selectedPlan?.maxShares ?? 10;
  const totalCalculatedMinor = selectedEntryMinor + assignForm.sharesCount * selectedShareMinor;

  const columns: ColumnDef<MembershipRow>[] = [
    { header: "Membership ID", accessorKey: "businessId" },
    {
      header: "Member",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.customerId?.name || "—"}</p>
          <p className="text-[11px] text-slate-400">{row.original.customerId?.businessId}</p>
        </div>
      ),
    },
    { header: "Plan", cell: ({ row }) => row.original.planId?.name || "—" },
    {
      header: "Shares",
      cell: ({ row }) => <span className="font-semibold">{row.original.sharesCount || 1}</span>,
    },
    {
      header: "Total Payable",
      cell: ({ row }) => <span className="font-bold text-slate-900">{formatINR(row.original.feeMinor, true)}</span>,
    },
    { header: "Valid Till", cell: ({ row }) => formatDate(row.original.endDate) },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Membership Plans & Shares</h1>
          <p className="text-xs text-slate-500">
            Configure first-time customer entry fees, per-share value and maximum share limits.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setAssignModal(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-4 py-2.5 text-xs font-semibold"
          >
            <UserPlus className="h-4 w-4 text-[#2563EB]" />
            Assign to Member
          </button>
          <button
            type="button"
            onClick={openCreatePlan}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            New Membership Plan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {plans.map((p) => {
          const entryMinor = p.entryFeeMinor ?? p.feeMinor ?? 0;
          const shareMinor = p.perShareValueMinor ?? 0;
          const maxShares = p.maxShares ?? 10;
          return (
            <div key={p._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-base font-bold text-slate-900 truncate">
                  <Award className="h-4 w-4 text-[#2563EB] shrink-0" />
                  {p.name}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB]">
                    {p.validityMonths}M
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditPlan(p)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
                    title="Edit Plan"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={deletingPlanId === p._id}
                    onClick={() => deletePlan(p)}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                    title="Delete Plan"
                  >
                    {deletingPlanId === p._id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-xs">
                <div>
                  <p className="text-slate-400">Entry Fee</p>
                  <p className="font-bold text-slate-900 mt-0.5">{formatINR(entryMinor, true)}</p>
                </div>
                <div>
                  <p className="text-slate-400">Per Share</p>
                  <p className="font-bold text-[#2563EB] mt-0.5">{formatINR(shareMinor, true)}</p>
                </div>
                <div>
                  <p className="text-slate-400">Max Shares</p>
                  <p className="font-bold text-emerald-700 mt-0.5 inline-flex items-center gap-1">
                    <Layers className="h-3 w-3" /> {maxShares}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <DataTable data={items} columns={columns} loading={loading} />

      {/* Create / Edit Membership Plan Modal */}
      <Modal
        open={planModal}
        onClose={() => setPlanModal(false)}
        title={editingPlan ? `Edit Plan: ${editingPlan.name}` : "Create Membership Plan"}
        subtitle="Define customer first-time entry fee, per-share value and maximum shares"
      >
        <form onSubmit={savePlan} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Name</label>
            <input
              required
              placeholder="e.g. Gold Member Plan"
              value={planForm.name}
              onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">First-Time Entry Fee (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={planForm.entryFeeRupees}
                onChange={(e) => setPlanForm({ ...planForm, entryFeeRupees: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Per Share Value (₹)</label>
              <input
                type="number"
                required
                min={1}
                value={planForm.perShareValueRupees}
                onChange={(e) => setPlanForm({ ...planForm, perShareValueRupees: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Maximum Shares Allowed</label>
              <input
                type="number"
                required
                min={1}
                value={planForm.maxShares}
                onChange={(e) => setPlanForm({ ...planForm, maxShares: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Validity (Months)</label>
              <input
                type="number"
                required
                min={1}
                value={planForm.validityMonths}
                onChange={(e) => setPlanForm({ ...planForm, validityMonths: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-xs text-blue-900 space-y-1">
            <div className="flex justify-between">
              <span>Minimum (Entry + 1 Share):</span>
              <span className="font-bold">{formatINR(planForm.entryFeeRupees + planForm.perShareValueRupees)}</span>
            </div>
            <div className="flex justify-between">
              <span>Maximum (Entry + {planForm.maxShares} Shares):</span>
              <span className="font-bold">
                {formatINR(planForm.entryFeeRupees + planForm.maxShares * planForm.perShareValueRupees)}
              </span>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setPlanModal(false)}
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
              {submitting ? "Saving..." : "Save Plan"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Assign Membership to Member Modal */}
      <Modal
        open={assignModal}
        onClose={() => setAssignModal(false)}
        title="Assign Membership & Shares"
        subtitle="Select member, plan and number of shares within the plan limit"
      >
        <form onSubmit={assignMembership} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Member</label>
            <select
              required
              value={assignForm.customerId}
              onChange={(e) => setAssignForm({ ...assignForm, customerId: e.target.value })}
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Membership Plan</label>
              <select
                required
                value={assignForm.planId}
                onChange={(e) => setAssignForm({ ...assignForm, planId: e.target.value, sharesCount: 1 })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="">Choose plan...</option>
                {plans.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Shares (Max {selectedMaxShares})
              </label>
              <input
                type="number"
                required
                min={1}
                max={selectedMaxShares}
                value={assignForm.sharesCount}
                onChange={(e) => setAssignForm({ ...assignForm, sharesCount: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {selectedPlan && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-xs text-emerald-900 space-y-1">
              <div className="flex justify-between">
                <span>First-Time Entry Fee:</span>
                <span className="font-semibold">{formatINR(selectedEntryMinor, true)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  Shares ({assignForm.sharesCount} × {formatINR(selectedShareMinor, true)}):
                </span>
                <span className="font-semibold">{formatINR(assignForm.sharesCount * selectedShareMinor, true)}</span>
              </div>
              <div className="flex justify-between border-t border-emerald-200 pt-1 text-sm font-bold">
                <span>Total Payable:</span>
                <span>{formatINR(totalCalculatedMinor, true)}</span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setAssignModal(false)}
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
              {submitting ? "Submitting..." : "Submit Membership"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

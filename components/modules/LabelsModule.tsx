"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Award, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatINR } from "@/lib/utils";

interface LevelRow {
  _id: string;
  businessId: string;
  name: string;
  minMembers: number;
  minCollectionMinor: number;
  commissionRatePercent: number;
  loanCommissionPercent?: number;
  dailyLoanCommissionPercent?: number;
  fdCommissionPercent?: number;
  rdCommissionPercent?: number;
  dailyCollectionBonusMinor?: number;
}

export function LabelsModule({ canManage = false }: { canManage?: boolean }) {
  const { toast } = useToast();
  const [levels, setLevels] = useState<LevelRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LevelRow | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    minMembers: 20,
    minCollectionRupees: 100000,
    commissionRatePercent: 1.0,
    dailyLoanCommissionPercent: 1.5,
    loanCommissionPercent: 1.0,
    fdCommissionPercent: 1.0,
    rdCommissionPercent: 1.5,
    dailyCollectionBonusRupees: 0,
  });

  const loadLevels = useCallback(async () => {
    const res = await fetch("/api/agent-levels");
    const json = await res.json();
    if (json.success) setLevels(json.data.levels || []);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(() => loadLevels());
  }, [loadLevels]);

  function openCreate() {
    setEditing(null);
    setForm({
      name: "",
      minMembers: 20,
      minCollectionRupees: 100000,
      commissionRatePercent: 1.0,
      dailyLoanCommissionPercent: 1.5,
      loanCommissionPercent: 1.0,
      fdCommissionPercent: 1.0,
      rdCommissionPercent: 1.5,
      dailyCollectionBonusRupees: 0,
    });
    setModalOpen(true);
  }

  function openEdit(lvl: LevelRow) {
    setEditing(lvl);
    setForm({
      name: lvl.name,
      minMembers: lvl.minMembers,
      minCollectionRupees: Math.round(lvl.minCollectionMinor / 100),
      commissionRatePercent: lvl.commissionRatePercent,
      dailyLoanCommissionPercent: lvl.dailyLoanCommissionPercent ?? lvl.commissionRatePercent,
      loanCommissionPercent: lvl.loanCommissionPercent ?? lvl.commissionRatePercent,
      fdCommissionPercent: lvl.fdCommissionPercent ?? lvl.commissionRatePercent,
      rdCommissionPercent: lvl.rdCommissionPercent ?? lvl.commissionRatePercent,
      dailyCollectionBonusRupees: Math.round((lvl.dailyCollectionBonusMinor || 0) / 100),
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const url = editing ? `/api/agent-levels/${editing._id}` : "/api/agent-levels";
      const method = editing ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: editing ? "Level updated" : "Level created", type: "success" });
      setModalOpen(false);
      await loadLevels();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/agent-levels/${id}`, { method: "DELETE" });
    const json = await res.json();
    if (json.success) {
      toast({ title: "Level deleted", type: "success" });
      await loadLevels();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Agent Levels & Commission</h1>
          <p className="text-xs text-slate-500">
            Configure agent tier targets (customers & collection amount) and per-collection commission rates.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
          >
            <Plus className="h-4 w-4" />
            Create Level
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {levels.map((lvl) => (
          <div key={lvl._id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-base font-bold text-slate-900">
                <Award className="h-5 w-5 text-[#2563EB]" />
                {lvl.name}
              </span>
              <div className="flex items-center gap-1">
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700">
                  {lvl.commissionRatePercent}% / col
                </span>
                {canManage && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEdit(lvl)}
                      className="rounded-lg p-1 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
                      title="Edit Level"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(lvl._id)}
                      className="rounded-lg p-1 text-rose-600 hover:bg-rose-50"
                      title="Delete Level"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
            <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
              <p className="flex justify-between">
                <span>Customer Target:</span>
                <span className="font-semibold text-slate-900">{lvl.minMembers} Customers</span>
              </p>
              <p className="flex justify-between">
                <span>Collection Target:</span>
                <span className="font-semibold text-slate-900">{formatINR(lvl.minCollectionMinor, true)}</span>
              </p>
              <p className="flex justify-between">
                <span>Daily Collection:</span>
                <span className="font-bold text-[#2563EB]">
                  {lvl.dailyLoanCommissionPercent ?? lvl.commissionRatePercent}%
                  {lvl.dailyCollectionBonusMinor ? ` + ${formatINR(lvl.dailyCollectionBonusMinor, true)}` : ""}
                </span>
              </p>
              <p className="flex justify-between">
                <span>Loan / FD / RD:</span>
                <span className="font-semibold text-slate-800">
                  {lvl.loanCommissionPercent ?? lvl.commissionRatePercent}% /{" "}
                  {lvl.fdCommissionPercent ?? lvl.commissionRatePercent}% /{" "}
                  {lvl.rdCommissionPercent ?? lvl.commissionRatePercent}%
                </span>
              </p>
            </div>
          </div>
        ))}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Level: ${editing.name}` : "Create Agent Level"}
        subtitle="Set customer target, collection target and per-collection commission"
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Level Name</label>
            <input
              required
              placeholder="e.g. Diamond"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer Target</label>
              <input
                type="number"
                required
                min={1}
                value={form.minMembers}
                onChange={(e) => setForm({ ...form, minMembers: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Collection Target (₹)</label>
              <input
                type="number"
                required
                min={0}
                value={form.minCollectionRupees}
                onChange={(e) => setForm({ ...form, minCollectionRupees: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Default Rate (%)</label>
              <input
                type="number"
                step="0.1"
                required
                min={0}
                value={form.commissionRatePercent}
                onChange={(e) => setForm({ ...form, commissionRatePercent: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="rounded-xl bg-blue-50/60 border border-blue-100 p-3 space-y-2.5">
            <p className="text-[11px] font-bold text-[#2563EB] uppercase">Module-Wise & Per-Day Commission Control</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Per-Day Collection (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={form.dailyLoanCommissionPercent}
                  onChange={(e) => setForm({ ...form, dailyLoanCommissionPercent: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Daily Bonus (₹/col)</label>
                <input
                  type="number"
                  min={0}
                  value={form.dailyCollectionBonusRupees}
                  onChange={(e) => setForm({ ...form, dailyCollectionBonusRupees: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">Loan (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={form.loanCommissionPercent}
                  onChange={(e) => setForm({ ...form, loanCommissionPercent: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">FD (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={form.fdCommissionPercent}
                  onChange={(e) => setForm({ ...form, fdCommissionPercent: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">RD (%)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={form.rdCommissionPercent}
                  onChange={(e) => setForm({ ...form, rdCommissionPercent: Number(e.target.value) })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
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
              {submitting ? "Saving..." : editing ? "Save Level" : "Create Level"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

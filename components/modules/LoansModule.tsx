"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Clock, Landmark, Loader2, Plus, Printer, XCircle } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { calculateEMI, formatINR } from "@/lib/utils";

interface LoanRow {
  _id: string;
  businessId: string;
  loanType: string;
  principalMinor: number;
  interestRatePercent: number;
  tenureMonths: number;
  emiMinor: number;
  outstandingMinor: number;
  status: string;
  customerId?: { _id: string; name: string; businessId: string };
  branchId?: { name: string; code: string };
}

export function LoansModule() {
  const { toast } = useToast();
  const [items, setItems] = useState<LoanRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ _id: string; name: string; businessId: string }>>([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [summary, setSummary] = useState({ totalDisbursedMinor: 0, totalOutstandingMinor: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [loanTypeFilter, setLoanTypeFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    customerId: "",
    loanType: "Personal" as const,
    principalAmount: 100000,
    interestRatePercent: 12,
    tenureMonths: 12,
    processingFee: 1000,
    purpose: "",
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        search,
        status: statusTab,
        loanType: loanTypeFilter,
      });
      const res = await fetch(`/api/loans?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setStatusCounts(json.data.statusCounts || {});
        setSummary(json.data.summary || { totalDisbursedMinor: 0, totalOutstandingMinor: 0 });
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusTab, loanTypeFilter]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    fetch("/api/customers?limit=100")
      .then((r) => r.json())
      .then((j) => j.success && setCustomers(j.data.items));
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/loans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Loan application submitted", type: "success" });
      setModalOpen(false);
      loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function loanAction(id: string, action: "APPROVE_DISBURSE" | "REJECT" | "REPAY_EMI") {
    setBusyId(id);
    try {
      const res = await fetch(`/api/loans/${id}`, {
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
      loadData();
    } finally {
      setBusyId(null);
    }
  }

  const previewEmi = calculateEMI(form.principalAmount, form.interestRatePercent, form.tenureMonths);

  const columns: ColumnDef<LoanRow>[] = [
    {
      header: "Loan No",
      cell: ({ row }) => <span className="font-semibold text-[#2563EB]">{row.original.businessId}</span>,
    },
    {
      header: "Member",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.customerId?.name || "—"}</p>
          <p className="text-[11px] text-slate-400">{row.original.customerId?.businessId}</p>
        </div>
      ),
    },
    {
      header: "Branch",
      cell: ({ row }) => (
        <span className="text-xs text-slate-700">
          {row.original.branchId?.name} ({row.original.branchId?.code})
        </span>
      ),
    },
    {
      header: "Loan Type",
      cell: ({ row }) => (
        <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-[#2563EB]">
          {row.original.loanType}
        </span>
      ),
    },
    {
      header: "Principal / Rate",
      cell: ({ row }) => (
        <div className="text-xs">
          <p className="font-bold text-slate-900">{formatINR(row.original.principalMinor, true)}</p>
          <p className="text-slate-400">
            {row.original.interestRatePercent}% • {row.original.tenureMonths}M
          </p>
        </div>
      ),
    },
    {
      header: "EMI / Outstanding",
      cell: ({ row }) => (
        <div className="text-xs">
          <p className="font-semibold">EMI: {formatINR(row.original.emiMinor, true)}</p>
          <p className="text-slate-500">Out: {formatINR(row.original.outstandingMinor, true)}</p>
        </div>
      ),
    },
    { header: "Status", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
    {
      header: "Actions",
      cell: ({ row }) => {
        const isBusy = busyId === row.original._id;
        return (
          <div className="flex items-center gap-1.5">
            <a
              href={`/policy?type=LOAN&id=${row.original._id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
              title="Print Loan Policy"
            >
              <Printer className="h-3 w-3" />
              Policy
            </a>
            {row.original.status === "PENDING" && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => loanAction(row.original._id, "APPROVE_DISBURSE")}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-60"
                >
                  {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Approve
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => loanAction(row.original._id, "REJECT")}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                >
                  {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                  Reject
                </button>
              </>
            )}
            {row.original.status === "ACTIVE" && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => loanAction(row.original._id, "REPAY_EMI")}
                className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100 disabled:opacity-60"
              >
                {isBusy && <Loader2 className="h-3 w-3 animate-spin" />}
                Collect EMI
              </button>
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
          <h1 className="text-2xl font-bold text-slate-900">Loan Management</h1>
          <p className="text-xs text-slate-500">
            Manage loan applications, approvals, disbursements and EMI repayments. (Authorized lender workflow)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          New Loan Application
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard title="Total Loans" value={totalAll} icon={Landmark} tone="blue" />
        <KpiCard title="Active Loans" value={statusCounts.ACTIVE || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Pending Approval" value={statusCounts.PENDING || 0} icon={Clock} tone="amber" />
        <KpiCard title="Closed Loans" value={statusCounts.CLOSED || 0} icon={XCircle} tone="violet" />
        <KpiCard
          title="Total Outstanding"
          value={formatINR(summary.totalOutstandingMinor, true)}
          icon={Landmark}
          tone="indigo"
        />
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
        searchPlaceholder="Search by loan number or type..."
        tabs={[
          { key: "ALL", label: "All Loans", count: totalAll },
          { key: "ACTIVE", label: "Active", count: statusCounts.ACTIVE || 0 },
          { key: "PENDING", label: "Pending", count: statusCounts.PENDING || 0 },
          { key: "OVERDUE", label: "Overdue", count: statusCounts.OVERDUE || 0 },
          { key: "CLOSED", label: "Closed", count: statusCounts.CLOSED || 0 },
        ]}
        activeTab={statusTab}
        onTabChange={(k) => {
          setPage(1);
          setStatusTab(k);
        }}
        selectFilters={[
          {
            key: "loanType",
            label: "All Loan Types",
            value: loanTypeFilter,
            onChange: (v) => {
              setPage(1);
              setLoanTypeFilter(v);
            },
            options: [
              { label: "Personal", value: "Personal" },
              { label: "Business", value: "Business" },
              { label: "Home", value: "Home" },
              { label: "Gold", value: "Gold" },
              { label: "Education", value: "Education" },
              { label: "Vehicle", value: "Vehicle" },
            ],
          },
        ]}
        onResetFilters={() => {
          setSearch("");
          setStatusTab("ALL");
          setLoanTypeFilter("");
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="New Loan Application">
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Select Member</label>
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
              <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
              <select
                value={form.loanType}
                onChange={(e) => setForm({ ...form, loanType: e.target.value as typeof form.loanType })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="Personal">Personal</option>
                <option value="Business">Business</option>
                <option value="Home">Home</option>
                <option value="Gold">Gold</option>
                <option value="Education">Education</option>
                <option value="Vehicle">Vehicle</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Principal (₹)</label>
              <input
                type="number"
                required
                min={1000}
                value={form.principalAmount}
                onChange={(e) => setForm({ ...form, principalAmount: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
              <input
                type="number"
                step="0.5"
                required
                value={form.interestRatePercent}
                onChange={(e) => setForm({ ...form, interestRatePercent: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tenure (Months)</label>
              <input
                type="number"
                required
                min={1}
                value={form.tenureMonths}
                onChange={(e) => setForm({ ...form, tenureMonths: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 flex items-center justify-between text-xs">
            <span className="font-medium text-blue-800">Estimated Monthly EMI</span>
            <span className="text-base font-bold text-[#2563EB]">{formatINR(previewEmi)}</span>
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
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {submitting ? "Submitting..." : "Submit Application"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Ban, CheckCircle2, Clock, Eye, Loader2, Pencil, Plus, Printer, UserCheck, Users, Wallet } from "lucide-react";
import type { ColumnDef } from "@/components/tables/DataTable";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { DataTable } from "@/components/tables/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/ToastProvider";
import { formatDate, formatINR } from "@/lib/utils";

interface CustomerRow {
  _id: string;
  businessId: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  city: string;
  state: string;
  nomineeName?: string;
  nomineeRelation?: string;
  panNumber?: string;
  kycStatus: string;
  status: string;
  joinedAt: string;
  accountBalanceMinor: number;
  loanTotalMinor: number;
  fdTotalMinor: number;
  totalSharesCount?: number;
  totalShareAmountMinor?: number;
  branchId?: { _id: string; name: string; code: string };
  agentId?: { _id: string; name: string; businessId: string };
}

export function CustomersModule({ panelType }: { panelType: "SUPER_ADMIN" | "BRANCH_ADMIN" }) {
  const { toast } = useToast();
  const [items, setItems] = useState<CustomerRow[]>([]);
  const [branches, setBranches] = useState<Array<{ _id: string; name: string; code: string }>>([]);
  const [agents, setAgents] = useState<
    Array<{ _id: string; name: string; businessId: string; branchId?: { _id: string } | string }>
  >([]);
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const [totalBalanceMinor, setTotalBalanceMinor] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState("");
  const [statusTab, setStatusTab] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [convertTarget, setConvertTarget] = useState<CustomerRow | null>(null);
  const [convertForm, setConvertForm] = useState({ levelName: "Bronze", commissionRatePercent: 1.0 });
  const [converting, setConverting] = useState(false);
  const [detailData, setDetailData] = useState<{ customer: CustomerRow; loans: unknown[]; fds: unknown[] } | null>(
    null
  );

  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    branchId: "",
    agentId: "",
    nomineeName: "",
    nomineeRelation: "",
    panNumber: "",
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
      const res = await fetch(`/api/customers?${qs.toString()}`);
      const json = await res.json();
      if (json.success) {
        setItems(json.data.items);
        setStatusCounts(json.data.statusCounts || {});
        setTotalBalanceMinor(json.data.totalMemberBalanceMinor || 0);
        setTotal(json.pagination?.total || 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusTab]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
    fetch("/api/agents?limit=100")
      .then((r) => r.json())
      .then((j) => j.success && setAgents(j.data.items || []));
    if (panelType === "SUPER_ADMIN") {
      fetch("/api/branches?limit=100")
        .then((r) => r.json())
        .then((j) => j.success && setBranches(j.data.items));
    }
  }, [loadData, panelType]);

  function openCreate() {
    setEditingCustomer(null);
    setForm({
      name: "",
      email: "",
      phone: "",
      address: "",
      city: "",
      state: "",
      branchId: "",
      agentId: "",
      nomineeName: "",
      nomineeRelation: "",
      panNumber: "",
    });
    setModalOpen(true);
  }

  function openEdit(c: CustomerRow) {
    setEditingCustomer(c);
    setForm({
      name: c.name,
      email: c.email || "",
      phone: c.phone,
      address: c.address || "",
      city: c.city,
      state: c.state,
      branchId: c.branchId?._id || "",
      agentId: c.agentId?._id || "",
      nomineeName: c.nomineeName || "",
      nomineeRelation: c.nomineeRelation || "",
      panNumber: c.panNumber || "",
    });
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingCustomer ? `/api/customers/${editingCustomer._id}` : "/api/customers";
      const method = editingCustomer ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          agentId: form.agentId || (editingCustomer ? null : undefined),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({
        title: editingCustomer ? "Member updated" : "Member created",
        description: editingCustomer ? `${form.name} updated successfully.` : `ID: ${json.data.businessId}`,
        type: "success",
      });
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: string) {
    const res = await fetch(`/api/customers/${id}`);
    const json = await res.json();
    if (json.success) setDetailData(json.data);
  }

  async function handleConvertToAgent(e: React.FormEvent) {
    e.preventDefault();
    if (!convertTarget) return;
    setConverting(true);
    try {
      const res = await fetch(`/api/customers/${convertTarget._id}/convert-to-agent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(convertForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Conversion failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Converted to Agent", description: json.message, type: "success" });
      setConvertTarget(null);
      await loadData();
    } finally {
      setConverting(false);
    }
  }

  async function updateStatus(id: string, status: string) {
    const res = await fetch(`/api/customers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (json.success) {
      toast({ title: `Member ${status.toLowerCase()}`, type: "success" });
      loadData();
    }
  }

  const columns: ColumnDef<CustomerRow>[] = [
    {
      header: "Member Details",
      cell: ({ row }) => (
        <div>
          <p className="font-semibold text-slate-900">{row.original.name}</p>
          <p className="text-[11px] text-slate-400">
            {row.original.businessId} •{" "}
            <span className="font-semibold text-[#2563EB]">
              {row.original.totalSharesCount || 0} Shares ({formatINR(row.original.totalShareAmountMinor || 0, true)})
            </span>
          </p>
        </div>
      ),
    },
    {
      header: "Branch",
      cell: ({ row }) => (
        <div>
          <p className="text-xs font-medium text-slate-800">{row.original.branchId?.name || "—"}</p>
          <p className="text-[11px] text-[#2563EB] font-semibold">{row.original.branchId?.code}</p>
        </div>
      ),
    },
    {
      header: "Agent",
      cell: ({ row }) => (
        <div className="text-xs">
          <p>{row.original.agentId?.name || "Direct"}</p>
          <p className="text-[11px] text-slate-400">{row.original.agentId?.businessId}</p>
        </div>
      ),
    },
    {
      header: "Account Balance",
      cell: ({ row }) => (
        <span className="text-xs font-bold text-slate-900">
          {formatINR(row.original.accountBalanceMinor || 0, true)}
        </span>
      ),
    },
    {
      header: "Loan / FD",
      cell: ({ row }) => (
        <div className="text-xs">
          <p>Loan: {formatINR(row.original.loanTotalMinor || 0, true)}</p>
          <p className="text-slate-500">FD: {formatINR(row.original.fdTotalMinor || 0, true)}</p>
        </div>
      ),
    },
    {
      header: "Joined On",
      cell: ({ row }) => <span className="text-xs text-slate-500">{formatDate(row.original.joinedAt)}</span>,
    },
    {
      header: "KYC",
      cell: ({ row }) => <StatusBadge status={row.original.kycStatus} />,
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
            onClick={() => openDetail(row.original._id)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
            title="View Member Overview"
          >
            <Eye className="h-4 w-4" />
          </button>
          <a
            href={`/passbook?customerId=${row.original._id}`}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
            title="Print / Save Passbook PDF"
          >
            <Printer className="h-4 w-4" />
          </a>
          <button
            type="button"
            onClick={() => openEdit(row.original)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-[#2563EB]"
            title="Edit Member / Branch / Agent"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setConvertTarget(row.original)}
            className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-1 text-[11px] font-semibold text-[#2563EB] hover:bg-blue-100"
            title="Convert Member to Agent"
          >
            <UserCheck className="h-3.5 w-3.5" />
            Make Agent
          </button>
          {row.original.status !== "BLOCKED" ? (
            <button
              type="button"
              onClick={() => updateStatus(row.original._id, "BLOCKED")}
              className="rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700"
            >
              Block
            </button>
          ) : (
            <button
              type="button"
              onClick={() => updateStatus(row.original._id, "ACTIVE")}
              className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700"
            >
              Unblock
            </button>
          )}
        </div>
      ),
    },
  ];

  const totalAll = Object.values(statusCounts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Customer / Member Management</h1>
          <p className="text-xs text-slate-500">Manage members, KYC, accounts, loans, FD and transactions.</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Create Member
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard title="Total Members" value={totalAll} icon={Users} tone="blue" />
        <KpiCard title="Active Members" value={statusCounts.ACTIVE || 0} icon={CheckCircle2} tone="green" />
        <KpiCard title="Pending Approval" value={statusCounts.PENDING || 0} icon={Clock} tone="amber" />
        <KpiCard title="Blocked Members" value={statusCounts.BLOCKED || 0} icon={Ban} tone="rose" />
        <KpiCard title="Total Member Balance" value={formatINR(totalBalanceMinor, true)} icon={Wallet} tone="violet" />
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
        searchPlaceholder="Search by name, member ID, mobile or email..."
        tabs={[
          { key: "ALL", label: "All Members", count: totalAll },
          { key: "ACTIVE", label: "Active", count: statusCounts.ACTIVE || 0 },
          { key: "PENDING", label: "Pending", count: statusCounts.PENDING || 0 },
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
        title={editingCustomer ? `Edit Member: ${editingCustomer.name}` : "Create Customer / Member"}
        subtitle={editingCustomer ? editingCustomer.businessId : undefined}
      >
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          {panelType === "SUPER_ADMIN" && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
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
          <div className={panelType === "SUPER_ADMIN" ? "" : "sm:col-span-2"}>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Assigned Agent</label>
            <select
              value={form.agentId}
              onChange={(e) => setForm({ ...form, agentId: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="">Direct (No Agent)</option>
              {agents
                .filter((a) => {
                  if (!form.branchId) return true;
                  const aBranch = typeof a.branchId === "object" ? a.branchId?._id : a.branchId;
                  return !aBranch || aBranch === form.branchId;
                })
                .map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name} ({a.businessId})
                  </option>
                ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input
              required
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <input
              required
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State</label>
            <input
              required
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nominee Name</label>
            <input
              value={form.nomineeName}
              onChange={(e) => setForm({ ...form, nomineeName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">PAN Number</label>
            <input
              value={form.panNumber}
              onChange={(e) => setForm({ ...form, panNumber: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm uppercase"
            />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {saving ? "Saving..." : editingCustomer ? "Save Changes" : "Create Member"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(detailData)}
        onClose={() => setDetailData(null)}
        title={detailData?.customer?.name || "Member Profile"}
        subtitle={detailData?.customer?.businessId}
        maxWidth="xl"
      >
        {detailData && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-400">Phone</p>
                <p className="font-semibold text-slate-800">{detailData.customer.phone}</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-400">Location</p>
                <p className="font-semibold text-slate-800">
                  {detailData.customer.city}, {detailData.customer.state}
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-400">Loans</p>
                <p className="font-semibold text-slate-800">{detailData.loans.length} accounts</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <p className="text-slate-400">Fixed Deposits</p>
                <p className="font-semibold text-slate-800">{detailData.fds.length} accounts</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
      <Modal
        open={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title="Convert Member to Agent"
        subtitle="Creates an Agent account with the same email, password, name & KYC documents"
      >
        {convertTarget && (
          <form onSubmit={handleConvertToAgent} className="space-y-4">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <p className="font-bold text-slate-900">
                {convertTarget.name} ({convertTarget.businessId})
              </p>
              <p className="text-slate-600">
                Email: {convertTarget.email || "Not set"} • Phone: {convertTarget.phone}
              </p>
              <p className="text-slate-500">Branch: {convertTarget.branchId?.name || "Assigned Branch"}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Starting Level</label>
                <select
                  value={convertForm.levelName}
                  onChange={(e) => setConvertForm({ ...convertForm, levelName: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="Bronze">Bronze</option>
                  <option value="Silver">Silver</option>
                  <option value="Gold">Gold</option>
                  <option value="Platinum">Platinum</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Commission (%)</label>
                <input
                  type="number"
                  step="0.25"
                  value={convertForm.commissionRatePercent}
                  onChange={(e) =>
                    setConvertForm({ ...convertForm, commissionRatePercent: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={converting}
                onClick={() => setConvertTarget(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={converting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {converting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {converting ? "Converting..." : "Convert to Agent"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

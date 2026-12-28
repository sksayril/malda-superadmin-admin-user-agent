"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckSquare,
  Download,
  Landmark,
  Layers,
  Lock,
  PiggyBank,
  TrendingUp,
  UserCheck,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { PortfolioDonutChart, TrendBarChart } from "@/components/charts/FinanceCharts";
import { formatDateTime, formatINR } from "@/lib/utils";

interface SuperAdminDashboardData {
  kpis: {
    totalBranches: number;
    activeBranches: number;
    totalAdmins: number;
    totalEmployees: number;
    totalAgents: number;
    totalMembers: number;
    pendingApprovals: number;
    totalLoanPortfolioMinor: number;
    totalLoanOutstandingMinor: number;
    totalLoansCount: number;
    totalFdPortfolioMinor: number;
    totalFdCount: number;
    totalRdPortfolioMinor: number;
    totalRdCount: number;
    agentWalletBalanceMinor: number;
    adminWalletBalanceMinor: number;
    totalTransactionsCount: number;
    totalCollectionMinor: number;
    totalIncomeMinor: number;
    totalExpenseMinor: number;
    netProfitMinor: number;
  };
  charts: {
    monthlyTrend: Array<{ label: string; collection: number; disbursement: number }>;
    loanStatus: Array<{ status: string; count: number }>;
  };
  branchPerformance: Array<{
    _id: string;
    name: string;
    code: string;
    memberCount: number;
    loanMinor: number;
    fdMinor: number;
    collectionMinor: number;
  }>;
  approvalCounts: Array<{ _id: string; count: number }>;
  recentLogs: Array<{
    _id: string;
    actorName: string;
    actorRole: string;
    action: string;
    details: string;
    createdAt: string;
  }>;
}

const LOAN_COLORS: Record<string, string> = {
  ACTIVE: "#10B981",
  PENDING: "#2563EB",
  OVERDUE: "#F59E0B",
  REJECTED: "#EF4444",
  CLOSED: "#8B5CF6",
  APPROVED: "#06B6D4",
};

export default function SuperAdminDashboardPage() {
  const [data, setData] = useState<SuperAdminDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/super-admin/dashboard")
      .then((r) => r.json())
      .then((res) => {
        if (res?.success) setData(res.data);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-10 w-64 rounded-xl bg-slate-200" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200" />
          ))}
        </div>
        <div className="h-72 rounded-2xl bg-white border border-slate-200" />
      </div>
    );
  }

  const { kpis, charts, branchPerformance, approvalCounts, recentLogs } = data;

  const loanDonutData = charts.loanStatus.map((s) => ({
    name: s.status,
    value: s.count,
    color: LOAN_COLORS[s.status] || "#64748B",
  }));

  function handleExportCsv() {
    const rows = [
      ["Metric", "Value"],
      ["Total Branches", String(kpis.totalBranches)],
      ["Active Branches", String(kpis.activeBranches)],
      ["Total Admins", String(kpis.totalAdmins)],
      ["Total Employees", String(kpis.totalEmployees)],
      ["Total Agents", String(kpis.totalAgents)],
      ["Total Members", String(kpis.totalMembers)],
      ["Total Collection (INR)", String(kpis.totalCollectionMinor / 100)],
      ["Loan Portfolio (INR)", String(kpis.totalLoanPortfolioMinor / 100)],
      ["FD Portfolio (INR)", String(kpis.totalFdPortfolioMinor / 100)],
      ["RD Portfolio (INR)", String(kpis.totalRdPortfolioMinor / 100)],
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bankingpro-super-admin-summary.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Welcome back, Super Admin! Live MongoDB aggregation across all branches.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm transition"
        >
          <Download className="h-4 w-4" />
          Export Report
        </button>
      </div>

      {/* Top Row KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard
          title="Total Branches"
          value={kpis.totalBranches}
          subtitle={`${kpis.activeBranches} active`}
          icon={Building2}
          tone="blue"
        />
        <KpiCard title="Total Admins" value={kpis.totalAdmins} icon={UserCog} tone="violet" />
        <KpiCard title="Total Employees" value={kpis.totalEmployees} icon={Users} tone="indigo" />
        <KpiCard title="Total Agents" value={kpis.totalAgents} icon={UserCheck} tone="blue" />
        <KpiCard title="Total Members" value={kpis.totalMembers} icon={Users} tone="green" />
      </div>

      {/* Financial KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Collection"
          value={formatINR(kpis.totalCollectionMinor, true)}
          subtitle={`${kpis.totalTransactionsCount} posted txns`}
          icon={Layers}
          tone="blue"
        />
        <KpiCard
          title="Total Loan Outstanding"
          value={formatINR(kpis.totalLoanOutstandingMinor, true)}
          subtitle={`${kpis.totalLoansCount} loan accounts`}
          icon={Landmark}
          tone="violet"
        />
        <KpiCard
          title="Total FD & RD Portfolio"
          value={formatINR(kpis.totalFdPortfolioMinor + kpis.totalRdPortfolioMinor, true)}
          subtitle={`${kpis.totalFdCount} FD • ${kpis.totalRdCount} RD`}
          icon={Lock}
          tone="green"
        />
        <KpiCard
          title="Net Profit / Wallet Pool"
          value={formatINR(kpis.netProfitMinor, true)}
          subtitle={`Agent Wallets: ${formatINR(kpis.agentWalletBalanceMinor, true)}`}
          icon={Wallet}
          tone="amber"
        />
      </div>

      {/* Charts & Branch Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Transaction Overview</h2>
              <p className="text-xs text-slate-500">Monthly Collection vs Disbursement (₹)</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-[#2563EB]">
              <TrendingUp className="h-3.5 w-3.5" /> Live Ledger
            </span>
          </div>
          <TrendBarChart data={charts.monthlyTrend} />
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Branch Performance</h2>
            <Link
              href="/super-admin/branches"
              className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 text-left font-semibold">Branch</th>
                  <th className="py-2 text-right font-semibold">Members</th>
                  <th className="py-2 text-right font-semibold">Loans</th>
                  <th className="py-2 text-right font-semibold">FD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {branchPerformance.map((b) => (
                  <tr key={b._id} className="hover:bg-slate-50">
                    <td className="py-2.5 font-medium text-slate-800">{b.name}</td>
                    <td className="py-2.5 text-right text-slate-600">{b.memberCount}</td>
                    <td className="py-2.5 text-right text-slate-700 font-medium">{formatINR(b.loanMinor, true)}</td>
                    <td className="py-2.5 text-right text-emerald-700 font-medium">{formatINR(b.fdMinor, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Bottom Row: Loan Status Donut, Approval Requests, Recent Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Loan Status</h2>
          <PortfolioDonutChart data={loanDonutData} centerValue={kpis.totalLoansCount} centerLabel="Total Loans" />
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Approval Requests</h2>
            <Link href="/super-admin/approvals" className="text-xs font-semibold text-[#2563EB] hover:underline">
              View All ({kpis.pendingApprovals})
            </Link>
          </div>
          <div className="space-y-2.5">
            {approvalCounts.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No pending approval requests</p>
            ) : (
              approvalCounts.map((a) => (
                <div
                  key={a._id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckSquare className="h-4 w-4 text-[#2563EB]" />
                    <span className="text-xs font-medium text-slate-700">
                      {a._id.replace(/_/g, " ")}
                    </span>
                  </div>
                  <span className="rounded-full bg-rose-50 text-rose-600 px-2 py-0.5 text-xs font-bold">
                    {a.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Recent Activities</h2>
            <Link href="/super-admin/audit-logs" className="text-xs font-semibold text-[#2563EB] hover:underline">
              Audit Logs
            </Link>
          </div>
          <div className="space-y-3">
            {recentLogs.map((log) => (
              <div key={log._id} className="flex items-start gap-2.5 text-xs border-b border-slate-100 pb-2 last:border-0">
                <div className="h-7 w-7 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center shrink-0">
                  <PiggyBank className="h-3.5 w-3.5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-800 truncate">{log.details}</p>
                  <p className="text-[11px] text-slate-400">
                    {log.actorName} • {formatDateTime(log.createdAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

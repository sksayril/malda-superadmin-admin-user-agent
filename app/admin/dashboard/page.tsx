"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  ArrowRight,
  CheckSquare,
  Download,
  KeyRound,
  Landmark,
  Lock,
  MessageSquareWarning,
  PiggyBank,
  Plus,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { KpiCard } from "@/components/dashboard/KpiCard";
import { PortfolioDonutChart, TrendBarChart } from "@/components/charts/FinanceCharts";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatDateTime, formatINR } from "@/lib/utils";

interface BranchDashboardData {
  kpis: {
    totalMembers: number;
    verifiedKyc: number;
    totalAgents: number;
    totalEmployees: number;
    activePins: number;
    totalLoansCount: number;
    totalLoansMinor: number;
    totalFdCount: number;
    totalFdMinor: number;
    totalRdCount: number;
    totalRdMinor: number;
    adminWalletBalanceMinor: number;
    todayCollectionMinor: number;
    todayDisbursementMinor: number;
    pendingApprovals: number;
    openComplaints: number;
  };
  charts: {
    monthlyTrend: Array<{ label: string; collection: number; disbursement: number }>;
    portfolioBreakdown: Array<{ name: string; value: number; color: string }>;
  };
  recentTransactions: Array<{
    _id: string;
    businessId: string;
    senderName: string;
    receiverName: string;
    type: string;
    amountMinor: number;
    createdAt: string;
    status: string;
  }>;
  pendingApprovalsByType: Array<{ _id: string; count: number }>;
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<BranchDashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/dashboard")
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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = data.kpis || ({} as BranchDashboardData["kpis"]);
  const monthlyTrend = data.charts?.monthlyTrend || [];
  const portfolioBreakdown = data.charts?.portfolioBreakdown || [];
  const recentTransactions = data.recentTransactions || [];
  const pendingApprovalsByType = data.pendingApprovalsByType || [];
  const totalPortfolioMinor =
    (kpis.totalLoansMinor || 0) +
    (kpis.totalFdMinor || 0) +
    (kpis.totalRdMinor || 0) +
    (kpis.adminWalletBalanceMinor || 0);

  function exportCsv() {
    const rows = [
      ["Branch Metric", "Value"],
      ["Total Members", String(kpis.totalMembers || 0)],
      ["Verified KYC", String(kpis.verifiedKyc || 0)],
      ["Total Loans", String(kpis.totalLoansCount || 0)],
      ["Total FD", String(kpis.totalFdCount || 0)],
      ["Total RD", String(kpis.totalRdCount || 0)],
      ["Admin Wallet (INR)", String((kpis.adminWalletBalanceMinor || 0) / 100)],
      ["Today Collection (INR)", String((kpis.todayCollectionMinor || 0) / 100)],
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "branch-admin-dashboard.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-xs text-slate-500">
            Manage members, KYC, loans, deposits, approvals, wallets and reports in your branch.
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-4 py-2 text-xs font-semibold shadow-sm"
        >
          <Download className="h-4 w-4 text-[#2563EB]" />
          Export
        </button>
      </div>

      {/* Top 6 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KpiCard title="Total Members" value={kpis.totalMembers || 0} icon={Users} tone="blue" />
        <KpiCard title="Verified KYC" value={kpis.verifiedKyc || 0} icon={ShieldCheck} tone="green" />
        <KpiCard title="Total Loans" value={kpis.totalLoansCount || 0} icon={Landmark} tone="violet" />
        <KpiCard title="Total FD" value={kpis.totalFdCount || 0} icon={Lock} tone="amber" />
        <KpiCard title="Total RD" value={kpis.totalRdCount || 0} icon={PiggyBank} tone="indigo" />
        <KpiCard
          title="Admin Wallet"
          value={formatINR(kpis.adminWalletBalanceMinor || 0, true)}
          icon={Wallet}
          tone="blue"
        />
      </div>

      {/* Middle Charts + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Business Growth (Monthly)</h2>
              <p className="text-xs text-slate-500">Collection vs Disbursement (₹)</p>
            </div>
            <TrendingUp className="h-4 w-4 text-[#2563EB]" />
          </div>
          <TrendBarChart data={monthlyTrend} />
        </div>

        <div className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Portfolio Overview</h2>
          <PortfolioDonutChart
            data={portfolioBreakdown}
            centerValue={formatINR(totalPortfolioMinor, true)}
            centerLabel="Total Portfolio"
          />
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-sm flex flex-col">
          <div className="bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] px-4 py-3 text-white flex items-center gap-2">
            <Zap className="h-4 w-4" />
            <h2 className="text-sm font-semibold">Quick Actions</h2>
          </div>
          <div className="p-4 grid grid-cols-2 gap-2.5 flex-1">
            <Link
              href="/admin/members"
              className="rounded-xl border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/50 p-3 flex flex-col items-center justify-center gap-1.5 text-center transition"
            >
              <UserPlus className="h-4 w-4 text-[#2563EB]" />
              <span className="text-[11px] font-semibold text-slate-700">+ Add Member</span>
            </Link>
            <Link
              href="/admin/loans"
              className="rounded-xl border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/50 p-3 flex flex-col items-center justify-center gap-1.5 text-center transition"
            >
              <Landmark className="h-4 w-4 text-[#2563EB]" />
              <span className="text-[11px] font-semibold text-slate-700">+ Create Loan</span>
            </Link>
            <Link
              href="/admin/fd"
              className="rounded-xl border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/50 p-3 flex flex-col items-center justify-center gap-1.5 text-center transition"
            >
              <Lock className="h-4 w-4 text-emerald-600" />
              <span className="text-[11px] font-semibold text-slate-700">+ Create FD</span>
            </Link>
            <Link
              href="/admin/rd"
              className="rounded-xl border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/50 p-3 flex flex-col items-center justify-center gap-1.5 text-center transition"
            >
              <PiggyBank className="h-4 w-4 text-violet-600" />
              <span className="text-[11px] font-semibold text-slate-700">+ Create RD</span>
            </Link>
            <Link
              href="/admin/kyc"
              className="rounded-xl border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/50 p-3 flex flex-col items-center justify-center gap-1.5 text-center transition"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              <span className="text-[11px] font-semibold text-slate-700">KYC Verify</span>
            </Link>
            <Link
              href="/admin/wallet"
              className="rounded-xl border border-slate-200 hover:border-[#2563EB] hover:bg-blue-50/50 p-3 flex flex-col items-center justify-center gap-1.5 text-center transition"
            >
              <ArrowLeftRight className="h-4 w-4 text-amber-600" />
              <span className="text-[11px] font-semibold text-slate-700">Wallet Transfer</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Secondary 6 Mini Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <KpiCard
          title="Today's Collection"
          value={formatINR(kpis.todayCollectionMinor || 0, true)}
          icon={PiggyBank}
          tone="blue"
        />
        <KpiCard
          title="Today's Disbursement"
          value={formatINR(kpis.todayDisbursementMinor || 0, true)}
          icon={TrendingUp}
          tone="indigo"
        />
        <KpiCard title="Pending Approvals" value={kpis.pendingApprovals || 0} icon={CheckSquare} tone="rose" />
        <KpiCard
          title="Open Complaints"
          value={kpis.openComplaints || 0}
          icon={MessageSquareWarning}
          tone="amber"
        />
        <KpiCard title="Active Agents" value={kpis.totalAgents || 0} icon={UserCheck} tone="blue" />
        <KpiCard title="Active Employees" value={kpis.totalEmployees || 0} icon={Users} tone="green" />
      </div>

      {/* Bottom Row: Recent Transactions, Pending Approvals, Wallet & PIN Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Recent Transactions</h2>
            <Link
              href="/admin/transactions"
              className="text-xs font-semibold text-[#2563EB] inline-flex items-center gap-1 hover:underline"
            >
              View All <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-500">
                  <th className="py-2 text-left font-semibold">Txn ID</th>
                  <th className="py-2 text-left font-semibold">Parties</th>
                  <th className="py-2 text-left font-semibold">Type</th>
                  <th className="py-2 text-right font-semibold">Amount</th>
                  <th className="py-2 text-right font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTransactions.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50">
                    <td className="py-2.5 font-semibold text-[#2563EB]">{t.businessId}</td>
                    <td className="py-2.5">
                      <p className="font-medium text-slate-800 truncate max-w-[140px]">
                        {t.senderName} → {t.receiverName}
                      </p>
                      <p className="text-[10px] text-slate-400">{formatDateTime(t.createdAt)}</p>
                    </td>
                    <td className="py-2.5 text-slate-600">{t.type.replace(/_/g, " ")}</td>
                    <td className="py-2.5 text-right font-bold text-slate-900">{formatINR(t.amountMinor, true)}</td>
                    <td className="py-2.5 text-right">
                      <StatusBadge status={t.status} />
                    </td>
                  </tr>
                ))}
                {recentTransactions.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No transactions recorded yet in this branch.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Pending Approvals ({kpis.pendingApprovals || 0})
            </h2>
            <Link href="/admin/approvals" className="text-xs font-semibold text-[#2563EB] hover:underline">
              View All
            </Link>
          </div>
          <div className="space-y-2.5">
            {pendingApprovalsByType.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No pending approvals</p>
            ) : (
              pendingApprovalsByType.map((a) => (
                <div
                  key={a._id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5"
                >
                  <span className="text-xs font-medium text-slate-700">{a._id.replace(/_/g, " ")}</span>
                  <span className="rounded-full bg-rose-500 text-white px-2 py-0.5 text-[11px] font-bold">
                    {a.count}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-3 space-y-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 mb-2">
              <Wallet className="h-4 w-4 text-[#2563EB]" />
              <span>Admin Wallet</span>
            </div>
            <p className="text-[11px] text-slate-500">Available Balance</p>
            <p className="text-2xl font-bold text-slate-900 mt-0.5">
              {formatINR(kpis.adminWalletBalanceMinor || 0, true)}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Link
                href="/admin/wallet"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 text-white py-2 text-xs font-semibold"
              >
                <Wallet className="h-3.5 w-3.5" /> View Wallet
              </Link>
              <Link
                href="/admin/wallet"
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2 text-xs font-semibold"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" /> Withdraw
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <KeyRound className="h-4 w-4 text-violet-600" />
                <span>PIN Management</span>
              </div>
              <span className="text-[11px] font-semibold text-slate-500">{kpis.activePins || 0} active</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/admin/pin-management"
                className="rounded-xl border border-slate-200 hover:bg-slate-50 p-2.5 flex flex-col items-center gap-1 text-[11px] font-semibold text-slate-700"
              >
                <Plus className="h-4 w-4 text-violet-600" />
                Create PIN
              </Link>
              <Link
                href="/admin/pin-management"
                className="rounded-xl border border-slate-200 hover:bg-slate-50 p-2.5 flex flex-col items-center gap-1 text-[11px] font-semibold text-slate-700"
              >
                <RotateCcw className="h-4 w-4 text-[#2563EB]" />
                Reset PIN
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

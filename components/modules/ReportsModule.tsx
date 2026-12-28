"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { SimpleBarChart } from "@/components/charts/FinanceCharts";
import { formatINR } from "@/lib/utils";

interface ReportData {
  txnsByType: Array<{ _id: string; totalMinor: number; count: number }>;
  loanStats: Array<{ _id: string; principalMinor: number; outstandingMinor: number; count: number }>;
  fdStats: Array<{ _id: string; totalMinor: number; count: number }>;
  rdStats: Array<{ _id: string; totalMinor: number; count: number }>;
  memberCount: number;
  walletStats: Array<{ _id: string; totalMinor: number; count: number }>;
}

export function ReportsModule() {
  const [data, setData] = useState<ReportData | null>(null);

  useEffect(() => {
    fetch("/api/reports")
      .then((r) => r.json())
      .then((j) => j.success && setData(j.data));
  }, []);

  function exportCsv() {
    if (!data) return;
    const rows = [
      ["Category", "Type/Status", "Count", "Amount (INR)"],
      ...data.txnsByType.map((t) => ["Transaction", t._id, String(t.count), String(t.totalMinor / 100)]),
      ...data.loanStats.map((l) => ["Loan", l._id, String(l.count), String(l.principalMinor / 100)]),
      ...data.fdStats.map((f) => ["FD", f._id, String(f.count), String(f.totalMinor / 100)]),
      ...data.rdStats.map((r) => ["RD", r._id, String(r.count), String(r.totalMinor / 100)]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "bankingpro-analytics-report.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports & Analytics</h1>
          <p className="text-xs text-slate-500">Live MongoDB financial aggregations across products and transactions.</p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] text-white px-4 py-2.5 text-xs font-semibold"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </button>
      </div>

      {data && (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-900 mb-3">Transactions Volume by Type (₹)</h2>
            <SimpleBarChart
              data={data.txnsByType.map((t) => ({
                label: t._id.replace(/_/g, " "),
                amount: Math.round(t.totalMinor / 100),
              }))}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900 mb-3">Loan Portfolio Breakdown</h3>
              <div className="space-y-2 text-xs">
                {data.loanStats.map((l) => (
                  <div key={l._id} className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="font-medium text-slate-700">
                      {l._id} ({l.count})
                    </span>
                    <span className="font-bold">{formatINR(l.principalMinor, true)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="font-bold text-slate-900 mb-3">Wallet Pool Summary</h3>
              <div className="space-y-2 text-xs">
                {data.walletStats.map((w) => (
                  <div key={w._id} className="flex justify-between py-1.5 border-b border-slate-100">
                    <span className="font-medium text-slate-700">
                      {w._id} Wallets ({w.count})
                    </span>
                    <span className="font-bold">{formatINR(w.totalMinor, true)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

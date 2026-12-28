import React from "react";
import { Landmark, ShieldCheck } from "lucide-react";

export function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F5F8FF] p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/80 bg-white shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] px-6 py-6 text-white">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-white/15 flex items-center justify-center">
              <Landmark className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">BankingPro</h1>
              <p className="text-xs text-blue-100">Enterprise Financial Management System</p>
            </div>
          </div>
          <div className="mt-4 pt-4 border-t border-white/15">
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="text-xs text-blue-100 mt-0.5">{subtitle}</p>
          </div>
        </div>
        <div className="p-6">{children}</div>
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-[#2563EB]" />
          <span>Protected by Role-Based Access & Double-Entry Ledger Controls</span>
        </div>
      </div>
    </div>
  );
}

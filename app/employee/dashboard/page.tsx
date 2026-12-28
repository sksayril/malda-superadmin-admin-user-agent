"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Briefcase, ShieldCheck } from "lucide-react";
import { getModulesForScope } from "@/lib/employee-modules";
import type { EmployeeProfile } from "@/components/layout/EmployeeShell";

export default function EmployeeDashboardPage() {
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [branchName, setBranchName] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/employee/me")
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data?.employee) {
          setProfile(res.data.employee);
          setBranchName(res.data.branch?.name || null);
        }
      });
  }, []);

  const scope = profile?.employeeScope || "BRANCH_ADMIN";
  const allowedModules = getModulesForScope(scope).filter((m) =>
    profile?.permissions?.includes(m.key)
  );

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-2xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
            <Briefcase className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Welcome, {profile?.name || "Employee"}</h1>
            <p className="text-xs text-slate-500">
              {profile?.businessId} • {profile?.roleName} ({profile?.department}) •{" "}
              {scope === "SUPER_ADMIN" ? "Super Admin Scope (Global)" : `Branch Scope (${branchName || "Assigned"})`}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="h-4 w-4" />
          {allowedModules.length} Permitted Modules
        </span>
      </div>

      <div>
        <h2 className="text-base font-bold text-slate-900 mb-3">Your Assigned Dashboard Modules</h2>
        {allowedModules.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No dashboard modules have been assigned to your account yet. Contact your administrator.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {allowedModules.map((mod) => (
              <Link
                key={mod.key}
                href={`/employee/${mod.slug}`}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#2563EB] hover:shadow-md transition flex items-center justify-between"
              >
                <div>
                  <p className="font-bold text-slate-900">{mod.label}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {scope === "SUPER_ADMIN" ? "Super Admin Feature" : "Branch Feature"}
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-[#2563EB]" />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

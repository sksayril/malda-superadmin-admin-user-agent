"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Briefcase, KeyRound, Landmark, LayoutDashboard, LogOut, Menu, X } from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import { getModulesForScope } from "@/lib/employee-modules";
import { useToast } from "@/components/ui/ToastProvider";

export interface EmployeeProfile {
  businessId: string;
  name: string;
  email: string;
  roleName: string;
  department: string;
  employeeScope: "SUPER_ADMIN" | "BRANCH_ADMIN";
  permissions: string[];
}

export function EmployeeShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [branchName, setBranchName] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/employee/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.success && res.data?.employee) {
          setProfile(res.data.employee);
          setBranchName(res.data.branch?.name || null);
        }
      })
      .catch(() => {});
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast({ title: "Signed out", type: "info" });
    router.push("/auth/login?role=EMPLOYEE");
  }

  const scope = profile?.employeeScope || "BRANCH_ADMIN";
  const allowedModules = getModulesForScope(scope).filter((m) =>
    profile?.permissions?.includes(m.key)
  );

  return (
    <div className="h-screen overflow-hidden flex bg-[#F5F8FF] text-[#0F172A]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 h-screen w-64 flex flex-col bg-white border-r border-slate-200/80 shadow-sm transition-transform lg:static shrink-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="bg-gradient-to-r from-[#1E1B4B] via-[#312E81] to-[#2563EB] px-4 py-4 text-white">
          <div className="flex items-center justify-between">
            <Link href="/employee/dashboard" className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-white/15 flex items-center justify-center">
                <Landmark className="h-5 w-5" />
              </div>
              <div>
                <p className="text-base font-bold leading-tight">BankingPro</p>
                <p className="text-[10px] text-blue-100">Employee Workspace</p>
              </div>
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden rounded-lg p-1 text-white/80"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mt-3 rounded-xl bg-white/15 px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold">
            <Briefcase className="h-3.5 w-3.5 text-amber-300" />
            <span>
              {scope === "SUPER_ADMIN" ? "Super Admin Staff" : branchName || "Branch Staff"}
            </span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          <Link
            href="/employee/dashboard"
            onClick={() => setSidebarOpen(false)}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition",
              pathname === "/employee/dashboard"
                ? "bg-[#2563EB] text-white shadow-sm"
                : "text-slate-600 hover:bg-blue-50 hover:text-[#2563EB]"
            )}
          >
            <LayoutDashboard className="h-4 w-4" />
            <span>My Dashboard</span>
          </Link>

          {allowedModules.map((mod) => {
            const href = `/employee/${mod.slug}`;
            const isActive = pathname === href;
            return (
              <Link
                key={mod.key}
                href={href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition",
                  isActive
                    ? "bg-[#2563EB] text-white shadow-sm"
                    : "text-slate-600 hover:bg-blue-50 hover:text-[#2563EB]"
                )}
              >
                <span className="h-2 w-2 rounded-full bg-current opacity-60" />
                <span className="truncate">{mod.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 space-y-1">
          <Link
            href="/auth/change-password"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            <KeyRound className="h-4 w-4" />
            Change Password
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="text-xs text-slate-500">
            Role: <span className="font-semibold text-slate-800">{profile?.roleName || "Employee"}</span> • ID:{" "}
            <span className="font-semibold text-[#2563EB]">{profile?.businessId || "—"}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center">
              {getInitials(profile?.name || "EM")}
            </div>
            <div className="hidden sm:block text-left">
              <p className="text-xs font-semibold text-slate-900">{profile?.name || "Employee"}</p>
              <p className="text-[11px] text-slate-500">{profile?.email}</p>
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}

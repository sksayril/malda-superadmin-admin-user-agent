"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Crown,
  FileSearch,
  FileText,
  KeyRound,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquareWarning,
  PiggyBank,
  Search,
  Settings,
  ShieldCheck,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";
import { useToast } from "@/components/ui/ToastProvider";

export interface SubNavItem {
  label: string;
  href: string;
  badgeKey?: "branchApprovals" | "adminApprovals";
}

export interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  children?: SubNavItem[];
}

export const SUPER_ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/super-admin/dashboard", icon: LayoutDashboard },
  {
    label: "Branch Management",
    href: "/super-admin/branches",
    icon: Building2,
    children: [
      { label: "All Branches", href: "/super-admin/branches" },
      { label: "Create Branch", href: "/super-admin/branches?action=create" },
      { label: "Branch Approvals", href: "/super-admin/branches?tab=approvals", badgeKey: "branchApprovals" },
    ],
  },
  {
    label: "Admin Management",
    href: "/super-admin/admins",
    icon: UserCog,
    children: [
      { label: "All Admins", href: "/super-admin/admins" },
      { label: "Create Admin", href: "/super-admin/admins?action=create" },
      { label: "Admin Approvals", href: "/super-admin/admins?tab=approvals", badgeKey: "adminApprovals" },
    ],
  },
  { label: "Employee Management", href: "/super-admin/employees", icon: Users },
  { label: "Agent Management", href: "/super-admin/agents", icon: UserCheck },
  { label: "Agent Levels & Commission", href: "/super-admin/agent-levels", icon: Award },
  { label: "Customer / Members", href: "/super-admin/customers", icon: Users },
  { label: "Query Account", href: "/super-admin/query-account", icon: FileSearch },
  { label: "Membership", href: "/super-admin/membership", icon: Award },
  { label: "Loan Management", href: "/super-admin/loans", icon: Landmark },
  { label: "Fixed Deposit (FD)", href: "/super-admin/fd", icon: Lock },
  { label: "Recurring Deposit (RD)", href: "/super-admin/rd", icon: PiggyBank },
  { label: "Wallet Management", href: "/super-admin/wallets", icon: Wallet },
  { label: "Transactions", href: "/super-admin/transactions", icon: ArrowLeftRight },
  { label: "Accounting & Ledger", href: "/super-admin/accounting", icon: BookOpen },
  { label: "Approval Management", href: "/super-admin/approvals", icon: CheckSquare },
  { label: "Reports & Analytics", href: "/super-admin/reports", icon: BarChart3 },
  { label: "KYC & Compliance", href: "/super-admin/kyc", icon: ShieldCheck },
  { label: "Complaint Management", href: "/super-admin/complaints", icon: MessageSquareWarning },
  { label: "Audit Logs", href: "/super-admin/audit-logs", icon: FileText },
  { label: "System Settings", href: "/super-admin/system-settings", icon: Settings },
];

export const BRANCH_ADMIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
  { label: "Employee Management", href: "/admin/employees", icon: Users },
  { label: "Employee Roles", href: "/admin/employee-roles", icon: ShieldCheck },
  {
    label: "Member Management",
    href: "/admin/members",
    icon: Users,
    children: [
      { label: "All Members", href: "/admin/members" },
      { label: "KYC Verification", href: "/admin/kyc" },
    ],
  },
  { label: "Agent Management", href: "/admin/agents", icon: UserCheck },
  { label: "Query Account", href: "/admin/query-account", icon: FileSearch },
  { label: "Label / Level Dist.", href: "/admin/labels", icon: Award },
  { label: "KYC Verification", href: "/admin/kyc", icon: ShieldCheck },
  { label: "Loan Management", href: "/admin/loans", icon: Landmark },
  { label: "Fixed Deposit (FD)", href: "/admin/fd", icon: Lock },
  { label: "Recurring Deposit (RD)", href: "/admin/rd", icon: PiggyBank },
  { label: "Wallet Management", href: "/admin/wallet", icon: Wallet },
  { label: "Transactions", href: "/admin/transactions", icon: ArrowLeftRight },
  { label: "Approval Management", href: "/admin/approvals", icon: CheckSquare },
  { label: "Reports & Analytics", href: "/admin/reports", icon: BarChart3 },
  { label: "PIN Management", href: "/admin/pin-management", icon: KeyRound },
  { label: "System Settings", href: "/admin/settings", icon: Settings },
  { label: "System Logs", href: "/admin/system-logs", icon: FileText },
];

interface AppShellProps {
  panelType: "SUPER_ADMIN" | "BRANCH_ADMIN";
  children: React.ReactNode;
}

export function AppShell({ panelType, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [expandedMenus, setExpandedMenus] = useState<Record<string, boolean>>({
    "Branch Management": pathname.startsWith("/super-admin/branches"),
    "Admin Management": pathname.startsWith("/super-admin/admins"),
    "Member Management": pathname.startsWith("/admin/members") || pathname.startsWith("/admin/kyc"),
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userInfo, setUserInfo] = useState<{
    name: string;
    email: string;
    role: string;
    branchName?: string;
    branchCode?: string;
  } | null>(null);
  const [notifications, setNotifications] = useState<Array<{ _id: string; title: string; message: string }>>([]);

  const navItems = panelType === "SUPER_ADMIN" ? SUPER_ADMIN_NAV : BRANCH_ADMIN_NAV;

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (res?.success && res.data?.user) {
          setUserInfo({
            name: res.data.user.name,
            email: res.data.user.email,
            role: res.data.user.role,
            branchName: res.data.branch?.name,
            branchCode: res.data.branch?.code,
          });
          setNotifications(res.data.notifications || []);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        const el = document.getElementById("bp-global-search");
        el?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    toast({ title: "Signed out", description: "Your session has been revoked.", type: "info" });
    router.push("/auth/login");
  }

  const filteredNav = searchQuery.trim()
    ? navItems.filter((item) => item.label.toLowerCase().includes(searchQuery.toLowerCase()))
    : navItems;

  const activeLabel =
    navItems.find((item) => pathname.startsWith(item.href))?.label || "Dashboard";

  return (
    <div className="h-screen overflow-hidden flex bg-[#F5F8FF] text-[#0F172A]">
      {/* Mobile Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 h-screen flex flex-col bg-white border-r border-slate-200/80 shadow-sm transition-all duration-200 lg:static shrink-0",
          collapsed ? "w-20" : "w-64",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        {/* Brand Header */}
        <div className="bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] px-4 py-4 text-white">
          <div className="flex items-center justify-between">
            <Link
              href={panelType === "SUPER_ADMIN" ? "/super-admin/dashboard" : "/admin/dashboard"}
              className="flex items-center gap-2.5 min-w-0"
            >
              <div className="h-9 w-9 rounded-xl bg-white/15 backdrop-blur flex items-center justify-center shrink-0">
                <Landmark className="h-5 w-5 text-white" />
              </div>
              {!collapsed && (
                <div className="min-w-0">
                  <p className="text-base font-bold leading-tight tracking-tight">BankingPro</p>
                  <p className="text-[10px] text-blue-100 truncate">Financial Management System</p>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden rounded-lg p-1 text-white/80 hover:bg-white/15"
              aria-label="Close sidebar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {!collapsed && (
            <div className="mt-3 rounded-xl bg-white/15 px-3 py-1.5 flex items-center justify-center gap-1.5 text-xs font-semibold">
              <Crown className="h-3.5 w-3.5 text-amber-300" />
              <span>{panelType === "SUPER_ADMIN" ? "Super Admin" : userInfo?.branchName || "Branch Admin"}</span>
            </div>
          )}
        </div>

        {/* Navigation List */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
          {filteredNav.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const hasChildren = Boolean(item.children && item.children.length > 0);
            const isExpanded = expandedMenus[item.label] || isActive;

            if (hasChildren && !collapsed) {
              return (
                <div key={item.href} className="space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedMenus((prev) => ({ ...prev, [item.label]: !isExpanded }))
                    }
                    className={cn(
                      "w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all",
                      isActive
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-600 hover:bg-blue-50/70 hover:text-[#2563EB]"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-white" : "text-slate-500")} />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="relative ml-5 pl-4 border-l border-dashed border-blue-200 space-y-1 py-1">
                      {item.children!.map((sub) => (
                        <Link
                          key={sub.href}
                          href={sub.href}
                          onClick={() => setSidebarOpen(false)}
                          className={cn(
                            "relative flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition",
                            pathname === sub.href
                              ? "bg-blue-50 text-[#2563EB] font-semibold"
                              : "text-slate-600 hover:bg-slate-50 hover:text-[#2563EB]"
                          )}
                        >
                          <span className="absolute -left-[21px] top-1/2 -translate-y-1/2 h-2 w-2 rounded-full bg-[#2563EB]" />
                          <span>{sub.label}</span>
                          {(sub.badgeKey === "branchApprovals" || sub.badgeKey === "adminApprovals") && (
                            <span className="rounded-full bg-rose-500 text-white px-1.5 py-0.5 text-[10px] font-bold leading-none">
                              •
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-xl px-3 py-2.5 text-[13px] font-medium transition-all",
                  isActive
                    ? "bg-[#2563EB] text-white shadow-sm"
                    : "text-slate-600 hover:bg-blue-50/70 hover:text-[#2563EB]"
                )}
                title={collapsed ? item.label : undefined}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Icon className={cn("h-4 w-4 shrink-0", isActive ? "text-white" : "text-slate-500")} />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </div>
                {!collapsed && (
                  <ChevronRight className={cn("h-3.5 w-3.5 shrink-0 opacity-60", isActive && "opacity-100")} />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Bottom Blue Wave Accent */}
        <div className="h-10 bg-gradient-to-t from-[#2563EB] via-[#3B82F6]/30 to-transparent pointer-events-none" />
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Search */}
            <div className="relative max-w-md w-full hidden sm:block">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                id="bp-global-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search modules, branch, admin, member..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-16 py-2 text-xs text-slate-700 placeholder:text-slate-400 focus:border-[#2563EB] focus:bg-white focus:outline-none"
              />
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
                Ctrl + K
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-2.5">
            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-xl p-2 text-slate-600 hover:bg-slate-100 transition"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {notifications.length > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-rose-500" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white shadow-xl p-3 z-50">
                  <p className="text-xs font-semibold text-slate-800 pb-2 border-b border-slate-100">
                    Notifications ({notifications.length})
                  </p>
                  <div className="mt-2 space-y-2 max-h-60 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="text-xs text-slate-400 py-3 text-center">No unread notifications</p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n._id} className="rounded-xl bg-slate-50 p-2.5">
                          <p className="text-xs font-semibold text-slate-800">{n.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <Link
              href={panelType === "SUPER_ADMIN" ? "/super-admin/system-settings" : "/admin/settings"}
              className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 transition hidden sm:inline-flex"
              aria-label="Settings"
            >
              <Settings className="h-5 w-5" />
            </Link>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2.5 rounded-xl pl-1.5 pr-2.5 py-1 hover:bg-slate-100 transition"
              >
                <div className="h-9 w-9 rounded-full bg-[#2563EB] text-white text-xs font-bold flex items-center justify-center">
                  {getInitials(userInfo?.name || (panelType === "SUPER_ADMIN" ? "Super Admin" : "Branch Admin"))}
                </div>
                <div className="hidden md:block text-left">
                  <p className="text-xs font-semibold text-slate-900 leading-tight">
                    {userInfo?.name || (panelType === "SUPER_ADMIN" ? "Super Admin" : "Branch Admin")}
                  </p>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {panelType === "SUPER_ADMIN"
                      ? "System Administrator"
                      : userInfo?.branchCode
                        ? `Branch ${userInfo.branchCode}`
                        : "Branch Administrator"}
                  </p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200 bg-white shadow-xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900 truncate">{userInfo?.name || "Admin"}</p>
                    <p className="text-[11px] text-slate-500 truncate">{userInfo?.email}</p>
                  </div>
                  <Link
                    href="/auth/change-password"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <KeyRound className="h-4 w-4 text-slate-400" />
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
              )}
            </div>
          </div>
        </header>

        {/* Breadcrumb Bar */}
        <div className="px-4 lg:px-6 pt-3 flex items-center gap-2 text-xs text-slate-500">
          <span>{panelType === "SUPER_ADMIN" ? "Super Admin" : "Branch Admin"}</span>
          <span>/</span>
          <span className="font-semibold text-[#2563EB]">{activeLabel}</span>
        </div>

        {/* Page Content */}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}

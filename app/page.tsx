import Link from "next/link";
import { ArrowRight, Briefcase, Building2, Crown, Landmark, ShieldCheck, UserCheck, Users } from "lucide-react";

const PORTALS = [
  {
    title: "Super Admin",
    badge: "Global Control",
    description: "Manage all branches, branch admins, double-entry accounting, approvals & global compliance.",
    icon: Crown,
    tone: "bg-blue-50 text-[#2563EB] border-blue-200",
    loginHref: "/auth/login?role=SUPER_ADMIN",
    signupHref: "/auth/signup?role=SUPER_ADMIN",
    signupLabel: "Super Admin Signup",
  },
  {
    title: "Branch Admin",
    badge: "Branch Operations",
    description: "Manage assigned branch employees, roles, members, agents, loans, FD, RD, wallets & PINs.",
    icon: Building2,
    tone: "bg-indigo-50 text-indigo-600 border-indigo-200",
    loginHref: "/auth/login?role=BRANCH_ADMIN",
  },
  {
    title: "Employee Login",
    badge: "Staff Workspace",
    description: "Dedicated employee portal with role-scoped access to assigned Super Admin or Branch features.",
    icon: Briefcase,
    tone: "bg-violet-50 text-violet-600 border-violet-200",
    loginHref: "/auth/login?role=EMPLOYEE",
  },
  {
    title: "Agent Portal",
    badge: "Field Collection",
    description: "Access agent wallet, level targets, commission summary and assigned member collections.",
    icon: UserCheck,
    tone: "bg-emerald-50 text-emerald-600 border-emerald-200",
    loginHref: "/auth/login?role=AGENT",
  },
  {
    title: "Customer / Member",
    badge: "Member Services",
    description: "View account balance, active loans, Fixed Deposits, Recurring Deposits & statements.",
    icon: Users,
    tone: "bg-amber-50 text-amber-600 border-amber-200",
    loginHref: "/auth/login?role=CUSTOMER",
    signupHref: "/auth/signup?role=CUSTOMER",
    signupLabel: "Customer Signup",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F5F8FF] flex flex-col">
      {/* Top Header */}
      <header className="bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#2563EB] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="h-12 w-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center">
              <Landmark className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">BankingPro</h1>
              <p className="text-xs text-blue-100">Complete Multi-Branch Financial Management System</p>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-medium">
            <ShieldCheck className="h-4 w-4 text-emerald-300" />
            <span>Role-Isolated Access • Double-Entry Ledger</span>
          </div>
        </div>
      </header>

      {/* Portal Selection Grid */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">Select Your BankingPro Portal</h2>
          <p className="text-sm text-slate-500 mt-2">
            Choose your role below to sign in or register. Every portal enforces server-side role & branch authorization.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PORTALS.map((portal) => {
            const Icon = portal.icon;
            return (
              <div
                key={portal.title}
                className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm hover:shadow-md transition flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className={`h-12 w-12 rounded-xl border flex items-center justify-center ${portal.tone}`}>
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600">
                      {portal.badge}
                    </span>
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{portal.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-500 leading-relaxed">{portal.description}</p>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href={portal.loginHref}
                    className="flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-2.5 text-xs font-semibold shadow-sm transition"
                  >
                    {portal.title} Login
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  {portal.signupHref && (
                    <Link
                      href={portal.signupHref}
                      className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 px-4 py-2.5 text-xs font-semibold transition"
                    >
                      {portal.signupLabel}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}

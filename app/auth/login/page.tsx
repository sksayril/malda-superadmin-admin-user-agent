"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Lock, Mail } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";
import { useToast } from "@/components/ui/ToastProvider";
import { cn } from "@/lib/utils";

const ROLE_TABS = [
  { key: "SUPER_ADMIN", label: "Super Admin", placeholder: "superadmin@bankingpro.com" },
  { key: "BRANCH_ADMIN", label: "Branch Admin", placeholder: "arif@bankingpro.com" },
  { key: "EMPLOYEE", label: "Employee", placeholder: "EMP-1001 or employee@bankingpro.com" },
  { key: "AGENT", label: "Agent", placeholder: "AGT-1001 / Mobile / Email" },
  { key: "CUSTOMER", label: "Customer", placeholder: "karim@example.com" },
] as const;

type PortalRole = (typeof ROLE_TABS)[number]["key"];

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();

  const initialRoleParam = searchParams.get("role")?.toUpperCase();
  const validInitialRole: PortalRole = ROLE_TABS.some((r) => r.key === initialRoleParam)
    ? (initialRoleParam as PortalRole)
    : "SUPER_ADMIN";

  const [selectedRole, setSelectedRole] = useState<PortalRole>(validInitialRole);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const activeTab = ROLE_TABS.find((t) => t.key === selectedRole) || ROLE_TABS[0];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier,
          password,
          rememberMe,
          expectedRole: selectedRole,
          ...(requiresTwoFactor ? { otpCode } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.message || "Authentication failed");
        return;
      }

      if (json.data?.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        setDevOtpHint(json.data.devOtpHint || null);
        toast({ title: "2FA Required", description: "Enter the 6-digit verification code.", type: "info" });
        return;
      }

      toast({ title: "Welcome back", description: `Signed in as ${activeTab.label}.`, type: "success" });
      router.push(json.data.redirectTo || "/super-admin/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title={`${activeTab.label} Login`} subtitle="Select your portal role and sign in securely">
      <div className="mb-4">
        <Link href="/" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#2563EB]">
          <ArrowLeft className="h-3.5 w-3.5" />
          All Portals
        </Link>
      </div>

      {/* 5-Role Portal Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 rounded-xl bg-slate-100 p-1 mb-5">
        {ROLE_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setSelectedRole(tab.key);
              setErrorMsg("");
            }}
            className={cn(
              "rounded-lg py-2 px-1.5 text-[11px] font-semibold transition text-center",
              selectedRole === tab.key
                ? "bg-[#2563EB] text-white shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email or Username</label>
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={activeTab.placeholder}
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-slate-200 pl-9 pr-10 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
            />
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {requiresTwoFactor && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Two-Factor OTP Code {devOtpHint ? `(Dev: ${devOtpHint})` : ""}
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                required
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                placeholder="6-digit OTP"
                className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2.5 text-sm focus:border-[#2563EB] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="flex items-center justify-between text-xs">
          <label className="inline-flex items-center gap-2 text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded border-slate-300 text-[#2563EB]"
            />
            Remember me
          </label>
          <Link href="/auth/forgot-password" className="font-semibold text-[#2563EB] hover:underline">
            Forgot Password?
          </Link>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {requiresTwoFactor ? "Verify & Sign In" : `Login as ${activeTab.label}`}
        </button>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Link
            href="/auth/verify-otp"
            className="text-center rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Sign In with OTP
          </Link>
          {selectedRole === "SUPER_ADMIN" ? (
            <Link
              href="/auth/signup?role=SUPER_ADMIN"
              className="text-center rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Super Admin Signup
            </Link>
          ) : (
            <Link
              href="/auth/signup?role=CUSTOMER"
              className="text-center rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Customer Signup
            </Link>
          )}
        </div>
      </form>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F5F8FF]" />}>
      <LoginFormInner />
    </Suspense>
  );
}

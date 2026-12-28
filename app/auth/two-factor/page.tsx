"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";

export default function TwoFactorPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [msg, setMsg] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/auth/verify-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, otp, purpose: "TWO_FACTOR" }),
    });
    const json = await res.json();
    setMsg(json.message);
  }

  return (
    <AuthCard title="Two-Factor Authentication" subtitle="Enter your 6-digit 2FA verification code">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>Two-factor authentication protects high-privilege banking actions.</span>
        </div>
        {msg && <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-700">{msg}</div>}
        <input
          type="email"
          required
          placeholder="Account email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <input
          type="text"
          required
          maxLength={6}
          placeholder="6-digit 2FA code"
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />
        <button type="submit" className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold">
          Verify 2FA Code
        </button>
        <Link href="/auth/login" className="block text-center text-xs font-semibold text-[#2563EB] hover:underline">
          Back to Login
        </Link>
      </form>
    </AuthCard>
  );
}

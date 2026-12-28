"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";

export default function VerifyOtpPage() {
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp, purpose: "LOGIN" }),
      });
      const json = await res.json();
      setStatus({ ok: res.ok && json.success, msg: json.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title="OTP Verification" subtitle="Verify your 6-digit one-time passcode">
      <form onSubmit={handleSubmit} className="space-y-4">
        {status && (
          <div
            className={`rounded-xl border p-3 text-xs ${
              status.ok ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"
            }`}
          >
            {status.msg}
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">6-Digit OTP</label>
          <input
            type="text"
            required
            maxLength={6}
            value={otp}
            onChange={(e) => setOtp(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm tracking-widest"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          Verify OTP
        </button>
        <Link href="/auth/login" className="block text-center text-xs font-semibold text-[#2563EB] hover:underline">
          Back to Login
        </Link>
      </form>
    </AuthCard>
  );
}

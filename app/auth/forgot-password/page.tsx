"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const json = await res.json();
      setMessage(
        `${json.message}${json.data?.devResetToken ? ` (Dev token: ${json.data.devResetToken})` : ""}`
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthCard title="Forgot Password" subtitle="Request a secure password reset token">
      <form onSubmit={handleSubmit} className="space-y-4">
        {message && (
          <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 text-xs text-blue-800 break-all">
            {message}
          </div>
        )}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1.5">Registered Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@bankingpro.com"
            className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          Send Reset Instructions
        </button>
        <div className="flex justify-between text-xs">
          <Link href="/auth/login" className="text-[#2563EB] font-semibold hover:underline">
            Back to Login
          </Link>
          <Link href="/auth/reset-password" className="text-slate-600 hover:underline">
            Have a token? Reset now
          </Link>
        </div>
      </form>
    </AuthCard>
  );
}

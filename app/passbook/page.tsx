"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import { PassbookSheet, type PassbookData } from "@/components/passbook/PassbookSheet";

function PassbookContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const customerId = searchParams.get("customerId") || "";

  const [data, setData] = useState<PassbookData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qs = customerId ? `?customerId=${encodeURIComponent(customerId)}` : "";
    fetch(`/api/passbook${qs}`)
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) {
          setError(j.message || "Unable to load passbook");
        } else {
          setData(j.data);
        }
      })
      .catch(() => setError("Network error loading passbook"))
      .finally(() => setLoading(false));
  }, [customerId]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#2563EB]" />
          Loading Passbook...
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center p-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-6 max-w-md w-full text-center space-y-3">
          <p className="text-sm font-bold text-rose-600">{error || "Passbook not available"}</p>
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] text-white px-4 py-2 text-xs font-semibold"
          >
            <ArrowLeft className="h-4 w-4" />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8FF] print:bg-white py-6 px-4 print:p-0">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="print:hidden flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
        </div>
        <PassbookSheet data={data} showPrintButton />
      </div>
    </div>
  );
}

export default function PassbookPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center text-sm text-slate-600">
          Loading Passbook...
        </div>
      }
    >
      <PassbookContent />
    </Suspense>
  );
}

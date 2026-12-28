import Link from "next/link";
import { Clock } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";

export default function SessionExpiredPage() {
  return (
    <AuthCard title="Session Expired" subtitle="Your security session has timed out">
      <div className="text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
          <Clock className="h-6 w-6" />
        </div>
        <p className="text-sm text-slate-600">
          For your financial security, inactive sessions expire automatically. Please sign in again to continue.
        </p>
        <Link
          href="/auth/login"
          className="inline-block w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold"
        >
          Sign In Again
        </Link>
      </div>
    </AuthCard>
  );
}

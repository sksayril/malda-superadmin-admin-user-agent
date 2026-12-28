import Link from "next/link";
import { ShieldX } from "lucide-react";
import { AuthCard } from "@/components/auth/AuthCard";

export default function UnauthorizedPage() {
  return (
    <AuthCard title="Unauthorized Access" subtitle="403 — Role or branch permission denied">
      <div className="text-center space-y-4">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
          <ShieldX className="h-6 w-6" />
        </div>
        <p className="text-sm text-slate-600">
          You do not have permission to access this resource or panel. Cross-panel and cross-branch access is strictly enforced on the server.
        </p>
        <Link
          href="/auth/login"
          className="inline-block w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold"
        >
          Return to Login
        </Link>
      </div>
    </AuthCard>
  );
}

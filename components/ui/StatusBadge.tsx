import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<string, { bg: string; dot: string }> = {
  ACTIVE: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  VERIFIED: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  APPROVED: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  POSTED: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  CREDITED: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  MATCHED: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  RESOLVED: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  PAID: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", dot: "bg-emerald-500" },
  INACTIVE: { bg: "bg-amber-50 text-amber-700 border-amber-200/70", dot: "bg-amber-500" },
  PENDING: { bg: "bg-amber-50 text-amber-700 border-amber-200/70", dot: "bg-amber-500" },
  MATURING: { bg: "bg-amber-50 text-amber-700 border-amber-200/70", dot: "bg-amber-500" },
  UNDER_REVIEW: { bg: "bg-blue-50 text-blue-700 border-blue-200/70", dot: "bg-blue-500" },
  IN_PROGRESS: { bg: "bg-blue-50 text-blue-700 border-blue-200/70", dot: "bg-blue-500" },
  OPEN: { bg: "bg-blue-50 text-blue-700 border-blue-200/70", dot: "bg-blue-500" },
  BLOCKED: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", dot: "bg-rose-500" },
  REJECTED: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", dot: "bg-rose-500" },
  OVERDUE: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", dot: "bg-rose-500" },
  LOCKED: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", dot: "bg-rose-500" },
  FAILED: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", dot: "bg-rose-500" },
  CLOSED: { bg: "bg-violet-50 text-violet-700 border-violet-200/70", dot: "bg-violet-500" },
  REVERSED: { bg: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-500" },
  CANCELLED: { bg: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-500" },
};

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const key = status?.toUpperCase() || "PENDING";
  const style = STATUS_STYLES[key] || {
    bg: "bg-slate-100 text-slate-700 border-slate-200",
    dot: "bg-slate-500",
  };
  const label = key
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
        style.bg,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dot)} />
      {label}
    </span>
  );
}

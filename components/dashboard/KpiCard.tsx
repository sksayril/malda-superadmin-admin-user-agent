import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: string;
  trendUp?: boolean;
  icon: LucideIcon;
  tone?: "blue" | "green" | "amber" | "rose" | "violet" | "indigo";
}

const TONE_MAP = {
  blue: "bg-blue-50 text-blue-600",
  green: "bg-emerald-50 text-emerald-600",
  amber: "bg-amber-50 text-amber-600",
  rose: "bg-rose-50 text-rose-600",
  violet: "bg-violet-50 text-violet-600",
  indigo: "bg-indigo-50 text-indigo-600",
};

export function KpiCard({
  title,
  value,
  subtitle,
  trend,
  trendUp = true,
  icon: Icon,
  tone = "blue",
}: KpiCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:shadow-md transition-shadow flex items-center gap-3.5">
      <div className={cn("h-11 w-11 rounded-xl flex items-center justify-center shrink-0", TONE_MAP[tone])}>
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-xl font-bold text-slate-900 tracking-tight truncate">{value}</p>
        <p className="text-xs font-medium text-slate-500 truncate">{title}</p>
        {(trend || subtitle) && (
          <div className="mt-1 flex items-center gap-1.5 text-[11px]">
            {trend && (
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-1.5 py-0.5 font-semibold",
                  trendUp ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                )}
              >
                {trendUp ? "↑" : "↓"} {trend}
              </span>
            )}
            {subtitle && <span className="text-slate-400 truncate">{subtitle}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

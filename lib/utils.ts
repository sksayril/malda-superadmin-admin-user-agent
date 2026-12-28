import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind CSS class names cleanly. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format minor-unit integer (paise) or rupee number as Indian Rupee currency.
 * By default assumes amount is in rupees unless `fromMinorUnits` is true.
 */
export function formatINR(amount: number | string, fromMinorUnits = false): string {
  const num = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(num)) return "₹ 0";
  const value = fromMinorUnits ? num / 100 : num;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

/** Convert rupees to integer minor units (paise) to avoid floating-point drift. */
export function toMinorUnits(rupees: number): number {
  return Math.round(rupees * 100);
}

/** Convert integer minor units (paise) back to rupees. */
export function fromMinorUnits(paise: number): number {
  return Math.round(paise) / 100;
}

/** Format a date in clean enterprise style (e.g., 28 Dec 2026). */
export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Format a date with time (e.g., 28 Dec 2026, 09:42 AM). */
export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

/** Generate a business ID with prefix and zero-padded sequence or random suffix. */
export function generateBusinessId(prefix: string, seq?: number): string {
  if (typeof seq === "number") {
    return `${prefix}-${String(seq).padStart(4, "0")}`;
  }
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${rand}`;
}

/** Compute monthly EMI using standard reducing-balance formula (returns rupees rounded to nearest integer). */
export function calculateEMI(principal: number, annualRatePercent: number, tenureMonths: number): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  if (annualRatePercent <= 0) return Math.round(principal / tenureMonths);
  const r = annualRatePercent / 12 / 100;
  const factor = Math.pow(1 + r, tenureMonths);
  return Math.round((principal * r * factor) / (factor - 1));
}

/** Compute FD maturity amount using quarterly compounding (returns rupees rounded to nearest integer). */
export function calculateFDMaturity(principal: number, annualRatePercent: number, tenureMonths: number): number {
  if (principal <= 0 || tenureMonths <= 0) return principal;
  const years = tenureMonths / 12;
  const n = 4; // quarterly compounding
  const r = annualRatePercent / 100;
  return Math.round(principal * Math.pow(1 + r / n, n * years));
}

/** Compute RD maturity amount using quarterly compounding formula. */
export function calculateRDMaturity(monthlyInstallment: number, annualRatePercent: number, tenureMonths: number): number {
  if (monthlyInstallment <= 0 || tenureMonths <= 0) return 0;
  const r = annualRatePercent / 100;
  const n = 4;
  let total = 0;
  for (let i = 0; i < tenureMonths; i++) {
    const remainingYears = (tenureMonths - i) / 12;
    total += monthlyInstallment * Math.pow(1 + r / n, n * remainingYears);
  }
  return Math.round(total);
}

/** Get initials from a full name. */
export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "BP";
}

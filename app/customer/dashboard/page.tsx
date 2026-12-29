"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  CreditCard,
  Eye,
  EyeOff,
  FileSearch,
  FileText,
  HelpCircle,
  Home,
  KeyRound,
  Landmark,
  LayoutGrid,
  ListChecks,
  Loader2,
  Lock,
  LogOut,
  PiggyBank,
  Plus,
  Printer,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { PassbookSheet, type PassbookData } from "@/components/passbook/PassbookSheet";
import { QueryAccountModule } from "@/components/modules/QueryAccountModule";
import { TransferMoneyModal } from "@/components/modals/TransferMoneyModal";
import { useToast } from "@/components/ui/ToastProvider";
import { calculateEMI, calculateFDMaturity, calculateRDMaturity, cn, formatDate, formatDateTime, formatINR, getInitials } from "@/lib/utils";

interface PublicPlan {
  _id: string;
  name: string;
  entryFeeMinor?: number;
  perShareValueMinor?: number;
  maxShares?: number;
  feeMinor: number;
  validityMonths: number;
}

interface CustomerDashData {
  customer: {
    businessId: string;
    name: string;
    email?: string;
    phone: string;
    kycStatus: string;
    membershipStatus: string;
    branchId?: { name: string; code: string };
  } | null;
  account: { balanceMinor: number; availableBalanceMinor: number } | null;
  wallet: { balanceMinor: number; availableBalanceMinor: number } | null;
  loans: Array<{
    _id: string;
    businessId: string;
    loanType: string;
    repaymentFrequency?: "MONTHLY" | "DAILY";
    principalMinor: number;
    emiMinor: number;
    dailyEmiMinor?: number;
    outstandingMinor: number;
    paidInstallments?: number;
    tenureDays?: number;
    nextDueDate?: string;
    status: string;
  }>;
  fds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    depositAmountMinor: number;
    interestRatePercent?: number;
    tenureMonths?: number;
    maturityAmountMinor: number;
    maturityDate?: string;
    status: string;
  }>;
  rds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    frequency?: "MONTHLY" | "DAILY" | "WEEKLY";
    monthlyInstallmentMinor?: number;
    interestRatePercent?: number;
    tenureMonths?: number;
    paidInstallments?: number;
    totalDepositedMinor: number;
    maturityAmountMinor?: number;
    nextDueDate?: string;
    maturityDate?: string;
    status: string;
  }>;
  fdSchemes?: Array<{
    _id: string;
    businessId: string;
    name: string;
    minDepositMinor: number;
    maxDepositMinor: number;
    interestRatePercent: number;
    tenureMonths: number;
  }>;
  rdSchemes?: Array<{
    _id: string;
    businessId: string;
    name: string;
    minInstallmentMinor: number;
    maxInstallmentMinor?: number;
    interestRatePercent: number;
    tenureMonths: number;
    frequency: "MONTHLY" | "DAILY" | "WEEKLY";
  }>;
  dailyDeposits?: Array<{
    _id: string;
    businessId: string;
    planName: string;
    dailyAmountMinor: number;
    tenureDays: number;
    collectedDays: number;
    totalDepositedMinor: number;
    maturityAmountMinor: number;
    nextDueDate?: string;
    status: string;
  }>;
  memberships?: Array<{
    _id: string;
    businessId: string;
    sharesCount: number;
    shareAmountMinor: number;
    entryFeeMinor: number;
    feeMinor: number;
    status: string;
    planId?: { name?: string; perShareValueMinor?: number };
  }>;
  totalSharesCount?: number;
  totalShareAmountMinor?: number;
  transactions: Array<{
    _id: string;
    businessId: string;
    type: string;
    amountMinor: number;
    createdAt: string;
    status: string;
  }>;
}

type TabKey = "HOME" | "ACCOUNTS" | "QUERY" | "TRANSACTIONS" | "MORE";

export default function CustomerDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<CustomerDashData | null>(null);
  const [plans, setPlans] = useState<PublicPlan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [sharesCount, setSharesCount] = useState(1);
  const [paying, setPaying] = useState(false);
  const [addFundOpen, setAddFundOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [fundAmount, setFundAmount] = useState(1000);
  const [addingFund, setAddingFund] = useState(false);
  const [payEmiLoan, setPayEmiLoan] = useState<CustomerDashData["loans"][number] | null>(null);
  const [emiPayMethod, setEmiPayMethod] = useState<"UPI" | "WALLET">("UPI");
  const [emiPin, setEmiPin] = useState("");
  const [payRdAccount, setPayRdAccount] = useState<CustomerDashData["rds"][number] | null>(null);
  const [payDdAccount, setPayDdAccount] = useState<NonNullable<CustomerDashData["dailyDeposits"]>[number] | null>(null);
  const [upiRef, setUpiRef] = useState("");
  const [payingEmi, setPayingEmi] = useState(false);
  const [payingRd, setPayingRd] = useState(false);
  const [payingDd, setPayingDd] = useState(false);
  const [applyDeposit, setApplyDeposit] = useState<{ type: "FD" | "RD"; schemeId: string } | null>(null);
  const [depositAmount, setDepositAmount] = useState(5000);
  const [applyingDeposit, setApplyingDeposit] = useState(false);
  const [requestingMaturityId, setRequestingMaturityId] = useState<string | null>(null);
  const [loanCalcOpen, setLoanCalcOpen] = useState(false);
  const [applyingLoan, setApplyingLoan] = useState(false);
  const [loanCalcForm, setLoanCalcForm] = useState({
    loanType: "Personal",
    repaymentFrequency: "MONTHLY" as "MONTHLY" | "DAILY",
    principalAmount: 25000,
    interestRatePercent: 12,
    tenureMonths: 12,
    tenureDays: 100,
    purpose: "",
  });
  const [passbookData, setPassbookData] = useState<PassbookData | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("HOME");
  const [showBalance, setShowBalance] = useState(true);
  const [endOfTodayMs, setEndOfTodayMs] = useState<number | null>(null);

  const loadDash = useCallback(async () => {
    const [res, pbRes] = await Promise.all([
      fetch("/api/customer/dashboard"),
      fetch("/api/passbook"),
    ]);
    const j = await res.json();
    const pbJson = await pbRes.json();
    if (j.success) setData(j.data);
    if (pbJson.success) setPassbookData(pbJson.data);
  }, []);

  useEffect(() => {
    const t = new Date();
    t.setHours(23, 59, 59, 999);
    Promise.resolve().then(() => setEndOfTodayMs(t.getTime()));
    void Promise.resolve().then(() => loadDash());
    fetch("/api/public/membership-plans")
      .then((r) => r.json())
      .then((j) => {
        if (j.success) {
          setPlans(j.data.plans || []);
          if (j.data.plans?.[0]?._id) setSelectedPlanId(j.data.plans[0]._id);
        }
      });
  }, [loadDash]);

  async function handlePayMembership(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlanId) return;
    setPaying(true);
    try {
      const res = await fetch("/api/customer/pay-membership", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selectedPlanId, sharesCount }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Membership Activated", description: json.message, type: "success" });
      await loadDash();
    } finally {
      setPaying(false);
    }
  }

  async function handleAddFund(e: React.FormEvent) {
    e.preventDefault();
    setAddingFund(true);
    try {
      const res = await fetch("/api/customer/add-fund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: fundAmount }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Funds Added", description: json.message, type: "success" });
      setAddFundOpen(false);
      await loadDash();
    } finally {
      setAddingFund(false);
    }
  }

  async function handlePayEmiUpi(e: React.FormEvent) {
    e.preventDefault();
    if (!payEmiLoan) return;
    setPayingEmi(true);
    try {
      const res = await fetch("/api/customer/pay-emi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          loanId: payEmiLoan._id,
          paymentMethod: emiPayMethod,
          upiReference: emiPayMethod === "UPI" ? upiRef || undefined : undefined,
          pin: emiPayMethod === "WALLET" ? emiPin : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "EMI Paid", description: json.message, type: "success" });
      setPayEmiLoan(null);
      setUpiRef("");
      setEmiPin("");
      await loadDash();
    } finally {
      setPayingEmi(false);
    }
  }

  async function handlePayRdUpi(e: React.FormEvent) {
    e.preventDefault();
    if (!payRdAccount) return;
    setPayingRd(true);
    try {
      const res = await fetch("/api/customer/pay-rd", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rdId: payRdAccount._id, upiReference: upiRef || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "RD Installment Paid", description: json.message, type: "success" });
      setPayRdAccount(null);
      setUpiRef("");
      await loadDash();
    } finally {
      setPayingRd(false);
    }
  }

  async function handlePayDdUpi(e: React.FormEvent) {
    e.preventDefault();
    if (!payDdAccount) return;
    setPayingDd(true);
    try {
      const res = await fetch("/api/customer/pay-daily-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dailyDepositId: payDdAccount._id, upiReference: upiRef || undefined }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Payment failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Daily Deposit Credited", description: json.message, type: "success" });
      setPayDdAccount(null);
      setUpiRef("");
      await loadDash();
    } finally {
      setPayingDd(false);
    }
  }

  async function handleApplyDeposit(e: React.FormEvent) {
    e.preventDefault();
    if (!applyDeposit) return;
    setApplyingDeposit(true);
    try {
      const res = await fetch("/api/customer/apply-deposit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          depositType: applyDeposit.type,
          schemeId: applyDeposit.schemeId,
          amount: depositAmount,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Application failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Deposit Submitted", description: json.message, type: "success" });
      setApplyDeposit(null);
      await loadDash();
    } finally {
      setApplyingDeposit(false);
    }
  }

  async function handleRequestMaturity(depositType: "FD" | "RD" | "DAILY_DEPOSIT", depositId: string) {
    setRequestingMaturityId(depositId);
    try {
      const res = await fetch("/api/customer/request-maturity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ depositType, depositId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Request failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Maturity Requested", description: json.message, type: "success" });
      await loadDash();
    } finally {
      setRequestingMaturityId(null);
    }
  }

  async function handleApplyCustomLoan(e: React.FormEvent) {
    e.preventDefault();
    setApplyingLoan(true);
    try {
      const res = await fetch("/api/customer/apply-loan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loanCalcForm),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Application failed", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Loan Applied", description: json.message, type: "success" });
      setLoanCalcOpen(false);
      setLoanCalcForm((prev) => ({ ...prev, purpose: "" }));
      await loadDash();
    } finally {
      setApplyingLoan(false);
    }
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/auth/login?role=CUSTOMER");
  }

  const customer = data?.customer;
  const balanceMinor = data?.account?.balanceMinor || 0;

  if (data && customer && customer.membershipStatus !== "ACTIVE") {
    const activePlan = plans.find((p) => p._id === selectedPlanId);
    const entryMinor = activePlan ? activePlan.entryFeeMinor ?? activePlan.feeMinor : 0;
    const shareMinor = activePlan?.perShareValueMinor ?? 0;
    const maxShares = activePlan?.maxShares ?? 10;
    const totalPayableMinor = entryMinor + sharesCount * shareMinor;

    return (
      <div className="min-h-screen bg-[#F5F8FF] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white shadow-xl overflow-hidden">
          <div className="bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] p-6 text-white flex items-center justify-between">
            <div>
              <p className="text-xs text-blue-100">Welcome, {customer.name}</p>
              <h1 className="text-lg font-bold">Activate Your Membership</h1>
              <p className="text-[11px] text-blue-100 mt-0.5">{customer.businessId} • KYC Approved</p>
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-semibold"
            >
              Logout
            </button>
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
          <form onSubmit={handlePayMembership} className="p-6 space-y-4">
            <p className="text-xs text-slate-600">
              Select a Super Admin Membership Plan and number of shares to pay your entry fee and unlock your Customer Dashboard.
            </p>
            <div className="space-y-2 max-h-52 overflow-y-auto">
              {plans.map((p) => {
                const pEntry = p.entryFeeMinor ?? p.feeMinor ?? 0;
                const pShare = p.perShareValueMinor ?? 0;
                const pMax = p.maxShares ?? 10;
                return (
                  <button
                    key={p._id}
                    type="button"
                    onClick={() => {
                      setSelectedPlanId(p._id);
                      setSharesCount(1);
                    }}
                    className={cn(
                      "w-full text-left rounded-xl border p-3 transition",
                      selectedPlanId === p._id ? "border-[#2563EB] bg-blue-50/70" : "border-slate-200"
                    )}
                  >
                    <div className="flex justify-between text-xs font-bold text-slate-900">
                      <span className="flex items-center gap-1.5">
                        <Award className="h-3.5 w-3.5 text-[#2563EB]" />
                        {p.name}
                      </span>
                      <span>{p.validityMonths}M</span>
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-slate-600">
                      <span>Entry: {formatINR(pEntry, true)}</span>
                      <span>Share: {formatINR(pShare, true)}</span>
                      <span>Max: {pMax}</span>
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  </button>
                );
              })}
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            {activePlan && (
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Number of Shares (1 to {maxShares})
                </label>
                <input
                  type="number"
                  min={1}
                  max={maxShares}
                  value={sharesCount}
                  onChange={(e) => setSharesCount(Math.min(maxShares, Math.max(1, Number(e.target.value))))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 space-y-1">
                  <div className="flex justify-between">
                    <span>Entry Fee:</span>
                    <span className="font-semibold">{formatINR(entryMinor, true)}</span>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  <div className="flex justify-between">
                    <span>Shares ({sharesCount} × {formatINR(shareMinor, true)}):</span>
                    <span className="font-semibold">{formatINR(sharesCount * shareMinor, true)}</span>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  <div className="flex justify-between border-t border-emerald-200 pt-1 font-bold text-sm">
                    <span>Total Payable:</span>
                    <span>{formatINR(totalPayableMinor, true)}</span>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            )}
            <button
              type="submit"
              disabled={paying || !selectedPlanId}
              className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {paying ? "Processing..." : `Pay ${formatINR(totalPayableMinor, true)} & Open Dashboard`}
            </button>
          </form>
          {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
        {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F8FF] pb-20 md:pb-8 flex flex-col">
      {/* Desktop Top Navigation */}
      <header className="hidden md:flex bg-gradient-to-r from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-6 py-4 items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
            <Landmark className="h-5 w-5" />
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
          <div>
            <p className="font-bold text-base leading-tight tracking-tight">BankingPro • Personal Banking</p>
            <p className="text-[11px] text-blue-100">{customer?.branchId?.name || "Member Services"}</p>
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
          {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>

        <nav className="flex items-center gap-1.5">
          {(
            [
              { key: "HOME", label: "Home" },
              { key: "ACCOUNTS", label: "Accounts & Loans" },
              { key: "QUERY", label: "Query Account" },
              { key: "TRANSACTIONS", label: "Passbook" },
              { key: "MORE", label: "Profile & More" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={cn(
                "rounded-xl px-3.5 py-2 text-xs font-semibold transition",
                activeTab === t.key ? "bg-white text-[#1D4ED8] shadow-sm" : "text-blue-100 hover:bg-white/10"
              )}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 border border-white/20 px-3.5 py-2 text-xs font-semibold hover:bg-white/25"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </header>

      {/* Banking Hero Header + Balance Card */}
      <div className="md:max-w-5xl md:mx-auto md:w-full md:mt-6">
        <div className="bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-4 sm:px-6 pt-5 pb-7 rounded-b-3xl md:rounded-3xl shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-white text-[#1D4ED8] font-bold text-sm flex items-center justify-center shadow">
                {getInitials(customer?.name || "Member")}
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              <div>
                <p className="font-bold text-base leading-tight">Hi, {customer?.name || "Member"}</p>
                <p className="text-[11px] text-blue-100">
                  Member ID: {customer?.businessId || "MEM-100245"} • {customer?.branchId?.code || "BR-001"} •{" "}
                  <span className="font-bold text-white">Shares: {data?.totalSharesCount ?? 0}</span>
                </p>
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            <button
              type="button"
              onClick={() => setActiveTab("MORE")}
              className="h-9 w-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
            </button>
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>

          {/* Total Balance Card */}
          <div className="mt-4 rounded-2xl bg-white/15 backdrop-blur border border-white/20 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-blue-100 font-semibold">Available Savings Balance</p>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums mt-0.5">
                {showBalance ? formatINR(balanceMinor, true) : "₹ ••••••"}
              </p>
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            <button
              type="button"
              onClick={() => setShowBalance((s) => !s)}
              className="rounded-xl bg-white/15 border border-white/20 p-2.5 hover:bg-white/25 transition"
              aria-label="Toggle balance visibility"
            >
              {showBalance ? <Eye className="h-5 w-5" /> : <EyeOff className="h-5 w-5" />}
            </button>
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>

          {/* 3 Primary Quick Action Tiles */}
          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setAddFundOpen(true)}
              className="rounded-2xl bg-white text-slate-800 py-3 px-2 flex flex-col items-center gap-1.5 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <Plus className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Add Money</span>
            </button>
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="rounded-2xl bg-white text-slate-800 py-3 px-2 flex flex-col items-center gap-1.5 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-blue-100 text-[#2563EB] flex items-center justify-center">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Transfer My Money</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("TRANSACTIONS")}
              className="rounded-2xl bg-white text-slate-800 py-3 px-2 flex flex-col items-center gap-1.5 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                <BookOpen className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Passbook</span>
            </button>
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
          {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
        {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>

      {/* Main Content Area */}
      <main className="max-w-5xl w-full mx-auto px-4 pt-5 space-y-5 flex-1">
        {activeTab === "HOME" && (
          <>
            {/* 3x2 Service Grid (Mobile App Style + Responsive Web) */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Deposit (FD/RD)", icon: Building2, tone: "bg-blue-50 text-[#2563EB]", tab: "ACCOUNTS" as TabKey },
                { label: "Loan", icon: Landmark, tone: "bg-amber-50 text-amber-600", tab: "ACCOUNTS" as TabKey },
                { label: "Query Account", icon: FileSearch, tone: "bg-indigo-50 text-indigo-600", tab: "QUERY" as TabKey },
                { label: "Statements", icon: FileText, tone: "bg-emerald-50 text-emerald-600", tab: "TRANSACTIONS" as TabKey },
                { label: "My Requests", icon: ListChecks, tone: "bg-violet-50 text-violet-600", tab: "MORE" as TabKey },
                { label: "Support", icon: HelpCircle, tone: "bg-orange-50 text-orange-600", tab: "MORE" as TabKey },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setActiveTab(item.tab)}
                    className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm hover:border-[#2563EB] transition flex flex-col items-center justify-center gap-2 text-center"
                  >
                    <span className={cn("h-10 w-10 rounded-xl flex items-center justify-center", item.tone)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-[11px] sm:text-xs font-semibold text-slate-800">{item.label}</span>
                  </button>
                );
              })}
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>

            {/* EMI Due & Next EMI Due Card on Customer Home */}
            {(data?.loans || []).filter((l) => l.status === "ACTIVE" || l.status === "PENDING").length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2.5">
                <h2 className="text-sm font-bold text-slate-900">My Loan & EMI Due</h2>
                {(data?.loans || [])
                  .filter((l) => l.status === "ACTIVE" || l.status === "PENDING")
                  .map((l) => {
                    const isDueToday =
                      l.status === "ACTIVE" &&
                      (!l.nextDueDate || (endOfTodayMs !== null && new Date(l.nextDueDate).getTime() <= endOfTodayMs));
                    const emiAmt = l.dailyEmiMinor || l.emiMinor;
                    return (
                      <div
                        key={l._id}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {l.businessId} • {l.loanType}
                          </p>
                          <p className="text-slate-600 mt-0.5">
                            {l.status === "PENDING" ? (
                              <span className="text-amber-700 font-semibold">Pending Admin Approval</span>
                            ) : isDueToday ? (
                              <span className="text-rose-600 font-bold">
                                EMI Due Today: {formatINR(emiAmt, true)}
                              </span>
                            ) : (
                              <span className="text-[#2563EB] font-semibold">
                                Next EMI Due ({l.nextDueDate ? new Date(l.nextDueDate).toLocaleDateString("en-IN") : "Tomorrow"}):{" "}
                                {formatINR(emiAmt, true)}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Pending Balance: {formatINR(l.outstandingMinor, true)}
                          </p>
                          {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={l.status} />
                          {l.status === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => setPayEmiLoan(l)}
                              className="rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                            >
                              Pay EMI
                            </button>
                          )}
                          {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                        {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                    );
                  })}
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            )}

            {/* Summary Preview on Home */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-slate-900">Recent Activity</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("TRANSACTIONS")}
                  className="text-xs font-semibold text-[#2563EB]"
                >
                  View All
                </button>
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              <div className="space-y-2 text-xs">
                {(data?.transactions || []).slice(0, 4).map((t) => (
                  <div key={t._id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="font-semibold text-slate-900">{t.type.replace(/_/g, " ")}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(t.createdAt)}</p>
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                    <span className="font-bold text-slate-900">{formatINR(t.amountMinor, true)}</span>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                ))}
                {(!data?.transactions || data.transactions.length === 0) && (
                  <p className="text-slate-400 py-4 text-center">No transactions yet.</p>
                )}
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
          </>
        )}

        {activeTab === "ACCOUNTS" && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Landmark className="h-4 w-4 text-[#2563EB]" /> Active Loans
                </p>
                <p className="text-xl font-bold mt-1">{data?.loans?.length || 0}</p>
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Lock className="h-4 w-4 text-emerald-600" /> Fixed Deposits
                </p>
                <p className="text-xl font-bold mt-1">{data?.fds?.length || 0}</p>
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <PiggyBank className="h-4 w-4 text-violet-600" /> Recurring Deposits
                </p>
                <p className="text-xl font-bold mt-1">{data?.rds?.length || 0}</p>
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 pb-1">
                <h3 className="font-bold text-slate-900 text-sm">Loans &amp; Deposits</h3>
                <button
                  type="button"
                  onClick={() => setLoanCalcOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-3 py-1.5 text-[11px] font-semibold shadow-sm"
                >
                  <Landmark className="h-3.5 w-3.5" />
                  Loan Calculator &amp; Apply
                </button>
              </div>
              {(data?.loans || []).map((l) => (
                <div key={l._id} className="flex items-center justify-between py-2 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {l.businessId} ({l.loanType})
                    </p>
                    <p className="text-slate-500">
                      {l.repaymentFrequency === "DAILY"
                        ? `Daily EMI: ${formatINR(l.dailyEmiMinor || l.emiMinor, true)}/day • Paid: ${l.paidInstallments || 0}/${l.tenureDays || "—"}d`
                        : `Monthly EMI: ${formatINR(l.emiMinor || 0, true)}`}
                    </p>
                    <p className="text-slate-400">Pending Outstanding: {formatINR(l.outstandingMinor, true)}</p>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={l.status} />
                    <Link
                      href={`/policy?type=LOAN&id=${l._id}`}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 text-[11px] font-semibold"
                    >
                      <Printer className="h-3 w-3" /> Policy
                    </Link>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              ))}
              {(data?.fds || []).map((f) => (
                <div key={f._id} className="flex items-center justify-between py-2.5 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">{f.businessId} ({f.planName})</p>
                    <p className="text-slate-500">
                      Deposit: {formatINR(f.depositAmountMinor, true)}
                      {f.interestRatePercent ? ` • ${f.interestRatePercent}% p.a.` : ""}
                    </p>
                    <p className="text-emerald-700 font-semibold">
                      Maturity: {formatINR(f.maturityAmountMinor, true)}
                      {f.maturityDate ? ` • Matures: ${formatDate(f.maturityDate)}` : ""}
                    </p>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={f.status} />
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/policy?type=FD&id=${f._id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1 text-[11px] font-semibold"
                      >
                        <Printer className="h-3 w-3" /> Policy
                      </Link>
                      {f.status === "ACTIVE" && (
                        <button
                          type="button"
                          disabled={requestingMaturityId === f._id}
                          onClick={() => void handleRequestMaturity("FD", f._id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 px-2.5 py-1 text-[11px] font-semibold disabled:opacity-60"
                        >
                          {requestingMaturityId === f._id && <Loader2 className="h-3 w-3 animate-spin" />}
                          Request Maturity
                        </button>
                      )}
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              ))}
              {(data?.rds || []).map((r) => (
                <div key={r._id} className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {r.businessId} ({r.planName})
                    </p>
                    <p className="text-slate-500">
                      {r.monthlyInstallmentMinor ? `${formatINR(r.monthlyInstallmentMinor, true)}/${r.frequency || "MONTHLY"}` : ""}
                      {` • Paid ${r.paidInstallments || 1}/${r.tenureMonths || "—"} • Deposited: ${formatINR(r.totalDepositedMinor, true)}`}
                    </p>
                    <p className="text-emerald-700 font-semibold">
                      Maturity: {formatINR(r.maturityAmountMinor || r.totalDepositedMinor, true)}
                      {r.nextDueDate ? ` • Next Due: ${formatDate(r.nextDueDate)}` : ""}
                    </p>
                    {r.status === "ACTIVE" && (
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        For Cash payment, please pay your Agent.
                      </p>
                    )}
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={r.status} />
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/policy?type=RD&id=${r._id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 text-[11px] font-semibold"
                      >
                        <Printer className="h-3 w-3" /> Policy
                      </Link>
                      {r.status === "ACTIVE" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setUpiRef("");
                              setPayRdAccount(r);
                            }}
                            className="rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                          >
                            Pay via UPI
                          </button>
                          <button
                            type="button"
                            disabled={requestingMaturityId === r._id}
                            onClick={() => void handleRequestMaturity("RD", r._id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
                          >
                            {requestingMaturityId === r._id && <Loader2 className="h-3 w-3 animate-spin" />}
                            Maturity
                          </button>
                        </>
                      )}
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              ))}
              {(data?.dailyDeposits || []).map((dd) => (
                <div key={dd._id} className="flex items-center justify-between gap-2 py-2.5 border-b border-slate-100">
                  <div>
                    <p className="font-semibold text-slate-900">
                      {dd.businessId} ({dd.planName})
                    </p>
                    <p className="text-slate-500">
                      Daily: {formatINR(dd.dailyAmountMinor, true)}/day • Collected {dd.collectedDays}/{dd.tenureDays} days
                    </p>
                    <p className="text-emerald-700 font-semibold">
                      Collection Fund: {formatINR(dd.totalDepositedMinor, true)}
                      {dd.nextDueDate ? ` • Next Due: ${formatDate(dd.nextDueDate)}` : ""}
                    </p>
                    {dd.status === "ACTIVE" && (
                      <p className="text-[11px] text-amber-700 mt-0.5">
                        For Cash payment, please pay your Agent.
                      </p>
                    )}
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge status={dd.status} />
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/policy?type=DAILY_DEPOSIT&id=${dd._id}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 text-[11px] font-semibold"
                      >
                        <Printer className="h-3 w-3" /> Print Hardcopy
                      </Link>
                      {dd.status === "ACTIVE" && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setUpiRef("");
                              setPayDdAccount(dd);
                            }}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                          >
                            Pay Daily (UPI)
                          </button>
                          <button
                            type="button"
                            disabled={requestingMaturityId === dd._id}
                            onClick={() => void handleRequestMaturity("DAILY_DEPOSIT", dd._id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 px-2 py-1 text-[11px] font-semibold disabled:opacity-60"
                          >
                            {requestingMaturityId === dd._id && <Loader2 className="h-3 w-3 animate-spin" />}
                            Maturity
                          </button>
                        </>
                      )}
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                    {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
              ))}
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>

            {((data?.fdSchemes?.length || 0) > 0 || (data?.rdSchemes?.length || 0) > 0) && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 text-xs">
                <h3 className="font-bold text-slate-900 text-sm">Available FD & RD Plans</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(data?.fdSchemes || []).map((s) => (
                    <div key={s._id} className="rounded-xl border border-blue-100 bg-blue-50/50 p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{s.name} (FD)</p>
                        <p className="text-[#2563EB] font-semibold">
                          {s.interestRatePercent}% p.a. • {s.tenureMonths} Months
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatINR(s.minDepositMinor, true)} – {formatINR(s.maxDepositMinor, true)}
                        </p>
                        {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDepositAmount(s.minDepositMinor / 100);
                          setApplyDeposit({ type: "FD", schemeId: s._id });
                        }}
                        className="rounded-lg bg-[#2563EB] text-white px-3 py-1.5 text-[11px] font-semibold"
                      >
                        Apply FD
                      </button>
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  ))}
                  {(data?.rdSchemes || []).map((s) => (
                    <div key={s._id} className="rounded-xl border border-violet-100 bg-violet-50/50 p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-slate-900">{s.name} (RD)</p>
                        <p className="text-violet-700 font-semibold">
                          {s.interestRatePercent}% p.a. • {s.tenureMonths} {s.frequency}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Min {formatINR(s.minInstallmentMinor, true)} / inst
                        </p>
                        {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                      <button
                        type="button"
                        onClick={() => {
                          setDepositAmount(s.minInstallmentMinor / 100);
                          setApplyDeposit({ type: "RD", schemeId: s._id });
                        }}
                        className="rounded-lg bg-violet-600 text-white px-3 py-1.5 text-[11px] font-semibold"
                      >
                        Apply RD
                      </button>
                      {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                  ))}
                  {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            )}
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
        )}

        {activeTab === "QUERY" && <QueryAccountModule isCustomer />}

        {activeTab === "TRANSACTIONS" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">Member Passbook</h2>
              <Link
                href="/passbook"
                target="_blank"
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white px-3.5 py-2 text-xs font-semibold shadow-sm"
              >
                <Printer className="h-3.5 w-3.5" />
                Open Print / PDF View
              </Link>
              {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            {passbookData ? (
              <PassbookSheet data={passbookData} showPrintButton={false} />
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">
                Loading passbook...
                {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
            )}
            {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
                          ? { ...loanCalcForm, tenureDays: Number(e.target.value) }
                          : { ...loanCalcForm, tenureMonths: Number(e.target.value) }
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Purpose / Remarks (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Shop expansion / Medical / Education"
                  value={loanCalcForm.purpose}
                  onChange={(e) => setLoanCalcForm({ ...loanCalcForm, purpose: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/80 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-600">{isDaily ? "Daily EMI:" : "Monthly EMI:"}</span>
                  <span className="font-extrabold text-[#2563EB] text-sm">{formatINR(calcEmi)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Interest:</span>
                  <span className="font-bold text-slate-800">{formatINR(totalInterest)}</span>
                </div>
                <div className="flex justify-between border-t border-blue-200 pt-1">
                  <span className="font-bold text-slate-800">Total Payable:</span>
                  <span className="font-extrabold text-emerald-700">{formatINR(totalPayable)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={applyingLoan}
                className="w-full rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {applyingLoan && <Loader2 className="h-4 w-4 animate-spin" />}
                {applyingLoan ? "Submitting..." : "Apply Loan for Admin Approval"}
              </button>
            </form>
          );
        })()}
      </Modal>
    </div>
        )}

        {activeTab === "MORE" && (
          <div className="space-y-4 text-xs">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <p className="text-sm font-bold text-slate-900">{customer?.name}</p>
                  <p className="text-slate-500">
                    Member ID: <strong className="text-[#2563EB]">{customer?.businessId}</strong> • {customer?.phone}
                  </p>
                  {/* Loan Calculator & Custom Loan Application Modal */}
      <Modal
        open={loanCalcOpen}
        onClose={() => setLoanCalcOpen(false)}
        title="Loan EMI Calculator & Custom Application"
        subtitle="Calculate EMI, interest & total payable, then apply directly for Branch Admin approval"
      >
        {(() => {
          const isDaily = loanCalcForm.repaymentFrequency === "DAILY";
          const calcEmi = isDaily
            ? Math.ceil(
                (loanCalcForm.principalAmount +
                  Math.round(
                    loanCalcForm.principalAmount *
                      (loanCalcForm.interestRatePercent / 100) *
                      (loanCalcForm.tenureDays / 365)
                  )) /
                  Math.max(1, loanCalcForm.tenureDays)
              )
            : calculateEMI(
                loanCalcForm.principalAmount,
                loanCalcForm.interestRatePercent,
                loanCalcForm.tenureMonths
              );
          const totalPayable = isDaily
            ? calcEmi * Math.max(1, loanCalcForm.tenureDays)
            : calcEmi * Math.max(1, loanCalcForm.tenureMonths);
          const totalInterest = Math.max(0, totalPayable - loanCalcForm.principalAmount);

          return (
            <form onSubmit={handleApplyCustomLoan} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {(["MONTHLY", "DAILY"] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setLoanCalcForm({ ...loanCalcForm, repaymentFrequency: freq })}
                    className={cn(
                      "rounded-xl border py-2 text-xs font-bold transition",
                      loanCalcForm.repaymentFrequency === freq
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-600"
                    )}
                  >
                    {freq === "MONTHLY" ? "Monthly Loan" : "Daily Loan"}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Type</label>
                  <select
                    value={loanCalcForm.loanType}
                    disabled={isDaily}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, loanType: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="Personal">Personal Loan</option>
                    <option value="Business">Business Loan</option>
                    <option value="Gold">Gold Loan</option>
                    <option value="Microfinance">Microfinance</option>
                    <option value="Emergency">Emergency Loan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Loan Amount (₹)</label>
                  <input
                    type="number"
                    required
                    min={500}
                    value={loanCalcForm.principalAmount}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Interest Rate (% p.a.)</label>
                  <input
                    type="number"
                    required
                    step="0.5"
                    min={1}
                    max={36}
                    value={loanCalcForm.interestRatePercent}
                    onChange={(e) => setLoanCalcForm({ ...loanCalcForm, interestRatePercent: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {isDaily ? "Tenure (Days)" : "Tenure (Months)"}
                  </label>
                  <input
                    type="number"
                    required
                    min={isDaily ? 7 : 1}
                    value={isDaily ? loanCalcForm.tenureDays : loanCalcForm.tenureMonths}
                    onChange={(e) =>
                      setLoanCalcForm(
                        isDaily
... [truncated for diff preview]
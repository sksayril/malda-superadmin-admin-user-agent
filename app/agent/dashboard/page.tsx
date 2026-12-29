"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Award,
  Bell,
  Briefcase,
  Coins,
  FileSearch,
  Home,
  IdCard,
  IndianRupee,
  KeyRound,
  Landmark,
  LayoutGrid,
  Loader2,
  Lock,
  LogOut,
  PiggyBank,
  Plus,
  Search,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Modal } from "@/components/ui/Modal";
import { TransferMoneyModal } from "@/components/modals/TransferMoneyModal";
import { QueryAccountModule } from "@/components/modules/QueryAccountModule";
import { useToast } from "@/components/ui/ToastProvider";
import {
  calculateEMI,
  calculateFDMaturity,
  calculateRDMaturity,
  cn,
  formatDate,
  formatDateTime,
  formatINR,
  getInitials,
} from "@/lib/utils";

interface AgentDashData {
  agent: {
    businessId: string;
    name: string;
    email: string;
    phone: string;
    levelName: string;
    commissionRatePercent: number;
    monthlyMemberTarget: number;
    monthlyCollectionTargetMinor: number;
    totalCollectionMinor: number;
    branchId?: { name: string; code: string };
  } | null;
  wallet: { balanceMinor: number; availableBalanceMinor: number; pendingBalanceMinor: number } | null;
  customers: Array<{
    _id: string;
    businessId: string;
    name: string;
    phone: string;
    kycStatus: string;
    status: string;
  }>;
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
    customerId?: { _id: string; name: string; businessId: string; phone?: string };
  }>;
  fds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    depositAmountMinor: number;
    interestRatePercent?: number;
    tenureMonths?: number;
    maturityAmountMinor?: number;
    maturityDate?: string;
    status: string;
    customerId?: { _id: string; name: string; businessId: string };
  }>;
  rds: Array<{
    _id: string;
    businessId: string;
    planName: string;
    frequency?: "MONTHLY" | "DAILY" | "WEEKLY";
    monthlyInstallmentMinor: number;
    interestRatePercent?: number;
    tenureMonths?: number;
    paidInstallments?: number;
    totalDepositedMinor?: number;
    maturityAmountMinor?: number;
    nextDueDate?: string;
    maturityDate?: string;
    status: string;
    customerId?: { _id: string; name: string; businessId: string };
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
  commissions: Array<{ _id: string; businessId: string; amountMinor: number; description: string; createdAt: string }>;
  transactions: Array<{
    _id: string;
    businessId: string;
    type: string;
    amountMinor: number;
    description: string;
    createdAt: string;
    status: string;
  }>;
  requests: Array<{
    _id: string;
    businessId: string;
    approvalType: string;
    entityLabel: string;
    amountMinor?: number;
    status: string;
    createdAt: string;
  }>;
  levels: Array<{
    _id: string;
    name: string;
    minMembers: number;
    minCollectionMinor: number;
    commissionRatePercent: number;
    loanCommissionPercent?: number;
    dailyLoanCommissionPercent?: number;
    fdCommissionPercent?: number;
    rdCommissionPercent?: number;
    dailyCollectionBonusMinor?: number;
  }>;
  totalCollectionMinor?: number;
  dailyDeposits?: Array<{
    _id: string;
    businessId: string;
    planName: string;
    dailyAmountMinor: number;
    interestRatePercent: number;
    tenureDays: number;
    collectedDays: number;
    totalDepositedMinor: number;
    maturityAmountMinor: number;
    nextDueDate?: string;
    maturityDate?: string;
    status: string;
    customerId?: { _id: string; name: string; businessId: string; phone?: string };
  }>;
}

type AgentTab = "HOME" | "CUSTOMERS" | "QUERY" | "BUSINESS" | "WALLET" | "MORE";
type BusinessSubTab = "FD" | "RD" | "DAILY_DEPOSIT" | "LOAN" | "DAILY_LOAN";

export default function AgentDashboardPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [data, setData] = useState<AgentDashData | null>(null);
  const [activeTab, setActiveTab] = useState<AgentTab>("HOME");
  const [bizTab, setBizTab] = useState<BusinessSubTab>("FD");
  const [emiScheduleTab, setEmiScheduleTab] = useState<"TODAY" | "NEXT_DAY" | "ALL">("TODAY");
  const [dayBounds, setDayBounds] = useState<{ endOfToday: number; endOfTomorrow: number } | null>(null);
  const [custSearch, setCustSearch] = useState("");
  const [custFilter, setCustFilter] = useState("ALL");
  const [submitting, setSubmitting] = useState(false);

  const [addCustOpen, setAddCustOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [walletModal, setWalletModal] = useState<"WALLET_TOPUP" | "WALLET_WITHDRAW" | null>(null);
  const [collectLoan, setCollectLoan] = useState<AgentDashData["loans"][number] | null>(null);
  const [collectRd, setCollectRd] = useState<AgentDashData["rds"][number] | null>(null);
  const [collectDailyDeposit, setCollectDailyDeposit] = useState<NonNullable<AgentDashData["dailyDeposits"]>[number] | null>(null);
  const [collectMode, setCollectMode] = useState<"CASH" | "UPI">("CASH");

  const [custForm, setCustForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    address: "",
    city: "",
    state: "",
    nomineeName: "",
    nomineeRelation: "",
    panNumber: "",
    aadhaarNumber: "",
  });
  const [panFile, setPanFile] = useState<File | null>(null);
  const [aadhaarFile, setAadhaarFile] = useState<File | null>(null);
  const [profilePhotoFile, setProfilePhotoFile] = useState<File | null>(null);
  const [fdForm, setFdForm] = useState({ customerId: "", schemeId: "", planName: "Regular FD", depositAmount: 10000, interestRatePercent: 7.5, tenureMonths: 12 });
  const [rdForm, setRdForm] = useState({ customerId: "", schemeId: "", planName: "Standard RD", frequency: "MONTHLY" as "MONTHLY" | "DAILY" | "WEEKLY", monthlyInstallment: 2000, interestRatePercent: 7.5, tenureMonths: 24 });
  const [loanForm, setLoanForm] = useState({ customerId: "", loanType: "Personal", principalAmount: 100000, interestRatePercent: 12, tenureMonths: 12 });
  const [dailyLoanForm, setDailyLoanForm] = useState({
    customerId: "",
    principalAmount: 10000,
    tenureDays: 100,
    dailyEmiAmount: 120,
    interestRatePercent: 12,
  });
  const [dailyDepositForm, setDailyDepositForm] = useState({
    customerId: "",
    planName: "Daily Savings Deposit",
    dailyAmount: 100,
    tenureDays: 180,
    interestRatePercent: 6.5,
  });
  const [walletAmount, setWalletAmount] = useState(5000);

  const loadData = useCallback(async () => {
    const res = await fetch("/api/agent/dashboard");
    const json = await res.json();
    if (json.success) setData(json.data);
  }, []);

  useEffect(() => {
    const t = new Date();
    t.setHours(23, 59, 59, 999);
    const tm = new Date(t);
    tm.setDate(tm.getDate() + 1);
    Promise.resolve().then(() => setDayBounds({ endOfToday: t.getTime(), endOfTomorrow: tm.getTime() }));
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/auth/login?role=AGENT");
  }

  async function submitAction(action: string, payload: Record<string, unknown>, onSuccess?: () => void) {
    setSubmitting(true);
    try {
      const res = await fetch("/api/agent/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        toast({ title: "Error", description: json.message, type: "error" });
        return;
      }
      toast({ title: "Success", description: json.message, type: "success" });
      onSuccess?.();
      await loadData();
    } finally {
      setSubmitting(false);
    }
  }

  async function uploadKycFile(file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/uploads/public-kyc", { method: "POST", body: fd });
    const json = await res.json();
    if (!res.ok || !json.success) {
      throw new Error(json.message || "KYC file upload failed");
    }
    return {
      key: json.data.key as string,
      mimeType: (json.data.mimeType || file.type) as string,
      sizeBytes: (json.data.sizeBytes || file.size) as number,
    };
  }

  async function handleAgentAddCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!panFile || !aadhaarFile) {
      toast({ title: "KYC required", description: "Upload both PAN and Aadhaar photos.", type: "error" });
      return;
    }
    setSubmitting(true);
    try {
      const [panUp, aadhaarUp, photoUp] = await Promise.all([
        uploadKycFile(panFile),
        uploadKycFile(aadhaarFile),
        profilePhotoFile ? uploadKycFile(profilePhotoFile) : Promise.resolve(null),
      ]);
      await submitAction(
        "ADD_CUSTOMER",
        {
          ...custForm,
          profilePhotoS3Key: photoUp?.key || "",
          panS3Key: panUp.key,
          panMimeType: panUp.mimeType,
          panSizeBytes: panUp.sizeBytes,
          aadhaarS3Key: aadhaarUp.key,
          aadhaarMimeType: aadhaarUp.mimeType,
          aadhaarSizeBytes: aadhaarUp.sizeBytes,
        },
        () => {
          setAddCustOpen(false);
          setCustForm({
            name: "",
            email: "",
            phone: "",
            password: "",
            address: "",
            city: "",
            state: "",
            nomineeName: "",
            nomineeRelation: "",
            panNumber: "",
            aadhaarNumber: "",
          });
          setPanFile(null);
          setAadhaarFile(null);
          setProfilePhotoFile(null);
        }
      );
    } catch (err) {
      toast({ title: "Error", description: err instanceof Error ? err.message : "Failed", type: "error" });
    } finally {
      setSubmitting(false);
    }
  }

  const agent = data?.agent;
  const wallet = data?.wallet;
  const customers = data?.customers || [];
  const totalCommissionMinor = (data?.commissions || []).reduce((s, c) => s + c.amountMinor, 0);
  const totalBusinessMinor =
    (data?.loans || []).reduce((s, l) => s + l.principalMinor, 0) +
    (data?.fds || []).reduce((s, f) => s + f.depositAmountMinor, 0);

  const filteredCustomers = customers.filter((c) => {
    const matchTab = custFilter === "ALL" || c.status === custFilter;
    const q = custSearch.trim().toLowerCase();
    const matchQ =
      !q || c.name.toLowerCase().includes(q) || c.businessId.toLowerCase().includes(q) || c.phone.includes(q);
    return matchTab && matchQ;
  });

  const dailyLoans = (data?.loans || []).filter(
    (l) => l.repaymentFrequency === "DAILY" || l.loanType === "Daily Loan"
  );
  const dueTodayLoans = dailyLoans.filter(
    (l) =>
      l.status === "ACTIVE" &&
      (!l.nextDueDate || (dayBounds ? new Date(l.nextDueDate).getTime() <= dayBounds.endOfToday : true))
  );
  const nextDayLoans = dailyLoans.filter(
    (l) =>
      l.status === "ACTIVE" &&
      l.nextDueDate &&
      dayBounds !== null &&
      new Date(l.nextDueDate).getTime() > dayBounds.endOfToday &&
      new Date(l.nextDueDate).getTime() <= dayBounds.endOfTomorrow
  );
  const visibleDailyLoans =
    emiScheduleTab === "TODAY" ? dueTodayLoans : emiScheduleTab === "NEXT_DAY" ? nextDayLoans : dailyLoans;
  const dueTodayTotalMinor = dueTodayLoans.reduce((s, l) => s + (l.dailyEmiMinor || l.emiMinor), 0);
  const nextDayTotalMinor = nextDayLoans.reduce((s, l) => s + (l.dailyEmiMinor || l.emiMinor), 0);

  return (
    <div className="min-h-screen bg-[#F5F8FF] pb-20 md:pb-8 flex flex-col">
      {/* Desktop Web Topbar */}
      <header className="hidden md:flex bg-gradient-to-r from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-6 py-4 items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
            <Landmark className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold text-base leading-tight tracking-tight">BankingPro • Agent Banking</p>
            <p className="text-[11px] text-blue-100">
              {agent?.branchId?.name || "Field Operations"} ({agent?.businessId || "AGT"})
            </p>
          </div>
        </div>
        <nav className="flex items-center gap-1.5">
          {(
            [
              { key: "HOME", label: "Dashboard" },
              { key: "CUSTOMERS", label: "Customers" },
              { key: "QUERY", label: "Query Account" },
              { key: "BUSINESS", label: "Open FD / RD / Loan" },
              { key: "WALLET", label: "My Wallet & Txns" },
              { key: "MORE", label: "Levels & Profile" },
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
          Logout
        </button>
      </header>

      {/* Banking Hero Header + Agent Wallet Balance Card (Unified Banking UI) */}
      <div className="md:max-w-5xl md:mx-auto md:w-full md:mt-6">
        <div className="bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#2563EB] text-white px-4 sm:px-6 pt-5 pb-7 rounded-b-3xl md:rounded-3xl shadow-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-full bg-white text-[#1D4ED8] font-bold text-sm flex items-center justify-center shadow">
                {getInitials(agent?.name || "AG")}
              </div>
              <div>
                <p className="font-bold text-base leading-tight">Hi, {agent?.name || "Agent"}</p>
                <p className="text-[11px] text-blue-100">
                  {agent?.businessId || "AGT"} • {agent?.levelName || "Bronze"} Tier
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("MORE")}
                className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-1 text-[11px] font-bold text-amber-100"
              >
                <Award className="h-3.5 w-3.5" />
                {agent?.levelName || "Bronze"}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("MORE")}
                className="h-9 w-9 rounded-full bg-white/15 border border-white/20 flex items-center justify-center"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="mt-4 rounded-2xl bg-white/15 backdrop-blur border border-white/20 p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-blue-100 font-semibold">Agent Wallet Balance</p>
              <p className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums mt-0.5">
                {formatINR(wallet?.availableBalanceMinor ?? wallet?.balanceMinor ?? 0, true)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-blue-100">Commission Earned</p>
              <p className="text-base font-bold text-emerald-200 tabular-nums">
                {formatINR(totalCommissionMinor, true)}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setWalletAmount(5000);
                setWalletModal("WALLET_TOPUP");
              }}
              className="rounded-xl bg-white text-slate-900 py-2.5 px-2 flex flex-col items-center gap-1 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                <Plus className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Add Money</span>
            </button>
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="rounded-xl bg-white text-slate-900 py-2.5 px-2 flex flex-col items-center gap-1 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-blue-100 text-[#2563EB] flex items-center justify-center">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Transfer</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setBizTab("DAILY_LOAN");
                setActiveTab("BUSINESS");
              }}
              className="rounded-xl bg-white text-slate-900 py-2.5 px-2 flex flex-col items-center gap-1 shadow-sm hover:bg-blue-50 transition"
            >
              <span className="h-8 w-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center">
                <IndianRupee className="h-4 w-4" />
              </span>
              <span className="text-[11px] font-semibold">Collect EMI</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-5xl w-full mx-auto px-4 pt-4 space-y-5 flex-1">
        {activeTab === "HOME" && (
          <>
            {/* Profile Banner Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-full bg-[#2563EB] text-white font-bold text-sm flex items-center justify-center">
                  {getInitials(agent?.name || "AG")}
                </div>
                <div>
                  <p className="font-bold text-slate-900">{agent?.name || "Agent"}</p>
                  <p className="text-xs text-slate-500">Agent ID: {agent?.businessId || "—"}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("MORE")}
                className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-xs font-bold text-amber-700 hover:bg-amber-100"
              >
                <Award className="h-3.5 w-3.5" />
                {agent?.levelName || "Bronze"} • My Levels
              </button>
            </div>

            {/* 4 KPI Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <Users className="h-5 w-5 text-[#2563EB] mb-2" />
                <p className="text-xl font-bold text-slate-900">{customers.length}</p>
                <p className="text-xs text-slate-500">Total Customers</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <Coins className="h-5 w-5 text-amber-500 mb-2" />
                <p className="text-xl font-bold text-slate-900">{formatINR(totalBusinessMinor, true)}</p>
                <p className="text-xs text-slate-500">Total Business</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <Award className="h-5 w-5 text-emerald-600 mb-2" />
                <p className="text-xl font-bold text-slate-900">{formatINR(totalCommissionMinor, true)}</p>
                <p className="text-xs text-slate-500">Commission ({agent?.commissionRatePercent || 1}%)</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <Wallet className="h-5 w-5 text-violet-600 mb-2" />
                <p className="text-xl font-bold text-slate-900">{formatINR(wallet?.balanceMinor || 0, true)}</p>
                <p className="text-xs text-slate-500">Wallet Balance</p>
              </div>
            </div>

            {/* Today & Next Day EMI Collection Summary on Home */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">EMI Collection Schedule</h2>
                <button
                  type="button"
                  onClick={() => {
                    setBizTab("DAILY_LOAN");
                    setActiveTab("BUSINESS");
                  }}
                  className="text-xs font-semibold text-[#2563EB] hover:underline"
                >
                  Open Collection →
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEmiScheduleTab("TODAY");
                    setBizTab("DAILY_LOAN");
                    setActiveTab("BUSINESS");
                  }}
                  className="text-left rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 hover:bg-emerald-50 transition"
                >
                  <p className="text-[11px] font-semibold text-emerald-700">EMI Due Today</p>
                  <p className="text-lg font-bold text-emerald-900 mt-0.5">
                    {formatINR(dueTodayTotalMinor, true)}
                  </p>
                  <p className="text-[11px] text-emerald-700">{dueTodayLoans.length} customer(s)</p>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmiScheduleTab("NEXT_DAY");
                    setBizTab("DAILY_LOAN");
                    setActiveTab("BUSINESS");
                  }}
                  className="text-left rounded-xl border border-blue-200 bg-blue-50/70 p-3 hover:bg-blue-50 transition"
                >
                  <p className="text-[11px] font-semibold text-[#2563EB]">Next Day EMI Due</p>
                  <p className="text-lg font-bold text-slate-900 mt-0.5">
                    {formatINR(nextDayTotalMinor, true)}
                  </p>
                  <p className="text-[11px] text-[#2563EB]">{nextDayLoans.length} customer(s)</p>
                </button>
              </div>
            </div>

            {/* Quick Actions (3x2 grid matching screenshot) */}
            <div>
              <h2 className="text-sm font-bold text-slate-900 mb-2.5">Quick Actions</h2>
              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => setAddCustOpen(true)}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-[#2563EB] flex flex-col items-center gap-2 text-center"
                >
                  <span className="h-9 w-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
                    <UserPlus className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800">Add Customer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("QUERY")}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-[#2563EB] flex flex-col items-center gap-2 text-center"
                >
                  <span className="h-9 w-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <FileSearch className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800">Query Account</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBizTab("FD");
                    setActiveTab("BUSINESS");
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-[#2563EB] flex flex-col items-center gap-2 text-center"
                >
                  <span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <Lock className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800">Create FD</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBizTab("RD");
                    setActiveTab("BUSINESS");
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-[#2563EB] flex flex-col items-center gap-2 text-center"
                >
                  <span className="h-9 w-9 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center">
                    <PiggyBank className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800">Create RD</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBizTab("DAILY_LOAN");
                    setActiveTab("BUSINESS");
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-[#2563EB] flex flex-col items-center gap-2 text-center"
                >
                  <span className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Landmark className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800">Daily Loan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTransferOpen(true)}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-[#2563EB] flex flex-col items-center gap-2 text-center"
                >
                  <span className="h-9 w-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
                    <ArrowLeftRight className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800">Transfer My Money</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWalletModal("WALLET_TOPUP")}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm hover:border-[#2563EB] flex flex-col items-center gap-2 text-center"
                >
                  <span className="h-9 w-9 rounded-xl bg-blue-50 text-[#2563EB] flex items-center justify-center">
                    <Wallet className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] font-semibold text-slate-800">Wallet Top-up</span>
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === "CUSTOMERS" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  value={custSearch}
                  onChange={(e) => setCustSearch(e.target.value)}
                  placeholder="Search by name, mobile or ID..."
                  className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => setAddCustOpen(true)}
                className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] text-white px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>

            <div className="flex gap-2">
              {["ALL", "ACTIVE", "PENDING"].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setCustFilter(st)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-semibold",
                    custFilter === st ? "bg-[#2563EB] text-white" : "bg-white border border-slate-200 text-slate-600"
                  )}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
              {filteredCustomers.map((c) => (
                <div key={c._id} className="p-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-9 w-9 rounded-full bg-blue-50 text-[#2563EB] text-xs font-bold flex items-center justify-center">
                      {getInitials(c.name)}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{c.name}</p>
                      <p className="text-[11px] text-slate-400">
                        {c.businessId} • {c.phone}
                      </p>
                    </div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
              ))}
              {filteredCustomers.length === 0 && (
                <p className="p-6 text-center text-xs text-slate-400">No customers found.</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "QUERY" && <QueryAccountModule />}

        {activeTab === "BUSINESS" && (
          <div className="space-y-4">
            <div className="grid grid-cols-5 gap-1 rounded-xl bg-slate-200/70 p-1">
              {(["FD", "RD", "DAILY_DEPOSIT", "LOAN", "DAILY_LOAN"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setBizTab(t)}
                  className={cn(
                    "rounded-lg py-2 px-1 text-[10px] sm:text-xs font-bold transition truncate",
                    bizTab === t ? "bg-[#2563EB] text-white shadow-sm" : "text-slate-600"
                  )}
                >
                  {t === "FD"
                    ? "FD"
                    : t === "RD"
                      ? "RD"
                      : t === "DAILY_DEPOSIT"
                        ? "Daily Deposit"
                        : t === "LOAN"
                          ? "Loan"
                          : "Daily Loan"}
                </button>
              ))}
            </div>

            {bizTab === "DAILY_DEPOSIT" && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitAction("CREATE_DAILY_DEPOSIT", dailyDepositForm);
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5"
                >
                  <h3 className="font-bold text-slate-900">Open Daily Deposit (Collection Fund • Admin Approval)</h3>
                  <select
                    required
                    value={dailyDepositForm.customerId}
                    onChange={(e) => setDailyDepositForm({ ...dailyDepositForm, customerId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Select Customer *</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.businessId})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Daily Deposit (₹)</label>
                      <input
                        type="number"
                        min={10}
                        required
                        value={dailyDepositForm.dailyAmount}
                        onChange={(e) => setDailyDepositForm({ ...dailyDepositForm, dailyAmount: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tenure (Days)</label>
                      <input
                        type="number"
                        min={7}
                        required
                        value={dailyDepositForm.tenureDays}
                        onChange={(e) => setDailyDepositForm({ ...dailyDepositForm, tenureDays: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Interest (% p.a.)</label>
                      <input
                        type="number"
                        step="0.25"
                        min={0}
                        value={dailyDepositForm.interestRatePercent}
                        onChange={(e) =>
                          setDailyDepositForm({ ...dailyDepositForm, interestRatePercent: Number(e.target.value) })
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 flex justify-between text-xs font-semibold text-emerald-900">
                    <span>
                      Total Deposit ({dailyDepositForm.tenureDays}d × ₹{dailyDepositForm.dailyAmount})
                    </span>
                    <span>{formatINR(dailyDepositForm.dailyAmount * dailyDepositForm.tenureDays)}</span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex justify-center gap-2 disabled:opacity-60"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send Daily Deposit for Admin Approval
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">Daily Deposit Collection Schedule</h4>
                  {(data?.dailyDeposits || []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">No Daily Deposits created yet.</p>
                  ) : (
                    (data?.dailyDeposits || []).map((dd) => (
                      <div
                        key={dd._id}
                        className="rounded-xl border border-slate-100 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {dd.customerId?.name || "Member"} • {dd.businessId}
                          </p>
                          <p className="text-slate-600">
                            Daily: {formatINR(dd.dailyAmountMinor, true)}/day • Collected {dd.collectedDays}/
                            {dd.tenureDays} days
                          </p>
                          <p className="text-emerald-700 font-semibold">
                            Collection Fund: {formatINR(dd.totalDepositedMinor, true)}
                            {dd.nextDueDate ? ` • Next Due: ${formatDate(dd.nextDueDate)}` : ""}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <StatusBadge status={dd.status} />
                          <div className="flex items-center gap-1.5">
                            <Link
                              href={`/policy?type=DAILY_DEPOSIT&id=${dd._id}`}
                              target="_blank"
                              className="rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 px-2 py-1 text-[11px] font-semibold"
                            >
                              Print Hardcopy
                            </Link>
                            {dd.status === "ACTIVE" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCollectMode("CASH");
                                  setCollectDailyDeposit(dd);
                                }}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Collect Daily
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {bizTab === "FD" && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitAction("CREATE_FD", fdForm);
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5"
                >
                  <h3 className="font-bold text-slate-900">Open Fixed Deposit</h3>
                  <select
                    required
                    value={fdForm.customerId}
                    onChange={(e) => setFdForm({ ...fdForm, customerId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Select Customer *</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.businessId})
                      </option>
                    ))}
                  </select>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Select FD Plan (Created by Super Admin)
                    </label>
                    <select
                      value={fdForm.schemeId || fdForm.planName}
                      onChange={(e) => {
                        const matched = (data?.fdSchemes || []).find((s) => s._id === e.target.value);
                        if (matched) {
                          setFdForm({
                            ...fdForm,
                            schemeId: matched._id,
                            planName: matched.name,
                            interestRatePercent: matched.interestRatePercent,
                            tenureMonths: matched.tenureMonths,
                            depositAmount: Math.max(fdForm.depositAmount, matched.minDepositMinor / 100),
                          });
                        } else {
                          setFdForm({ ...fdForm, schemeId: "", planName: e.target.value });
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    >
                      {(data?.fdSchemes || []).map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} • {s.interestRatePercent}% p.a. • {s.tenureMonths}M (Min {formatINR(s.minDepositMinor, true)})
                        </option>
                      ))}
                      <option value="Regular FD">Regular FD (Standard 7.5%)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Deposit Amount (₹)</label>
                      <input
                        type="number"
                        min={100}
                        required
                        value={fdForm.depositAmount}
                        onChange={(e) => setFdForm({ ...fdForm, depositAmount: Number(e.target.value) })}
                        placeholder="Deposit ₹"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tenure (Months)</label>
                      <input
                        type="number"
                        min={1}
                        required
                        disabled={Boolean(fdForm.schemeId)}
                        value={fdForm.tenureMonths}
                        onChange={(e) => setFdForm({ ...fdForm, tenureMonths: Number(e.target.value) })}
                        placeholder="Tenure (Months)"
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-3 flex justify-between text-xs font-semibold text-blue-900">
                    <span>Maturity Amount ({fdForm.interestRatePercent}% p.a.)</span>
                    <span>
                      {formatINR(
                        calculateFDMaturity(fdForm.depositAmount, fdForm.interestRatePercent, fdForm.tenureMonths)
                      )}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex justify-center gap-2"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Submit FD for Admin Approval
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">Customer Fixed Deposits</h4>
                  {(data?.fds || []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">No Fixed Deposits yet.</p>
                  ) : (
                    (data?.fds || []).map((f) => (
                      <div key={f._id} className="rounded-xl border border-slate-100 p-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-slate-900">
                            {f.customerId?.name || "Member"} • {f.businessId}
                          </p>
                          <p className="text-slate-600">
                            {f.planName} • Deposit {formatINR(f.depositAmountMinor, true)}
                          </p>
                          <p className="text-emerald-700 font-semibold">
                            Maturity: {formatINR(f.maturityAmountMinor || f.depositAmountMinor, true)}
                            {f.maturityDate ? ` • Matures ${formatDate(f.maturityDate)}` : ""}
                          </p>
                        </div>
                        <StatusBadge status={f.status} />
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {bizTab === "RD" && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitAction("CREATE_RD", rdForm);
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5"
                >
                  <h3 className="font-bold text-slate-900">Open Recurring Deposit</h3>
                  <select
                    required
                    value={rdForm.customerId}
                    onChange={(e) => setRdForm({ ...rdForm, customerId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Select Customer *</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.businessId})
                      </option>
                    ))}
                  </select>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Select RD Plan (Created by Super Admin)
                    </label>
                    <select
                      value={rdForm.schemeId || rdForm.planName}
                      onChange={(e) => {
                        const matched = (data?.rdSchemes || []).find((s) => s._id === e.target.value);
                        if (matched) {
                          setRdForm({
                            ...rdForm,
                            schemeId: matched._id,
                            planName: matched.name,
                            frequency: matched.frequency,
                            interestRatePercent: matched.interestRatePercent,
                            tenureMonths: matched.tenureMonths,
                            monthlyInstallment: Math.max(rdForm.monthlyInstallment, matched.minInstallmentMinor / 100),
                          });
                        } else {
                          setRdForm({ ...rdForm, schemeId: "", planName: e.target.value });
                        }
                      }}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    >
                      {(data?.rdSchemes || []).map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.name} • {s.interestRatePercent}% • {s.tenureMonths} {s.frequency} (Min {formatINR(s.minInstallmentMinor, true)})
                        </option>
                      ))}
                      <option value="Standard RD">Standard RD (Monthly 7.5%)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Installment (₹)</label>
                      <input
                        type="number"
                        min={50}
                        required
                        value={rdForm.monthlyInstallment}
                        onChange={(e) => setRdForm({ ...rdForm, monthlyInstallment: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Installments ({rdForm.frequency})</label>
                      <input
                        type="number"
                        min={1}
                        required
                        disabled={Boolean(rdForm.schemeId)}
                        value={rdForm.tenureMonths}
                        onChange={(e) => setRdForm({ ...rdForm, tenureMonths: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-3 flex justify-between text-xs font-semibold text-blue-900">
                    <span>Maturity Value ({rdForm.interestRatePercent}% p.a.)</span>
                    <span>
                      {formatINR(
                        calculateRDMaturity(rdForm.monthlyInstallment, rdForm.interestRatePercent, rdForm.tenureMonths)
                      )}
                    </span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex justify-center gap-2"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Submit RD for Admin Approval
                  </button>
                </form>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-700 uppercase">RD Accounts & Collections</h4>
                  {(data?.rds || []).length === 0 ? (
                    <p className="text-xs text-slate-400 py-4 text-center">No Recurring Deposits yet.</p>
                  ) : (
                    (data?.rds || []).map((r) => (
                      <div key={r._id} className="rounded-xl border border-slate-100 p-3 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <p className="font-bold text-slate-900">
                            {r.customerId?.name || "Member"} • {r.businessId}
                          </p>
                          <p className="text-slate-600">
                            {r.planName} ({r.frequency || "MONTHLY"}) • {formatINR(r.monthlyInstallmentMinor, true)}/inst • Paid{" "}
                            {r.paidInstallments || 1}/{r.tenureMonths || "—"}
                          </p>
                          <p className="text-emerald-700 font-semibold">
                            Maturity: {formatINR(r.maturityAmountMinor || r.totalDepositedMinor || 0, true)}
                            {r.nextDueDate ? ` • Next Due: ${formatDate(r.nextDueDate)}` : ""}
                          </p>
                        </div>
                        <div className="flex flex-col items-end gap-1.5">
                          <StatusBadge status={r.status} />
                          {r.status === "ACTIVE" && (
                            <button
                              type="button"
                              onClick={() => {
                                setCollectMode("CASH");
                                setCollectRd(r);
                              }}
                              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold"
                            >
                              Collect RD
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {bizTab === "LOAN" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitAction("APPLY_LOAN", loanForm);
                }}
                className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5"
              >
                <h3 className="font-bold text-slate-900">Apply for Loan</h3>
                <select
                  required
                  value={loanForm.customerId}
                  onChange={(e) => setLoanForm({ ...loanForm, customerId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="">Select Customer *</option>
                  {customers.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name} ({c.businessId})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={1000}
                    required
                    value={loanForm.principalAmount}
                    onChange={(e) => setLoanForm({ ...loanForm, principalAmount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={3}
                    required
                    value={loanForm.tenureMonths}
                    onChange={(e) => setLoanForm({ ...loanForm, tenureMonths: Number(e.target.value) })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div className="rounded-xl bg-blue-50 p-3 flex justify-between text-xs font-semibold text-blue-900">
                  <span>Estimated EMI</span>
                  <span>
                    {formatINR(
                      calculateEMI(loanForm.principalAmount, loanForm.interestRatePercent, loanForm.tenureMonths)
                    )}{" "}
                    / Month
                  </span>
                </div>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex justify-center gap-2"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Submit Application
                </button>
              </form>
            )}

            {bizTab === "DAILY_LOAN" && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitAction("APPLY_DAILY_LOAN", dailyLoanForm);
                  }}
                  className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3.5"
                >
                  <h3 className="font-bold text-slate-900">Apply Daily Loan (Sent for Admin Approval)</h3>
                  <select
                    required
                    value={dailyLoanForm.customerId}
                    onChange={(e) => setDailyLoanForm({ ...dailyLoanForm, customerId: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="">Select Customer *</option>
                    {customers.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.businessId})
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Loan Amount (₹)</label>
                      <input
                        type="number"
                        min={500}
                        required
                        value={dailyLoanForm.principalAmount}
                        onChange={(e) =>
                          setDailyLoanForm({ ...dailyLoanForm, principalAmount: Number(e.target.value) })
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Total Days</label>
                      <input
                        type="number"
                        min={10}
                        required
                        value={dailyLoanForm.tenureDays}
                        onChange={(e) =>
                          setDailyLoanForm({ ...dailyLoanForm, tenureDays: Number(e.target.value) })
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">Daily EMI (₹/day)</label>
                      <input
                        type="number"
                        min={10}
                        required
                        value={dailyLoanForm.dailyEmiAmount}
                        onChange={(e) =>
                          setDailyLoanForm({ ...dailyLoanForm, dailyEmiAmount: Number(e.target.value) })
                        }
                        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl bg-blue-50 p-3 flex justify-between text-xs font-semibold text-blue-900">
                    <span>
                      Daily Collection: {formatINR(dailyLoanForm.dailyEmiAmount)}/day × {dailyLoanForm.tenureDays} days
                    </span>
                    <span>Total: {formatINR(dailyLoanForm.dailyEmiAmount * dailyLoanForm.tenureDays)}</span>
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex justify-center gap-2"
                  >
                    {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                    Send Daily Loan for Admin Approval
                  </button>
                </form>

                {/* Daily EMI Collection Queue (Today & Next Day Schedule) */}
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900">Daily EMI Collection Schedule</h3>
                    <div className="flex gap-1.5 text-[11px] font-semibold">
                      <span className="rounded-lg bg-emerald-50 text-emerald-700 px-2.5 py-1">
                        Today: {formatINR(dueTodayTotalMinor, true)} ({dueTodayLoans.length})
                      </span>
                      <span className="rounded-lg bg-blue-50 text-[#2563EB] px-2.5 py-1">
                        Next Day: {formatINR(nextDayTotalMinor, true)} ({nextDayLoans.length})
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
                    {(
                      [
                        { key: "TODAY", label: `Due Today (${dueTodayLoans.length})` },
                        { key: "NEXT_DAY", label: `Next Day (${nextDayLoans.length})` },
                        { key: "ALL", label: `All (${dailyLoans.length})` },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setEmiScheduleTab(t.key)}
                        className={cn(
                          "rounded-lg py-1.5 text-[11px] font-semibold transition",
                          emiScheduleTab === t.key ? "bg-[#2563EB] text-white" : "text-slate-600"
                        )}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {visibleDailyLoans.map((l) => (
                      <div
                        key={l._id}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-slate-900">
                            {l.customerId?.name || "Member"} ({l.businessId})
                          </p>
                          <p className="text-slate-600">
                            Collect EMI:{" "}
                            <span className="font-bold text-[#2563EB]">
                              {formatINR(l.dailyEmiMinor || l.emiMinor, true)}/day
                            </span>{" "}
                            • Pending: {formatINR(l.outstandingMinor, true)} • Paid: {l.paidInstallments || 0}/
                            {l.tenureDays || "—"}d
                          </p>
                          {l.nextDueDate && (
                            <p className="text-[11px] text-slate-400">
                              Next Due: {new Date(l.nextDueDate).toLocaleDateString("en-IN")}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={l.status} />
                          {l.status === "ACTIVE" && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => {
                                setCollectLoan(l);
                                setCollectMode("CASH");
                              }}
                              className="rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-[11px] font-semibold"
                            >
                              Collect EMI
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {visibleDailyLoans.length === 0 && (
                      <p className="text-center text-slate-400 py-4">
                        {emiScheduleTab === "TODAY"
                          ? "All today's EMIs collected!"
                          : emiScheduleTab === "NEXT_DAY"
                            ? "No EMIs scheduled for tomorrow yet."
                            : "No Daily Loans created yet."}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "WALLET" && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-gradient-to-r from-[#1D4ED8] to-[#2563EB] text-white p-5 shadow-md">
              <p className="text-xs text-blue-100">Available Balance</p>
              <p className="text-3xl font-bold mt-1">{formatINR(wallet?.availableBalanceMinor || 0, true)}</p>
              <div className="mt-4 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setWalletModal("WALLET_TOPUP")}
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-600 py-2 text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Money
                </button>
                <button
                  type="button"
                  onClick={() => setTransferOpen(true)}
                  className="rounded-xl bg-white text-[#2563EB] hover:bg-blue-50 py-2 text-xs font-semibold flex items-center justify-center gap-1"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer
                </button>
                <button
                  type="button"
                  onClick={() => setWalletModal("WALLET_WITHDRAW")}
                  className="rounded-xl bg-white/15 hover:bg-white/25 py-2 text-xs font-semibold flex items-center justify-center gap-1"
                >
                  Withdraw
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold text-slate-900 mb-3">Wallet Transactions</h3>
              <div className="space-y-2 text-xs">
                {(data?.transactions || []).map((t) => (
                  <div key={t._id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="font-semibold text-slate-900">{t.type.replace(/_/g, " ")}</p>
                      <p className="text-[11px] text-slate-400">{formatDateTime(t.createdAt)}</p>
                    </div>
                    <span className="font-bold text-slate-900">{formatINR(t.amountMinor, true)}</span>
                  </div>
                ))}
                {(!data?.transactions || data.transactions.length === 0) && (
                  <p className="text-center text-slate-400 py-4">No transactions yet.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === "MORE" && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-slate-500">My Level</p>
                  <p className="text-lg font-bold text-slate-900">{agent?.levelName || "Bronze"}</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-700">
                  {agent?.commissionRatePercent || 1}% Commission
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <p className="text-slate-400">Earned Commission</p>
                  <p className="font-bold text-emerald-700 text-sm">{formatINR(totalCommissionMinor, true)}</p>
                </div>
                <div>
                  <p className="text-slate-400">Monthly Target</p>
                  <p className="font-bold text-slate-900 text-sm">
                    {formatINR(agent?.monthlyCollectionTargetMinor || 0, true)}
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <Link
                  href="/agent-id-card"
                  target="_blank"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white py-2.5 text-xs font-semibold shadow-sm"
                >
                  <IdCard className="h-4 w-4" />
                  Print Official Agent ID Card (Front &amp; Back)
                </Link>
              </div>
            </div>

            {/* My Levels & All Level Targets */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-[#2563EB]" />
                  My Levels & Targets
                </h3>
                <span className="text-[11px] text-slate-500">
                  Customers: <strong className="text-slate-800">{customers.length}</strong>
                </span>
              </div>
              <div className="space-y-2.5 text-xs">
                {(data?.levels || []).map((lvl) => {
                  const isCurrent = agent?.levelName?.toLowerCase() === lvl.name.toLowerCase();
                  const custPct = Math.min(100, Math.round((customers.length / Math.max(1, lvl.minMembers)) * 100));
                  const totalCol = data?.totalCollectionMinor || 0;
                  const colPct =
                    lvl.minCollectionMinor > 0
                      ? Math.min(100, Math.round((totalCol / lvl.minCollectionMinor) * 100))
                      : 100;

                  return (
                    <div
                      key={lvl._id}
                      className={cn(
                        "rounded-xl border p-3.5 transition space-y-2.5",
                        isCurrent
                          ? "border-[#2563EB] bg-blue-50/70 ring-1 ring-[#2563EB]/30"
                          : "border-slate-100 bg-slate-50/60"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{lvl.name}</span>
                          {isCurrent && (
                            <span className="rounded-full bg-[#2563EB] text-white px-2 py-0.5 text-[10px] font-bold">
                              Your Current Level
                            </span>
                          )}
                        </div>
                        <span className="rounded-full bg-emerald-50 text-emerald-700 px-2.5 py-0.5 font-bold">
                          {lvl.dailyLoanCommissionPercent ?? lvl.commissionRatePercent}% / col
                        </span>
                      </div>

                      {/* Progress Bars */}
                      <div className="space-y-2">
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                            <span>Customers: {customers.length} / {lvl.minMembers}</span>
                            <span className="font-bold text-slate-800">{custPct}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#2563EB] transition-all"
                              style={{ width: `${custPct}%` }}
                            />
                          </div>
                        </div>
                        <div>
                          <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                            <span>
                              Collection: {formatINR(totalCol, true)} / {formatINR(lvl.minCollectionMinor, true)}
                            </span>
                            <span className="font-bold text-slate-800">{colPct}%</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-600 transition-all"
                              style={{ width: `${colPct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-semibold text-slate-600">
                        <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                          Daily Col: {lvl.dailyLoanCommissionPercent ?? lvl.commissionRatePercent}%
                          {lvl.dailyCollectionBonusMinor ? ` + ${formatINR(lvl.dailyCollectionBonusMinor, true)}` : ""}
                        </span>
                        <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                          Loan: {lvl.loanCommissionPercent ?? lvl.commissionRatePercent}%
                        </span>
                        <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                          FD: {lvl.fdCommissionPercent ?? lvl.commissionRatePercent}%
                        </span>
                        <span className="rounded-md bg-white border border-slate-200 px-2 py-0.5">
                          RD: {lvl.rdCommissionPercent ?? lvl.commissionRatePercent}%
                        </span>
                      </div>
                    </div>
                  );
                })}
                {(!data?.levels || data.levels.length === 0) && (
                  <p className="text-center text-slate-400 py-3">No levels configured yet.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <h3 className="text-sm font-bold text-slate-900 mb-2">My Requests</h3>
              <div className="space-y-2 text-xs">
                {(data?.requests || []).slice(0, 6).map((r) => (
                  <div key={r._id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                    <div>
                      <p className="font-semibold text-slate-800">{r.entityLabel}</p>
                      <p className="text-[11px] text-slate-400">{r.approvalType.replace(/_/g, " ")}</p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                ))}
                {(!data?.requests || data.requests.length === 0) && (
                  <p className="text-center text-slate-400 py-3">No submitted requests yet.</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Link
                href="/auth/change-password"
                className="rounded-xl border border-slate-200 bg-white p-3 text-xs font-semibold text-slate-700 flex items-center justify-center gap-2"
              >
                <KeyRound className="h-4 w-4 text-[#2563EB]" /> Change Password
              </Link>
              <button
                type="button"
                onClick={logout}
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700 flex items-center justify-center gap-2"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Mobile Bottom Nav (5 icons matching screenshot) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-slate-200 px-1 py-2 grid grid-cols-5 gap-1 shadow-lg">
        {(
          [
            { key: "HOME", label: "Home", icon: Home },
            { key: "CUSTOMERS", label: "Customers", icon: Users },
            { key: "BUSINESS", label: "Business", icon: Briefcase },
            { key: "WALLET", label: "Wallet", icon: Wallet },
            { key: "MORE", label: "More", icon: LayoutGrid },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setActiveTab(item.key)}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 py-1 text-[10px] font-semibold",
                active ? "text-[#2563EB]" : "text-slate-500"
              )}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Add Customer Modal (Same Full Signup + KYC Form) */}
      <Modal
        open={addCustOpen}
        onClose={() => setAddCustOpen(false)}
        title="Register Customer / Member"
        subtitle={`Agent Code: ${agent?.businessId || "—"} • Sent to Branch Admin for approval`}
        maxWidth="lg"
      >
        <form onSubmit={handleAgentAddCustomer} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              required
              placeholder="Full Name *"
              value={custForm.name}
              onChange={(e) => setCustForm({ ...custForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="Mobile Number *"
              value={custForm.phone}
              onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="email"
              required
              placeholder="Email Address *"
              value={custForm.email}
              onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              type="password"
              required
              minLength={8}
              placeholder="Customer Password (min 8) *"
              value={custForm.password}
              onChange={(e) => setCustForm({ ...custForm, password: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <input
            required
            placeholder="Full Address *"
            value={custForm.address}
            onChange={(e) => setCustForm({ ...custForm, address: e.target.value })}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              placeholder="City *"
              value={custForm.city}
              onChange={(e) => setCustForm({ ...custForm, city: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              required
              placeholder="State *"
              value={custForm.state}
              onChange={(e) => setCustForm({ ...custForm, state: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Nominee Name"
              value={custForm.nomineeName}
              onChange={(e) => setCustForm({ ...custForm, nomineeName: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
            <input
              placeholder="Nominee Relation"
              value={custForm.nomineeRelation}
              onChange={(e) => setCustForm({ ...custForm, nomineeRelation: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <input
                required
                placeholder="PAN Number *"
                value={custForm.panNumber}
                onChange={(e) => setCustForm({ ...custForm, panNumber: e.target.value.toUpperCase() })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs uppercase"
              />
              <input
                type="file"
                required
                accept="image/*,.pdf"
                onChange={(e) => setPanFile(e.target.files?.[0] || null)}
                className="mt-1 w-full text-[11px] text-slate-600"
              />
            </div>
            <div>
              <input
                required
                placeholder="Aadhaar Number *"
                value={custForm.aadhaarNumber}
                onChange={(e) => setCustForm({ ...custForm, aadhaarNumber: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
              <input
                type="file"
                required
                accept="image/*,.pdf"
                onChange={(e) => setAadhaarFile(e.target.files?.[0] || null)}
                className="mt-1 w-full text-[11px] text-slate-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Customer Profile Picture (Optional)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setProfilePhotoFile(e.target.files?.[0] || null)}
              className="w-full text-[11px] text-slate-600"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex justify-center gap-2 disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Uploading KYC & Submitting..." : "Submit for Branch Admin Approval"}
          </button>
        </form>
      </Modal>

      {/* Wallet Top-up / Withdraw Modal */}
      <Modal
        open={Boolean(walletModal)}
        onClose={() => setWalletModal(null)}
        title={walletModal === "WALLET_TOPUP" ? "Wallet Top-up Request" : "Wallet Withdrawal Request"}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!walletModal) return;
            void submitAction(walletModal, { amount: walletAmount }, () => setWalletModal(null));
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
            <input
              type="number"
              min={100}
              required
              value={walletAmount}
              onChange={(e) => setWalletAmount(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#2563EB] text-white py-2.5 text-sm font-semibold flex justify-center gap-2"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Submit Request
          </button>
        </form>
      </Modal>
      {/* Collect EMI Modal (Cash or UPI -> Reduces Agent Wallet) */}
      <Modal
        open={Boolean(collectLoan)}
        onClose={() => setCollectLoan(null)}
        title="Collect Daily EMI"
        subtitle={collectLoan ? `${collectLoan.customerId?.name || "Member"} • ${collectLoan.businessId}` : undefined}
      >
        {collectLoan && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(
                "COLLECT_DAILY_EMI",
                { loanId: collectLoan._id, paymentMode: collectMode },
                () => setCollectLoan(null)
              );
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold text-slate-900 text-sm">
                <span>EMI to Collect:</span>
                <span>{formatINR(collectLoan.dailyEmiMinor || collectLoan.emiMinor, true)}</span>
              </div>
              <p className="text-slate-500">
                Your Wallet Balance: {formatINR(wallet?.availableBalanceMinor || 0, true)} (will be reduced by this
                amount)
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Collection Mode</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(["CASH", "UPI"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCollectMode(mode)}
                    className={cn(
                      "rounded-xl border py-2.5 text-xs font-bold transition",
                      collectMode === mode
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-700"
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-sm font-semibold flex justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Collecting..." : `Collect via ${collectMode}`}
            </button>
          </form>
        )}
      </Modal>

      {/* Collect Daily Deposit Modal (Cash or UPI -> Collection Fund + Reduces Agent Wallet) */}
      <Modal
        open={Boolean(collectDailyDeposit)}
        onClose={() => setCollectDailyDeposit(null)}
        title="Collect Daily Deposit"
        subtitle={
          collectDailyDeposit
            ? `${collectDailyDeposit.customerId?.name || "Member"} • ${collectDailyDeposit.businessId}`
            : undefined
        }
      >
        {collectDailyDeposit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(
                "COLLECT_DAILY_DEPOSIT",
                { dailyDepositId: collectDailyDeposit._id, paymentMode: collectMode },
                () => setCollectDailyDeposit(null)
              );
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold text-slate-900 text-sm">
                <span>Daily Deposit Amount:</span>
                <span>{formatINR(collectDailyDeposit.dailyAmountMinor, true)}</span>
              </div>
              <p className="text-slate-500">
                Credited to Customer&apos;s Collection Fund. Agent Wallet ({formatINR(wallet?.availableBalanceMinor || 0, true)}) will be settled.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Collection Mode</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(["CASH", "UPI"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCollectMode(mode)}
                    className={cn(
                      "rounded-xl border py-2.5 text-xs font-bold transition",
                      collectMode === mode
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-700"
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-sm font-semibold flex justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Collecting..." : `Collect via ${collectMode}`}
            </button>
          </form>
        )}
      </Modal>

      {/* Collect RD Installment Modal (Cash or UPI -> Reduces Agent Wallet) */}
      <Modal
        open={Boolean(collectRd)}
        onClose={() => setCollectRd(null)}
        title="Collect RD Installment"
        subtitle={collectRd ? `${collectRd.customerId?.name || "Member"} • ${collectRd.businessId}` : undefined}
      >
        {collectRd && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(
                "COLLECT_RD_INSTALLMENT",
                { rdId: collectRd._id, paymentMode: collectMode },
                () => setCollectRd(null)
              );
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold text-slate-900 text-sm">
                <span>RD Installment:</span>
                <span>{formatINR(collectRd.monthlyInstallmentMinor, true)}</span>
              </div>
              <p className="text-slate-500">
                Your Wallet Balance: {formatINR(wallet?.availableBalanceMinor || 0, true)} (will be reduced by this
                amount)
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Collection Mode</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(["CASH", "UPI"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCollectMode(mode)}
                    className={cn(
                      "rounded-xl border py-2.5 text-xs font-bold transition",
                      collectMode === mode
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-700"
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-sm font-semibold flex justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Collecting..." : `Collect via ${collectMode}`}
            </button>
          </form>
        )}
      </Modal>

      {/* Collect Daily Deposit Modal (Cash or UPI -> Collection Fund + Reduces Agent Wallet) */}
      <Modal
        open={Boolean(collectDailyDeposit)}
        onClose={() => setCollectDailyDeposit(null)}
        title="Collect Daily Deposit"
        subtitle={
          collectDailyDeposit
            ? `${collectDailyDeposit.customerId?.name || "Member"} • ${collectDailyDeposit.businessId}`
            : undefined
        }
      >
        {collectDailyDeposit && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitAction(
                "COLLECT_DAILY_DEPOSIT",
                { dailyDepositId: collectDailyDeposit._id, paymentMode: collectMode },
                () => setCollectDailyDeposit(null)
              );
            }}
            className="space-y-4"
          >
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1">
              <div className="flex justify-between font-bold text-slate-900 text-sm">
                <span>Daily Deposit Amount:</span>
                <span>{formatINR(collectDailyDeposit.dailyAmountMinor, true)}</span>
              </div>
              <p className="text-slate-500">
                Credited to Customer&apos;s Collection Fund. Agent Wallet ({formatINR(wallet?.availableBalanceMinor || 0, true)}) will be settled.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Collection Mode</label>
              <div className="grid grid-cols-2 gap-2.5">
                {(["CASH", "UPI"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCollectMode(mode)}
                    className={cn(
                      "rounded-xl border py-2.5 text-xs font-bold transition",
                      collectMode === mode
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-slate-200 text-slate-700"
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 text-sm font-semibold flex justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? "Collecting..." : `Collect via ${collectMode}`}
            </button>
          </form>
        )}
      </Modal>
      <TransferMoneyModal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        availableBalanceMinor={wallet?.availableBalanceMinor || 0}
        onSuccess={loadData}
      />
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ShieldX } from "lucide-react";
import { getModulesForScope } from "@/lib/employee-modules";
import type { EmployeeProfile } from "@/components/layout/EmployeeShell";

import { BranchesModule } from "@/components/modules/BranchesModule";
import { AdminsModule } from "@/components/modules/AdminsModule";
import { EmployeesModule } from "@/components/modules/EmployeesModule";
import { EmployeeRolesModule } from "@/components/modules/EmployeeRolesModule";
import { AgentsModule } from "@/components/modules/AgentsModule";
import { LabelsModule } from "@/components/modules/LabelsModule";
import { CustomersModule } from "@/components/modules/CustomersModule";
import { MembershipModule } from "@/components/modules/MembershipModule";
import { LoansModule } from "@/components/modules/LoansModule";
import { FdModule } from "@/components/modules/FdModule";
import { RdModule } from "@/components/modules/RdModule";
import { WalletsModule } from "@/components/modules/WalletsModule";
import { TransactionsModule } from "@/components/modules/TransactionsModule";
import { AccountingModule } from "@/components/modules/AccountingModule";
import { ApprovalsModule } from "@/components/modules/ApprovalsModule";
import { ReportsModule } from "@/components/modules/ReportsModule";
import { KycModule } from "@/components/modules/KycModule";
import { ComplaintsModule } from "@/components/modules/ComplaintsModule";
import { PinManagementModule } from "@/components/modules/PinManagementModule";
import { AuditLogsModule } from "@/components/modules/AuditLogsModule";
import { SettingsModule } from "@/components/modules/SettingsModule";

export default function EmployeeModulePage() {
  const params = useParams<{ module: string }>();
  const slug = params?.module || "";
  const [profile, setProfile] = useState<EmployeeProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/employee/me")
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data?.employee) {
          setProfile(res.data.employee);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />;
  }

  const scope = profile?.employeeScope || "BRANCH_ADMIN";
  const mod = getModulesForScope(scope).find((m) => m.slug === slug);
  const permitted = Boolean(mod && profile?.permissions?.includes(mod.key));

  if (!permitted) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center max-w-lg mx-auto mt-8 space-y-3">
        <div className="mx-auto h-12 w-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
          <ShieldX className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-500">
          You do not have permission to access this module. Ask your administrator to grant{" "}
          <span className="font-semibold">{mod?.label || slug}</span> in Employee Management.
        </p>
      </div>
    );
  }

  const panelType = scope;

  switch (slug) {
    case "branches":
      return <BranchesModule />;
    case "admins":
      return <AdminsModule panelType={panelType} />;
    case "employees":
      return <EmployeesModule panelType={panelType} />;
    case "employee-roles":
      return <EmployeeRolesModule />;
    case "agents":
      return <AgentsModule panelType={panelType} />;
    case "labels":
      return <LabelsModule />;
    case "customers":
      return <CustomersModule panelType={panelType} />;
    case "membership":
      return <MembershipModule />;
    case "loans":
      return <LoansModule />;
    case "fd":
      return <FdModule />;
    case "rd":
      return <RdModule />;
    case "wallets":
      return <WalletsModule />;
    case "transactions":
      return <TransactionsModule />;
    case "accounting":
      return <AccountingModule />;
    case "approvals":
      return <ApprovalsModule />;
    case "reports":
      return <ReportsModule />;
    case "kyc":
      return <KycModule />;
    case "complaints":
      return <ComplaintsModule />;
    case "pin-management":
      return <PinManagementModule />;
    case "audit-logs":
      return <AuditLogsModule />;
    case "settings":
      return <SettingsModule />;
    default:
      return null;
  }
}

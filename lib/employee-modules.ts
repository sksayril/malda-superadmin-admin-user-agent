export interface EmployeeModuleDef {
  key: string;
  label: string;
  slug: string;
  scope: "BOTH" | "SUPER_ADMIN" | "BRANCH_ADMIN";
}

export const EMPLOYEE_MODULES: EmployeeModuleDef[] = [
  { key: "MOD_BRANCHES", label: "Branch Management", slug: "branches", scope: "SUPER_ADMIN" },
  { key: "MOD_ADMINS", label: "Admin Management", slug: "admins", scope: "SUPER_ADMIN" },
  { key: "MOD_EMPLOYEES", label: "Employee Management", slug: "employees", scope: "BOTH" },
  { key: "MOD_ROLES", label: "Employee Roles & Permissions", slug: "employee-roles", scope: "BRANCH_ADMIN" },
  { key: "MOD_AGENTS", label: "Agent Management", slug: "agents", scope: "BOTH" },
  { key: "MOD_LABELS", label: "Label / Level Distribution", slug: "labels", scope: "BRANCH_ADMIN" },
  { key: "MOD_CUSTOMERS", label: "Customer / Member Management", slug: "customers", scope: "BOTH" },
  { key: "MOD_MEMBERSHIP", label: "Membership Management", slug: "membership", scope: "SUPER_ADMIN" },
  { key: "MOD_LOANS", label: "Loan Management", slug: "loans", scope: "BOTH" },
  { key: "MOD_FD", label: "Fixed Deposit (FD)", slug: "fd", scope: "BOTH" },
  { key: "MOD_RD", label: "Recurring Deposit (RD)", slug: "rd", scope: "BOTH" },
  { key: "MOD_WALLETS", label: "Wallet Management", slug: "wallets", scope: "BOTH" },
  { key: "MOD_TRANSACTIONS", label: "Transactions", slug: "transactions", scope: "BOTH" },
  { key: "MOD_ACCOUNTING", label: "Accounting & Ledger", slug: "accounting", scope: "SUPER_ADMIN" },
  { key: "MOD_APPROVALS", label: "Approval Management", slug: "approvals", scope: "BOTH" },
  { key: "MOD_REPORTS", label: "Reports & Analytics", slug: "reports", scope: "BOTH" },
  { key: "MOD_KYC", label: "KYC & Compliance", slug: "kyc", scope: "BOTH" },
  { key: "MOD_COMPLAINTS", label: "Complaint Management", slug: "complaints", scope: "SUPER_ADMIN" },
  { key: "MOD_PINS", label: "PIN Management", slug: "pin-management", scope: "BRANCH_ADMIN" },
  { key: "MOD_AUDIT_LOGS", label: "Audit / System Logs", slug: "audit-logs", scope: "BOTH" },
  { key: "MOD_SETTINGS", label: "System Settings", slug: "settings", scope: "BOTH" },
];

export function getModulesForScope(scope: "SUPER_ADMIN" | "BRANCH_ADMIN"): EmployeeModuleDef[] {
  return EMPLOYEE_MODULES.filter((m) => m.scope === "BOTH" || m.scope === scope);
}

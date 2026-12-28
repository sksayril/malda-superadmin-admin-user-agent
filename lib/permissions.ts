import { getCurrentSession, type SessionPayload } from "@/lib/auth";
import type { UserRole } from "@/models";

export const ALL_PERMISSIONS = [
  "CUSTOMER_VIEW",
  "CUSTOMER_CREATE",
  "CUSTOMER_EDIT",
  "KYC_REVIEW",
  "KYC_APPROVE",
  "AGENT_CREATE",
  "AGENT_EDIT",
  "LOAN_CREATE",
  "LOAN_REVIEW",
  "LOAN_APPROVE",
  "FD_CREATE",
  "FD_REVIEW",
  "RD_CREATE",
  "RD_REVIEW",
  "WALLET_VIEW",
  "WALLET_OPERATE",
  "TRANSACTION_VIEW",
  "TRANSACTION_CREATE",
  "REPORTS_VIEW",
  "REPORTS_EXPORT",
  "PIN_MANAGE",
] as const;

export type PermissionCode = (typeof ALL_PERMISSIONS)[number];

/** Require an authenticated active user session. */
export async function requireAuth(allowedRoles?: UserRole[]): Promise<SessionPayload> {
  const session = await getCurrentSession();
  if (!session) {
    throw new Error("UNAUTHORIZED");
  }
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

/** Require SUPER_ADMIN or a Super-Admin-scoped EMPLOYEE. */
export async function requireSuperAdmin(): Promise<SessionPayload> {
  const session = await requireAuth(["SUPER_ADMIN", "EMPLOYEE"]);
  if (session.role === "EMPLOYEE" && session.branchId) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

/** Require BRANCH_ADMIN, SUPER_ADMIN, or an authorized EMPLOYEE. */
export async function requireBranchAdmin(): Promise<SessionPayload> {
  const session = await requireAuth(["BRANCH_ADMIN", "SUPER_ADMIN", "EMPLOYEE"]);
  if (session.role === "BRANCH_ADMIN" && !session.branchId) {
    throw new Error("BRANCH_FORBIDDEN");
  }
  return session;
}

/** Check fine-grained permission for non-Super-Admin users. */
export function hasPermission(session: SessionPayload, permission: PermissionCode): boolean {
  if (session.role === "SUPER_ADMIN") return true;
  if (session.role === "BRANCH_ADMIN" && session.permissions.length === 0) return true;
  return session.permissions.includes(permission);
}

export async function requirePermission(
  permission: PermissionCode,
  allowedRoles: UserRole[] = ["SUPER_ADMIN", "BRANCH_ADMIN", "EMPLOYEE"]
): Promise<SessionPayload> {
  const session = await requireAuth(allowedRoles);
  if (!hasPermission(session, permission)) {
    throw new Error("FORBIDDEN");
  }
  return session;
}

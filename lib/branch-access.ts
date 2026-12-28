import type { SessionPayload } from "@/lib/auth";

/**
 * Resolve branch filter safely on the server.
 * SUPER_ADMIN and Super-Admin-scoped EMPLOYEE (no branchId) can query across branches.
 * BRANCH_ADMIN and branch-scoped EMPLOYEE are ALWAYS locked to their own session branchId.
 */
export function resolveBranchFilter(
  session: SessionPayload,
  requestedBranchId?: string | null
): Record<string, unknown> {
  const isGlobalEmployee = session.role === "EMPLOYEE" && !session.branchId;
  if (session.role === "SUPER_ADMIN" || isGlobalEmployee) {
    return requestedBranchId && requestedBranchId !== "ALL"
      ? { branchId: requestedBranchId }
      : {};
  }
  if (!session.branchId) {
    throw new Error("BRANCH_FORBIDDEN");
  }
  if (requestedBranchId && requestedBranchId !== "ALL" && requestedBranchId !== session.branchId) {
    throw new Error("BRANCH_FORBIDDEN");
  }
  return { branchId: session.branchId };
}

/**
 * Ensure a fetched document belongs to the authenticated user's branch unless SUPER_ADMIN or global EMPLOYEE.
 */
export function assertBranchAccess(session: SessionPayload, recordBranchId?: unknown) {
  const isGlobalEmployee = session.role === "EMPLOYEE" && !session.branchId;
  if (session.role === "SUPER_ADMIN" || isGlobalEmployee) return;
  if (!session.branchId || String(recordBranchId) !== session.branchId) {
    throw new Error("BRANCH_FORBIDDEN");
  }
}

/**
 * Resolve the target branchId for write operations.
 */
export function resolveWriteBranchId(session: SessionPayload, bodyBranchId?: string): string {
  const isGlobalEmployee = session.role === "EMPLOYEE" && !session.branchId;
  if (session.role === "SUPER_ADMIN" || isGlobalEmployee) {
    if (!bodyBranchId) throw new Error("Branch ID is required");
    return bodyBranchId;
  }
  if (!session.branchId) {
    throw new Error("BRANCH_FORBIDDEN");
  }
  return session.branchId;
}

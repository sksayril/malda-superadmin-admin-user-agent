import { NextResponse } from "next/server";
import { ZodError } from "zod";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export function apiSuccess<T>(
  data: T,
  message = "Operation completed successfully",
  status = 200,
  pagination?: PaginationMeta
) {
  return NextResponse.json(
    {
      success: true,
      message,
      data,
      ...(pagination ? { pagination } : {}),
    },
    { status }
  );
}

export function apiError(message: string, status = 400, details?: unknown) {
  return NextResponse.json(
    {
      success: false,
      message,
      ...(details !== undefined ? { details } : {}),
    },
    { status }
  );
}

export function handleApiError(error: unknown) {
  if (error instanceof ZodError) {
    return apiError("Validation failed", 400, error.issues);
  }
  if (error instanceof Error) {
    const msg = error.message;
    if (msg === "UNAUTHORIZED") return apiError("Authentication required", 401);
    if (msg === "FORBIDDEN") return apiError("Insufficient permissions", 403);
    if (msg === "BRANCH_FORBIDDEN") return apiError("Cross-branch access denied", 403);
    if (msg.includes("E11000 duplicate key")) {
      return apiError("Duplicate record exists for a unique field", 409);
    }
    return apiError(msg, 400);
  }
  return apiError("Internal server error", 500);
}

export function parsePagination(searchParams: URLSearchParams) {
  const page = Math.max(1, Number(searchParams.get("page") || "1") || 1);
  const limit = Math.min(100, Math.max(1, Number(searchParams.get("limit") || "10") || 10));
  const skip = (page - 1) * limit;
  const search = (searchParams.get("search") || "").trim();
  const status = (searchParams.get("status") || "").trim();
  const branchId = (searchParams.get("branchId") || "").trim();
  return { page, limit, skip, search, status, branchId };
}

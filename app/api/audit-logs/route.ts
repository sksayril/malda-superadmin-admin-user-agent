import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { AuditLog } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter } from "@/lib/branch-access";
import { apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (search) {
      filter.$or = [
        { actorName: { $regex: search, $options: "i" } },
        { action: { $regex: search, $options: "i" } },
        { module: { $regex: search, $options: "i" } },
        { details: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      AuditLog.countDocuments(filter),
    ]);

    return apiSuccess(
      { items },
      "Audit logs retrieved",
      200,
      { page, limit, total, totalPages: Math.ceil(total / limit) }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

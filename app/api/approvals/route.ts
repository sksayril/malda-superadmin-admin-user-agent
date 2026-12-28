import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter } from "@/lib/branch-access";
import { apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const approvalType = request.nextUrl.searchParams.get("approvalType") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (approvalType) filter.approvalType = approvalType;
    if (search) {
      filter.$or = [
        { businessId: { $regex: search, $options: "i" } },
        { entityLabel: { $regex: search, $options: "i" } },
        { requestedByName: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg] = await Promise.all([
      Approval.find(filter)
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Approval.countDocuments(filter),
      Approval.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      { items, statusCounts },
      "Approvals retrieved",
      200,
      { page, limit, total, totalPages: Math.ceil(total / limit) }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

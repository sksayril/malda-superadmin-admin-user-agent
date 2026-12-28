import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Customer, KycDocument } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { generateBusinessId } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const branchScope = resolveBranchFilter(session, branchId);
    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;

    const [items, total, countsAgg] = await Promise.all([
      KycDocument.find(filter)
        .populate("customerId", "name businessId phone")
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      KycDocument.countDocuments(filter),
      KycDocument.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      { items, statusCounts },
      "KYC documents retrieved",
      200,
      { page, limit, total, totalPages: Math.ceil(total / limit) }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const body = await request.json();

    const customer = await Customer.findById(body.customerId);
    if (!customer) return apiError("Customer not found", 404);
    assertBranchAccess(session, customer.branchId);

    const doc = await KycDocument.create({
      businessId: generateBusinessId("KYC"),
      customerId: customer._id,
      branchId: customer.branchId,
      documentType: body.documentType || "PAN",
      documentNumberMasked: String(body.documentNumberMasked || "XXXX-XXXX"),
      s3Key: String(body.s3Key || "bankingpro/global/sample-kyc.pdf"),
      mimeType: String(body.mimeType || "application/pdf"),
      sizeBytes: Number(body.sizeBytes || 1024),
      status: "PENDING",
      createdBy: session.userId,
    });

    return apiSuccess(doc, "KYC document submitted", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

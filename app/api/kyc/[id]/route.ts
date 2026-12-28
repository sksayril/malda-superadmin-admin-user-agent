import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Customer, KycDocument } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAudit } from "@/lib/services/audit";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const doc = await KycDocument.findById(id);
    if (!doc) return apiError("KYC document not found", 404);
    assertBranchAccess(session, doc.branchId);

    const status = body.status === "APPROVED" ? "APPROVED" : "REJECTED";
    doc.status = status;
    doc.remarks = body.remarks;
    doc.verifiedBy = session.userId as never;
    doc.verifiedAt = new Date();
    await doc.save();

    await Customer.updateOne(
      { _id: doc.customerId },
      { $set: { kycStatus: status === "APPROVED" ? "VERIFIED" : "REJECTED" } }
    );

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: doc.branchId,
      action: `KYC_${status}`,
      module: "KYC",
      entityId: id,
      details: `${status} KYC document ${doc.businessId}`,
    });

    return apiSuccess(doc, `KYC ${status.toLowerCase()}`);
  } catch (error) {
    return handleApiError(error);
  }
}

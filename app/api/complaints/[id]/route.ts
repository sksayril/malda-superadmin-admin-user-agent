import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Complaint } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const cmp = await Complaint.findById(id);
    if (!cmp) return apiError("Complaint not found", 404);
    if (cmp.branchId) assertBranchAccess(session, cmp.branchId);

    const updated = await Complaint.findByIdAndUpdate(
      id,
      {
        $set: {
          ...(body.status ? { status: body.status } : {}),
          ...(body.resolution ? { resolution: body.resolution } : {}),
          ...(body.assignedEmployeeId ? { assignedEmployeeId: body.assignedEmployeeId } : {}),
          updatedBy: session.userId,
        },
      },
      { new: true }
    );

    return apiSuccess(updated, "Complaint updated");
  } catch (error) {
    return handleApiError(error);
  }
}

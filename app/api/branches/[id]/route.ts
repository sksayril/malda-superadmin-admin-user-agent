import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Branch } from "@/models";
import { requireSuperAdmin } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAudit } from "@/lib/services/audit";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;
    const branch = await Branch.findById(id).populate("managerAdminId", "name email phone").lean();
    if (!branch) return apiError("Branch not found", 404);
    return apiSuccess(branch);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const allowedFields = ["name", "address", "city", "state", "pincode", "phone", "email", "status", "managerAdminId"];
    const updates: Record<string, unknown> = { updatedBy: session.userId };
    for (const key of allowedFields) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    const updated = await Branch.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (!updated) return apiError("Branch not found", 404);

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: updated._id,
      action: "BRANCH_UPDATE",
      module: "BRANCHES",
      entityId: id,
      details: `Updated branch ${updated.name} (status: ${updated.status})`,
    });

    return apiSuccess(updated, "Branch updated successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Admin, User } from "@/models";
import { hashPassword } from "@/lib/auth";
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

    const admin = await Admin.findById(id);
    if (!admin) return apiError("Admin not found", 404);
    assertBranchAccess(session, admin.branchId);

    const updates: Record<string, unknown> = { updatedBy: session.userId };
    if (body.name) updates.name = body.name;
    if (body.phone) updates.phone = body.phone;
    if (body.designation) updates.designation = body.designation;
    if (body.status) updates.status = body.status;
    if (session.role === "SUPER_ADMIN" && body.branchId) {
      updates.branchId = body.branchId;
    }

    const updated = await Admin.findByIdAndUpdate(id, { $set: updates }, { new: true });

    const userUpdates: Record<string, unknown> = {};
    if (body.status) userUpdates.status = body.status;
    if (body.name) userUpdates.name = body.name;
    if (session.role === "SUPER_ADMIN" && body.branchId) userUpdates.branchId = body.branchId;
    if (body.resetPassword && String(body.resetPassword).length >= 8) {
      userUpdates.passwordHash = await hashPassword(String(body.resetPassword));
    }

    if (Object.keys(userUpdates).length > 0) {
      await User.updateOne({ _id: admin.userId }, { $set: userUpdates });
    }

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: admin.branchId,
      action: "ADMIN_UPDATE",
      module: "ADMINS",
      entityId: id,
      details: `Updated admin ${admin.name} (status: ${updated?.status})`,
    });

    return apiSuccess(updated, "Admin updated successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

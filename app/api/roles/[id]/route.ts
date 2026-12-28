import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Employee, Role, RolePermission } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAudit } from "@/lib/services/audit";

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;

    const role = await Role.findById(id);
    if (!role) return apiError("Role not found", 404);
    if (role.branchId) assertBranchAccess(session, role.branchId);

    const assignedCount = await Employee.countDocuments({
      $or: [
        { roleId: role._id },
        {
          roleName: role.name,
          ...(role.branchId ? { branchId: role.branchId } : {}),
        },
      ],
    });

    if (assignedCount > 0) {
      return apiError(
        `Cannot delete "${role.name}": ${assignedCount} employee(s) currently have this role. Delete or reassign those employee(s) first.`,
        409
      );
    }

    await Promise.all([
      RolePermission.deleteMany({ roleId: role._id }),
      Role.deleteOne({ _id: role._id }),
    ]);

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: role.branchId,
      action: "ROLE_DELETE",
      module: "ROLES",
      entityId: id,
      details: `Deleted role ${role.name} (${role.businessId})`,
    });

    return apiSuccess(null, `Role "${role.name}" deleted successfully`);
  } catch (error) {
    return handleApiError(error);
  }
}

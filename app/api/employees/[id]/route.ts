import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Employee, Session, User } from "@/models";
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

    const emp = await Employee.findById(id);
    if (!emp) return apiError("Employee not found", 404);
    if (emp.branchId) assertBranchAccess(session, emp.branchId);

    const updates: Record<string, unknown> = { updatedBy: session.userId };
    for (const key of ["name", "phone", "roleName", "department", "status", "permissions", "roleId"]) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    const updated = await Employee.findByIdAndUpdate(id, { $set: updates }, { new: true });

    if (emp.userId) {
      const userUpdates: Record<string, unknown> = {};
      if (body.status) userUpdates.status = body.status;
      if (body.name) userUpdates.name = body.name;
      if (body.permissions) userUpdates.permissions = body.permissions;
      if (body.resetPassword && String(body.resetPassword).length >= 8) {
        userUpdates.passwordHash = await hashPassword(String(body.resetPassword));
      }
      if (Object.keys(userUpdates).length > 0) {
        await User.updateOne({ _id: emp.userId }, { $set: userUpdates });
      }
    }

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: emp.branchId,
      action: "EMPLOYEE_UPDATE",
      module: "EMPLOYEES",
      entityId: id,
      details: `Updated employee ${emp.name} (${emp.businessId})`,
    });

    return apiSuccess(updated, "Employee updated");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;

    const emp = await Employee.findById(id);
    if (!emp) return apiError("Employee not found", 404);
    if (emp.branchId) assertBranchAccess(session, emp.branchId);

    if (emp.userId) {
      await Promise.all([
        Session.deleteMany({ userId: emp.userId }),
        User.deleteOne({ _id: emp.userId }),
      ]);
    }
    await Employee.deleteOne({ _id: emp._id });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: emp.branchId,
      action: "EMPLOYEE_DELETE",
      module: "EMPLOYEES",
      entityId: id,
      details: `Deleted employee ${emp.name} (${emp.businessId})`,
    });

    return apiSuccess(null, `Employee "${emp.name}" deleted successfully`);
  } catch (error) {
    return handleApiError(error);
  }
}

import { connectDB } from "@/lib/mongodb";
import { Branch, Employee } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const session = await requireAuth(["EMPLOYEE", "SUPER_ADMIN"]);
    await connectDB();

    const employee = await Employee.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    }).lean();

    const branch = employee?.branchId
      ? await Branch.findById(employee.branchId).select("businessId code name city").lean()
      : null;

    return apiSuccess({
      employee: employee
        ? {
            _id: employee._id,
            businessId: employee.businessId,
            name: employee.name,
            email: employee.email,
            roleName: employee.roleName,
            department: employee.department,
            employeeScope: employee.employeeScope,
            permissions: employee.permissions || session.permissions || [],
          }
        : {
            businessId: session.businessId,
            name: session.name,
            email: session.email,
            roleName: "Staff",
            department: "Operations",
            employeeScope: session.branchId ? "BRANCH_ADMIN" : "SUPER_ADMIN",
            permissions: session.permissions || [],
          },
      branch,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

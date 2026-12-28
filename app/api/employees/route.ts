import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Employee, User } from "@/models";
import { hashPassword } from "@/lib/auth";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { employeeCreateSchema } from "@/lib/validations";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const roleName = request.nextUrl.searchParams.get("roleName") || "";
    const scopeParam = request.nextUrl.searchParams.get("employeeScope") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (session.role === "BRANCH_ADMIN") {
      filter.employeeScope = "BRANCH_ADMIN";
    } else if (scopeParam) {
      filter.employeeScope = scopeParam;
    }

    if (status && status !== "ALL") filter.status = status;
    if (roleName) filter.roleName = roleName;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { businessId: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg] = await Promise.all([
      Employee.find(filter)
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Employee.countDocuments(filter),
      Employee.aggregate([
        { $match: session.role === "BRANCH_ADMIN" ? { ...branchScope, employeeScope: "BRANCH_ADMIN" } : branchScope },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      { items, statusCounts },
      "Employees retrieved",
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
    const parsed = employeeCreateSchema.parse(body);

    const isSuperAdminCreator = session.role === "SUPER_ADMIN";
    const employeeScope: "SUPER_ADMIN" | "BRANCH_ADMIN" =
      isSuperAdminCreator && body.employeeScope !== "BRANCH_ADMIN" ? "SUPER_ADMIN" : "BRANCH_ADMIN";

    const targetBranchId =
      employeeScope === "SUPER_ADMIN"
        ? parsed.branchId || undefined
        : session.role === "SUPER_ADMIN"
          ? parsed.branchId
          : session.branchId;

    if (employeeScope === "BRANCH_ADMIN" && !targetBranchId) {
      return apiError("Branch is required for Branch Admin employees", 400);
    }

    const count = await Employee.countDocuments();
    const empBusinessId = generateBusinessId("EMP", 1001 + count);
    const permissions: string[] = Array.isArray(body.permissions) ? body.permissions.map(String) : [];

    const existingUser = await User.findOne({ email: parsed.email.toLowerCase() });
    if (existingUser) {
      return apiError("A user with this email already exists", 409);
    }

    const rawPassword = parsed.password && parsed.password.length >= 8 ? parsed.password : "Employee@123";
    const user = await User.create({
      businessId: empBusinessId,
      name: parsed.name,
      email: parsed.email.toLowerCase(),
      username: empBusinessId.toLowerCase(),
      phone: parsed.phone,
      passwordHash: await hashPassword(rawPassword),
      role: "EMPLOYEE",
      branchId: employeeScope === "SUPER_ADMIN" ? undefined : targetBranchId,
      permissions,
      status: "ACTIVE",
      emailVerified: true,
      createdBy: session.userId,
    });

    const employee = await Employee.create({
      businessId: empBusinessId,
      userId: user._id,
      employeeScope,
      branchId: targetBranchId,
      roleId: parsed.roleId || undefined,
      roleName: parsed.roleName,
      name: parsed.name,
      email: parsed.email.toLowerCase(),
      phone: parsed.phone,
      department: parsed.department || "Operations",
      salaryMinor: toMinorUnits(parsed.salaryMinor || 0),
      permissions,
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: targetBranchId,
      action: "EMPLOYEE_CREATE",
      module: "EMPLOYEES",
      entityId: String(employee._id),
      details: `Created ${employeeScope} employee ${employee.name} (${employee.businessId}) with ${permissions.length} permissions`,
    });

    return apiSuccess(employee, "Employee created with login credentials", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

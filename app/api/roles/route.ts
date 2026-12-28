import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Permission, Role, RolePermission } from "@/models";
import { ALL_PERMISSIONS, requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter } from "@/lib/branch-access";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const branchScope = resolveBranchFilter(session, request.nextUrl.searchParams.get("branchId"));
    const roles = await Role.find(
      session.role === "SUPER_ADMIN"
        ? {}
        : { $or: [{ branchId: String(branchScope.branchId) }, { branchId: null }] }
    )
      .sort({ createdAt: -1 })
      .lean();

    const roleIds = roles.map((r) => r._id);
    const mappings = await RolePermission.find({ roleId: { $in: roleIds }, status: "ACTIVE" }).lean();

    const enriched = roles.map((r) => ({
      ...r,
      permissions: mappings
        .filter((m) => String(m.roleId) === String(r._id))
        .map((m) => m.permissionCode),
    }));

    return apiSuccess({
      roles: enriched,
      availablePermissions: ALL_PERMISSIONS,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const body = await request.json();

    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    const permissions: string[] = Array.isArray(body.permissions) ? body.permissions : [];
    const scope =
      session.role === "SUPER_ADMIN" && body.scope
        ? body.scope
        : body.scope === "ALL_BRANCHES"
          ? "OWN_BRANCH"
          : body.scope || "OWN_BRANCH";

    const role = await Role.create({
      businessId: generateBusinessId("ROL"),
      name,
      description,
      branchId: session.role === "SUPER_ADMIN" ? body.branchId || undefined : session.branchId,
      scope,
      createdBy: session.userId,
    });

    for (const code of permissions) {
      await Permission.findOneAndUpdate(
        { code },
        {
          $setOnInsert: {
            businessId: generateBusinessId("PRM"),
            code,
            name: code.replace(/_/g, " "),
            module: code.split("_")[0],
          },
        },
        { upsert: true }
      );
      await RolePermission.create({
        businessId: generateBusinessId("RPM"),
        roleId: role._id,
        permissionCode: code,
        branchId: role.branchId,
        createdBy: session.userId,
      });
    }

    return apiSuccess(role, "Role created with permissions", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

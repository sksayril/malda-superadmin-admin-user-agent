import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Admin, Branch, User, Wallet } from "@/models";
import { hashPassword } from "@/lib/auth";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter, resolveWriteBranchId } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { adminCreateSchema } from "@/lib/validations";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { businessId: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg] = await Promise.all([
      Admin.find(filter)
        .populate("branchId", "name code city")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Admin.countDocuments(filter),
      Admin.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      { items, statusCounts },
      "Admins retrieved",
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
    const parsed = adminCreateSchema.parse(body);

    // Branch Admin can only create subordinate admins in their own branch if permitted
    if (session.role === "BRANCH_ADMIN") {
      const myAdmin = await Admin.findOne({ userId: session.userId }).lean();
      if (!myAdmin?.canManageSubAdmins) {
        return apiError("Only Super Admin or authorized Branch Admins can create subordinate admins", 403);
      }
    }

    const targetBranchId = resolveWriteBranchId(session, parsed.branchId);
    const branch = await Branch.findById(targetBranchId);
    if (!branch) return apiError("Assigned branch not found", 404);

    const existingUser = await User.findOne({ email: parsed.email.toLowerCase() });
    if (existingUser) return apiError("A user with this email already exists", 409);

    const passwordHash = await hashPassword(parsed.password);
    const count = await Admin.countDocuments();

    const user = await User.create({
      businessId: generateBusinessId("USR"),
      name: parsed.name,
      email: parsed.email.toLowerCase(),
      phone: parsed.phone,
      passwordHash,
      role: "BRANCH_ADMIN",
      branchId: branch._id,
      status: "ACTIVE",
      emailVerified: true,
      createdBy: session.userId,
    });

    const admin = await Admin.create({
      businessId: generateBusinessId("ADM", count + 1),
      userId: user._id,
      branchId: branch._id,
      name: parsed.name,
      email: parsed.email.toLowerCase(),
      phone: parsed.phone,
      designation: parsed.designation || "Branch Admin",
      canManageSubAdmins: session.role === "SUPER_ADMIN" ? Boolean(parsed.canManageSubAdmins) : false,
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await Wallet.create({
      businessId: generateBusinessId("WLT"),
      ownerType: "ADMIN",
      ownerId: admin._id,
      ownerName: admin.name,
      branchId: branch._id,
      balanceMinor: 0,
      availableBalanceMinor: 0,
      pendingBalanceMinor: 0,
      status: "ACTIVE",
      createdBy: session.userId,
    });

    if (!branch.managerAdminId) {
      await Branch.updateOne({ _id: branch._id }, { $set: { managerAdminId: admin._id } });
    }

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: branch._id,
      action: "ADMIN_CREATE",
      module: "ADMINS",
      entityId: String(admin._id),
      details: `Created Branch Admin ${admin.name} for ${branch.name}`,
    });

    return apiSuccess(admin, "Admin created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Branch } from "@/models";
import { requireSuperAdmin } from "@/lib/permissions";
import { apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { branchSchema } from "@/lib/validations";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    await requireSuperAdmin();
    await connectDB();

    const { page, limit, skip, search, status } = parsePagination(request.nextUrl.searchParams);
    const state = request.nextUrl.searchParams.get("state") || "";
    const city = request.nextUrl.searchParams.get("city") || "";

    const filter: Record<string, unknown> = {};
    if (status && status !== "ALL") filter.status = status;
    if (state) filter.state = state;
    if (city) filter.city = city;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { code: { $regex: search, $options: "i" } },
        { city: { $regex: search, $options: "i" } },
        { businessId: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg] = await Promise.all([
      Branch.find(filter)
        .populate("managerAdminId", "name email businessId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Branch.countDocuments(filter),
      Branch.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      { items, statusCounts },
      "Branches retrieved",
      200,
      { page, limit, total, totalPages: Math.ceil(total / limit) }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireSuperAdmin();
    await connectDB();

    const body = await request.json();
    const parsed = branchSchema.parse(body);

    const count = await Branch.countDocuments();
    const code = parsed.code?.toUpperCase() || `BR-${String(count + 1).padStart(3, "0")}`;

    const branch = await Branch.create({
      businessId: generateBusinessId("BRN", count + 1),
      code,
      name: parsed.name,
      address: parsed.address,
      city: parsed.city,
      state: parsed.state,
      pincode: parsed.pincode,
      phone: parsed.phone,
      email: parsed.email.toLowerCase(),
      status: parsed.status || "ACTIVE",
      createdBy: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: branch._id,
      action: "BRANCH_CREATE",
      module: "BRANCHES",
      entityId: String(branch._id),
      details: `Created branch ${branch.name} (${branch.code})`,
    });

    return apiSuccess(branch, "Branch created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

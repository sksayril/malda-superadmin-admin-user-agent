import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Complaint, Customer } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter } from "@/lib/branch-access";
import { apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { complaintCreateSchema } from "@/lib/validations";
import { generateBusinessId } from "@/lib/utils";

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
        { subject: { $regex: search, $options: "i" } },
        { businessId: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total] = await Promise.all([
      Complaint.find(filter)
        .populate("customerId", "name businessId")
        .populate("branchId", "name code")
        .populate("assignedEmployeeId", "name businessId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
    ]);

    return apiSuccess(
      { items },
      "Complaints retrieved",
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
    const parsed = complaintCreateSchema.parse(body);

    let branchId = session.branchId;
    if (parsed.customerId) {
      const cust = await Customer.findById(parsed.customerId);
      if (cust) branchId = String(cust.branchId);
    }

    const complaint = await Complaint.create({
      businessId: generateBusinessId("CMP"),
      customerId: parsed.customerId || undefined,
      branchId: branchId || undefined,
      subject: parsed.subject,
      category: parsed.category,
      priority: parsed.priority,
      description: parsed.description,
      status: "OPEN",
      createdBy: session.userId,
    });

    return apiSuccess(complaint, "Complaint registered", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

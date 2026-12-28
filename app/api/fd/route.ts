import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, FdScheme, FixedDeposit } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { fdCreateSchema } from "@/lib/validations";
import { calculateFDMaturity, generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const planName = request.nextUrl.searchParams.get("planName") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (planName) filter.planName = planName;
    if (search) {
      filter.$or = [
        { businessId: { $regex: search, $options: "i" } },
        { planName: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg, schemes, totals] = await Promise.all([
      FixedDeposit.find(filter)
        .populate("customerId", "name businessId phone")
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      FixedDeposit.countDocuments(filter),
      FixedDeposit.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      FdScheme.find({ status: "ACTIVE" }).lean(),
      FixedDeposit.aggregate([
        { $match: branchScope },
        { $group: { _id: null, totalDepositMinor: { $sum: "$depositAmountMinor" } } },
      ]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      {
        items,
        statusCounts,
        schemes,
        totalDepositMinor: totals[0]?.totalDepositMinor || 0,
      },
      "Fixed deposits retrieved",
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
    const parsed = fdCreateSchema.parse(body);

    const customer = await Customer.findById(parsed.customerId);
    if (!customer) return apiError("Customer not found", 404);
    assertBranchAccess(session, customer.branchId);

    if (parsed.schemeId) {
      const scheme = await FdScheme.findById(parsed.schemeId);
      if (scheme) {
        const minAmt = scheme.minDepositMinor / 100;
        const maxAmt = scheme.maxDepositMinor / 100;
        if (parsed.depositAmount < minAmt || parsed.depositAmount > maxAmt) {
          return apiError(`Deposit for ${scheme.name} must be between ₹${minAmt} and ₹${maxAmt}`, 400);
        }
      }
    }

    const maturityRupees = calculateFDMaturity(
      parsed.depositAmount,
      parsed.interestRatePercent,
      parsed.tenureMonths
    );
    const maturityDate = new Date();
    maturityDate.setMonth(maturityDate.getMonth() + parsed.tenureMonths);
    const count = await FixedDeposit.countDocuments();

    const fd = await FixedDeposit.create({
      businessId: generateBusinessId("FD", 2026001 + count),
      customerId: customer._id,
      branchId: customer.branchId,
      agentId: customer.agentId || undefined,
      schemeId: parsed.schemeId || undefined,
      planName: parsed.planName,
      depositAmountMinor: toMinorUnits(parsed.depositAmount),
      interestRatePercent: parsed.interestRatePercent,
      tenureMonths: parsed.tenureMonths,
      maturityAmountMinor: toMinorUnits(maturityRupees),
      maturityDate,
      status: "PENDING",
      createdBy: session.userId,
    });

    await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "FD_APPROVAL",
      entityType: "FixedDeposit",
      entityId: fd._id,
      entityLabel: `${fd.businessId} - ${customer.name} (${parsed.planName})`,
      branchId: customer.branchId,
      amountMinor: fd.depositAmountMinor,
      requestedBy: session.userId,
      requestedByName: session.name,
      history: [{ action: "SUBMITTED", actorId: session.userId, actorName: session.name, timestamp: new Date() }],
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: customer.branchId,
      action: "FD_CREATE",
      module: "FD",
      entityId: String(fd._id),
      details: `Created FD ${fd.businessId} for ${customer.name}`,
    });

    return apiSuccess(fd, "Fixed Deposit application created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

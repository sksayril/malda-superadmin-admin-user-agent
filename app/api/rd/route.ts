import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, RdScheme, RecurringDeposit } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { rdCreateSchema } from "@/lib/validations";
import { calculateRDMaturity, generateBusinessId, toMinorUnits } from "@/lib/utils";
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
      RecurringDeposit.find(filter)
        .populate("customerId", "name businessId phone")
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      RecurringDeposit.countDocuments(filter),
      RecurringDeposit.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      RdScheme.find({ status: "ACTIVE" }).lean(),
      RecurringDeposit.aggregate([
        { $match: branchScope },
        { $group: { _id: null, totalRdBalanceMinor: { $sum: "$totalDepositedMinor" } } },
      ]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      {
        items,
        statusCounts,
        schemes,
        totalRdBalanceMinor: totals[0]?.totalRdBalanceMinor || 0,
      },
      "Recurring deposits retrieved",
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
    const parsed = rdCreateSchema.parse(body);

    const customer = await Customer.findById(parsed.customerId);
    if (!customer) return apiError("Customer not found", 404);
    assertBranchAccess(session, customer.branchId);

    const frequency = parsed.frequency || "MONTHLY";
    const maturityRupees = calculateRDMaturity(
      parsed.monthlyInstallment,
      parsed.interestRatePercent,
      parsed.tenureMonths
    );
    const nextDueDate = new Date();
    if (frequency === "DAILY") nextDueDate.setDate(nextDueDate.getDate() + 1);
    else if (frequency === "WEEKLY") nextDueDate.setDate(nextDueDate.getDate() + 7);
    else nextDueDate.setMonth(nextDueDate.getMonth() + 1);

    const maturityDate = new Date();
    if (frequency === "DAILY") maturityDate.setDate(maturityDate.getDate() + parsed.tenureMonths);
    else if (frequency === "WEEKLY") maturityDate.setDate(maturityDate.getDate() + parsed.tenureMonths * 7);
    else maturityDate.setMonth(maturityDate.getMonth() + parsed.tenureMonths);
    const count = await RecurringDeposit.countDocuments();

    const rd = await RecurringDeposit.create({
      businessId: generateBusinessId("RD", 2026001 + count),
      customerId: customer._id,
      branchId: customer.branchId,
      agentId: customer.agentId || undefined,
      schemeId: parsed.schemeId || undefined,
      planName: parsed.planName,
      frequency,
      monthlyInstallmentMinor: toMinorUnits(parsed.monthlyInstallment),
      interestRatePercent: parsed.interestRatePercent,
      tenureMonths: parsed.tenureMonths,
      paidInstallments: 1,
      totalDepositedMinor: toMinorUnits(parsed.monthlyInstallment),
      maturityAmountMinor: toMinorUnits(maturityRupees),
      nextDueDate,
      maturityDate,
      status: "PENDING",
      createdBy: session.userId,
    });

    await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "RD_APPROVAL",
      entityType: "RecurringDeposit",
      entityId: rd._id,
      entityLabel: `${rd.businessId} - ${customer.name} (${parsed.planName})`,
      branchId: customer.branchId,
      amountMinor: rd.monthlyInstallmentMinor,
      requestedBy: session.userId,
      requestedByName: session.name,
      history: [{ action: "SUBMITTED", actorId: session.userId, actorName: session.name, timestamp: new Date() }],
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: customer.branchId,
      action: "RD_CREATE",
      module: "RD",
      entityId: String(rd._id),
      details: `Created RD ${rd.businessId} for ${customer.name}`,
    });

    return apiSuccess(rd, "Recurring Deposit application created", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

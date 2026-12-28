import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, DailyDeposit } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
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
        { businessId: { $regex: search, $options: "i" } },
        { planName: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg, totals] = await Promise.all([
      DailyDeposit.find(filter)
        .populate("customerId", "name businessId phone")
        .populate("agentId", "name businessId")
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      DailyDeposit.countDocuments(filter),
      DailyDeposit.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      DailyDeposit.aggregate([
        { $match: branchScope },
        { $group: { _id: null, totalCollectedMinor: { $sum: "$totalDepositedMinor" } } },
      ]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      {
        items,
        statusCounts,
        totalCollectedMinor: totals[0]?.totalCollectedMinor || 0,
      },
      "Daily deposits retrieved",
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
    const customer = await Customer.findById(body.customerId);
    if (!customer) return apiError("Customer not found", 404);
    assertBranchAccess(session, customer.branchId);

    const dailyAmount = Math.max(10, Number(body.dailyAmount || 100));
    const tenureDays = Math.max(7, Math.floor(Number(body.tenureDays || 180)));
    const interestRatePercent = Math.max(0, Number(body.interestRatePercent ?? 6.5));
    const planName = String(body.planName || "Daily Savings Deposit").trim();

    const totalPrincipal = dailyAmount * tenureDays;
    const estInterest = totalPrincipal * (interestRatePercent / 100) * (tenureDays / 365) * 0.5;
    const maturityRupees = Math.round(totalPrincipal + estInterest);
    const maturityDate = new Date();
    maturityDate.setDate(maturityDate.getDate() + tenureDays);

    const count = await DailyDeposit.countDocuments();
    const dd = await DailyDeposit.create({
      businessId: generateBusinessId("DDP", 2026001 + count),
      customerId: customer._id,
      branchId: customer.branchId,
      agentId: customer.agentId || undefined,
      planName,
      dailyAmountMinor: toMinorUnits(dailyAmount),
      interestRatePercent,
      tenureDays,
      collectedDays: 0,
      totalDepositedMinor: 0,
      maturityAmountMinor: toMinorUnits(maturityRupees),
      nextDueDate: new Date(),
      maturityDate,
      status: "PENDING",
      createdBy: session.userId,
    });

    await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "DAILY_DEPOSIT_APPROVAL",
      entityType: "DailyDeposit",
      entityId: dd._id,
      entityLabel: `Daily Deposit ${dd.businessId} - ${customer.name} (₹${dailyAmount}/day × ${tenureDays}d)`,
      branchId: customer.branchId,
      amountMinor: dd.dailyAmountMinor,
      requestedBy: session.userId,
      requestedByName: session.name,
      history: [{ action: "SUBMITTED", actorId: session.userId, actorName: session.name, timestamp: new Date() }],
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: customer.branchId,
      action: "DAILY_DEPOSIT_CREATE",
      module: "DAILY_DEPOSIT",
      entityId: String(dd._id),
      details: `Created Daily Deposit ${dd.businessId} (₹${dailyAmount}/day for ${tenureDays} days)`,
    });

    return apiSuccess(dd, "Daily Deposit created for approval", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

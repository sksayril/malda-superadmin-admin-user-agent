import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, Loan, LoanScheme } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { loanApplicationSchema } from "@/lib/validations";
import { calculateEMI, generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const loanType = request.nextUrl.searchParams.get("loanType") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (loanType) filter.loanType = loanType;
    if (search) {
      filter.$or = [
        { businessId: { $regex: search, $options: "i" } },
        { loanType: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg, schemes, aggTotals] = await Promise.all([
      Loan.find(filter)
        .populate("customerId", "name businessId phone")
        .populate("branchId", "name code")
        .populate("agentId", "name businessId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Loan.countDocuments(filter),
      Loan.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      LoanScheme.find({ status: "ACTIVE" }).lean(),
      Loan.aggregate([
        { $match: branchScope },
        {
          $group: {
            _id: null,
            totalDisbursedMinor: { $sum: "$principalMinor" },
            totalOutstandingMinor: { $sum: "$outstandingMinor" },
          },
        },
      ]),
    ]);

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    return apiSuccess(
      {
        items,
        statusCounts,
        schemes,
        summary: aggTotals[0] || { totalDisbursedMinor: 0, totalOutstandingMinor: 0 },
      },
      "Loans retrieved",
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
    const parsed = loanApplicationSchema.parse(body);

    const customer = await Customer.findById(parsed.customerId);
    if (!customer) return apiError("Customer not found", 404);
    assertBranchAccess(session, customer.branchId);

    const emiRupees = calculateEMI(parsed.principalAmount, parsed.interestRatePercent, parsed.tenureMonths);
    const count = await Loan.countDocuments();

    const loan = await Loan.create({
      businessId: generateBusinessId("LN", 2026001 + count),
      customerId: customer._id,
      branchId: customer.branchId,
      agentId: customer.agentId,
      schemeId: parsed.schemeId || undefined,
      loanType: parsed.loanType,
      principalMinor: toMinorUnits(parsed.principalAmount),
      interestRatePercent: parsed.interestRatePercent,
      tenureMonths: parsed.tenureMonths,
      emiMinor: toMinorUnits(emiRupees),
      processingFeeMinor: toMinorUnits(parsed.processingFee),
      outstandingMinor: toMinorUnits(parsed.principalAmount),
      totalRepaidMinor: 0,
      purpose: parsed.purpose,
      status: "PENDING",
      createdBy: session.userId,
    });

    await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "LOAN_APPROVAL",
      entityType: "Loan",
      entityId: loan._id,
      entityLabel: `${loan.businessId} - ${customer.name} (${parsed.loanType})`,
      branchId: customer.branchId,
      amountMinor: loan.principalMinor,
      requestedBy: session.userId,
      requestedByName: session.name,
      history: [{ action: "SUBMITTED", actorId: session.userId, actorName: session.name, timestamp: new Date() }],
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: customer.branchId,
      action: "LOAN_APPLY",
      module: "LOANS",
      entityId: String(loan._id),
      details: `Submitted loan application ${loan.businessId} for ${customer.name}`,
    });

    return apiSuccess(loan, "Loan application submitted for approval", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, Loan } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { calculateEMI, generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "SUPER_ADMIN"]);
    await connectDB();

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const body = await request.json();
    const loanType = String(body.loanType || "Personal").trim();
    const repaymentFrequency = body.repaymentFrequency === "DAILY" ? "DAILY" : "MONTHLY";
    const principalAmount = Number(body.principalAmount || 0);
    const interestRatePercent = Math.max(1, Math.min(36, Number(body.interestRatePercent || 12)));
    const tenureMonths = Math.max(1, Math.min(240, Math.floor(Number(body.tenureMonths || 12))));
    const tenureDays = Math.max(7, Math.min(730, Math.floor(Number(body.tenureDays || 100))));
    const purpose = String(body.purpose || "").trim();

    if (!Number.isFinite(principalAmount) || principalAmount < 500) {
      return apiError("Loan amount must be at least ₹500", 400);
    }

    const count = await Loan.countDocuments();
    let emiRupees = 0;
    let totalPayableRupees = 0;

    if (repaymentFrequency === "DAILY") {
      const interestRupees = Math.round(principalAmount * (interestRatePercent / 100) * (tenureDays / 365));
      totalPayableRupees = principalAmount + interestRupees;
      emiRupees = Math.ceil(totalPayableRupees / tenureDays);
    } else {
      emiRupees = calculateEMI(principalAmount, interestRatePercent, tenureMonths);
      totalPayableRupees = emiRupees * tenureMonths;
    }

    const loan = await Loan.create({
      businessId: generateBusinessId(repaymentFrequency === "DAILY" ? "DLN" : "LN", 2026001 + count),
      customerId: customer._id,
      branchId: customer.branchId,
      agentId: customer.agentId || undefined,
      loanType: repaymentFrequency === "DAILY" ? "Daily Loan" : loanType,
      repaymentFrequency,
      principalMinor: toMinorUnits(principalAmount),
      interestRatePercent,
      tenureMonths: repaymentFrequency === "DAILY" ? Math.max(1, Math.ceil(tenureDays / 30)) : tenureMonths,
      ...(repaymentFrequency === "DAILY" ? { tenureDays, dailyEmiMinor: toMinorUnits(emiRupees) } : {}),
      emiMinor: toMinorUnits(emiRupees),
      outstandingMinor: toMinorUnits(repaymentFrequency === "DAILY" ? totalPayableRupees : principalAmount),
      paidInstallments: 0,
      purpose,
      status: "PENDING",
      createdBy: session.userId,
    });

    await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "LOAN_APPROVAL",
      entityType: "Loan",
      entityId: loan._id,
      entityLabel: `Customer Loan ${loan.businessId} - ${customer.name} (₹${principalAmount.toLocaleString("en-IN")})`,
      branchId: customer.branchId,
      amountMinor: loan.principalMinor,
      requestedBy: session.userId,
      requestedByName: customer.name,
      remarks: purpose || `Customer self-applied ${loan.loanType} (${repaymentFrequency})`,
      history: [
        {
          action: "SUBMITTED_BY_CUSTOMER",
          actorId: session.userId,
          actorName: customer.name,
          timestamp: new Date(),
        },
      ],
    });

    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: customer.branchId,
      action: "CUSTOMER_LOAN_APPLY",
      module: "LOANS",
      entityId: String(loan._id),
      details: `Customer applied for ${loan.loanType} ₹${principalAmount} (${repaymentFrequency})`,
    });

    return apiSuccess(
      loan,
      `Loan application ${loan.businessId} sent to Branch Admin for approval`,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

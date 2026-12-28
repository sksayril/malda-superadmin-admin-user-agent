import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, FdScheme, FixedDeposit, RdScheme, RecurringDeposit } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { calculateFDMaturity, calculateRDMaturity, generateBusinessId, toMinorUnits } from "@/lib/utils";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "SUPER_ADMIN"]);
    await connectDB();

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const body = await request.json();
    const depositType = String(body.depositType || "").toUpperCase();
    const amount = Number(body.amount || 0);

    if (depositType === "FD") {
      const scheme = await FdScheme.findById(body.schemeId);
      if (!scheme || scheme.status !== "ACTIVE") return apiError("Selected FD plan is not available", 404);

      const minAmt = scheme.minDepositMinor / 100;
      const maxAmt = scheme.maxDepositMinor / 100;
      if (amount < minAmt || amount > maxAmt) {
        return apiError(`Deposit amount must be between ₹${minAmt} and ₹${maxAmt}`, 400);
      }

      const maturity = calculateFDMaturity(amount, scheme.interestRatePercent, scheme.tenureMonths);
      const mDate = new Date();
      mDate.setMonth(mDate.getMonth() + scheme.tenureMonths);
      const count = await FixedDeposit.countDocuments();

      const fd = await FixedDeposit.create({
        businessId: generateBusinessId("FD", 2026001 + count),
        customerId: customer._id,
        branchId: customer.branchId,
        agentId: customer.agentId || undefined,
        schemeId: scheme._id,
        planName: scheme.name,
        depositAmountMinor: toMinorUnits(amount),
        interestRatePercent: scheme.interestRatePercent,
        tenureMonths: scheme.tenureMonths,
        maturityAmountMinor: toMinorUnits(maturity),
        maturityDate: mDate,
        status: "PENDING",
        createdBy: session.userId,
      });

      await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "FD_APPROVAL",
        entityType: "FixedDeposit",
        entityId: fd._id,
        entityLabel: `${fd.businessId} - ${customer.name} (${scheme.name})`,
        branchId: customer.branchId,
        amountMinor: fd.depositAmountMinor,
        requestedBy: session.userId,
        requestedByName: customer.name,
        history: [{ action: "SUBMITTED_BY_CUSTOMER", actorId: session.userId, actorName: customer.name, timestamp: new Date() }],
      });

      return apiSuccess(fd, "FD application submitted for Branch Admin approval", 201);
    }

    if (depositType === "RD") {
      const scheme = await RdScheme.findById(body.schemeId);
      if (!scheme || scheme.status !== "ACTIVE") return apiError("Selected RD plan is not available", 404);

      const minAmt = scheme.minInstallmentMinor / 100;
      const maxAmt = (scheme.maxInstallmentMinor || 10000000) / 100;
      if (amount < minAmt || amount > maxAmt) {
        return apiError(`Installment must be between ₹${minAmt} and ₹${maxAmt}`, 400);
      }

      const maturity = calculateRDMaturity(amount, scheme.interestRatePercent, scheme.tenureMonths);
      const nextDue = new Date();
      if (scheme.frequency === "DAILY") nextDue.setDate(nextDue.getDate() + 1);
      else if (scheme.frequency === "WEEKLY") nextDue.setDate(nextDue.getDate() + 7);
      else nextDue.setMonth(nextDue.getMonth() + 1);

      const mDate = new Date();
      if (scheme.frequency === "DAILY") mDate.setDate(mDate.getDate() + scheme.tenureMonths);
      else if (scheme.frequency === "WEEKLY") mDate.setDate(mDate.getDate() + scheme.tenureMonths * 7);
      else mDate.setMonth(mDate.getMonth() + scheme.tenureMonths);

      const count = await RecurringDeposit.countDocuments();
      const rd = await RecurringDeposit.create({
        businessId: generateBusinessId("RD", 2026001 + count),
        customerId: customer._id,
        branchId: customer.branchId,
        agentId: customer.agentId || undefined,
        schemeId: scheme._id,
        planName: scheme.name,
        frequency: scheme.frequency,
        monthlyInstallmentMinor: toMinorUnits(amount),
        interestRatePercent: scheme.interestRatePercent,
        tenureMonths: scheme.tenureMonths,
        paidInstallments: 1,
        totalDepositedMinor: toMinorUnits(amount),
        maturityAmountMinor: toMinorUnits(maturity),
        nextDueDate: nextDue,
        maturityDate: mDate,
        status: "PENDING",
        createdBy: session.userId,
      });

      await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "RD_APPROVAL",
        entityType: "RecurringDeposit",
        entityId: rd._id,
        entityLabel: `${rd.businessId} - ${customer.name} (${scheme.name})`,
        branchId: customer.branchId,
        amountMinor: rd.monthlyInstallmentMinor,
        requestedBy: session.userId,
        requestedByName: customer.name,
        history: [{ action: "SUBMITTED_BY_CUSTOMER", actorId: session.userId, actorName: customer.name, timestamp: new Date() }],
      });

      return apiSuccess(rd, "RD application submitted for Branch Admin approval", 201);
    }

    return apiError("Invalid deposit type", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Customer, Loan, LoanRepayment } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "SUPER_ADMIN"]);
    await connectDB();

    const body = await request.json();
    const loanId = String(body.loanId || "");
    const upiRef = String(body.upiReference || generateBusinessId("UPI")).trim();

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const loan = await Loan.findOne({ _id: loanId, customerId: customer._id });
    if (!loan) return apiError("Loan not found", 404);
    if (loan.status !== "ACTIVE") return apiError("Loan is not active", 400);

    const emiMinor = loan.dailyEmiMinor || loan.emiMinor;
    const payMinor = Math.min(emiMinor, loan.outstandingMinor);
    const amountRupees = payMinor / 100;

    const txn = await recordFinancialTransaction({
      type: "LOAN_REPAYMENT",
      senderName: `${customer.name} (UPI Online)`,
      receiverName: "Branch Loan Desk",
      amountRupees,
      branchId: loan.branchId,
      customerId: customer._id,
      agentId: loan.agentId,
      description: `Customer Online UPI EMI #${(loan.paidInstallments || 0) + 1} (${upiRef}) for ${loan.businessId}`,
      createdBy: session.userId,
      debitAccountCode: "1001",
      creditAccountCode: "1201",
    });

    await LoanRepayment.create({
      businessId: generateBusinessId("EMI"),
      loanId: loan._id,
      customerId: customer._id,
      branchId: loan.branchId,
      installmentNumber: (loan.paidInstallments || 0) + 1,
      amountMinor: payMinor,
      principalComponentMinor: payMinor,
      interestComponentMinor: 0,
      transactionId: txn._id,
      status: "PAID",
      createdBy: session.userId,
    });

    loan.paidInstallments = (loan.paidInstallments || 0) + 1;
    loan.totalRepaidMinor = (loan.totalRepaidMinor || 0) + payMinor;
    loan.outstandingMinor = Math.max(0, loan.outstandingMinor - payMinor);
    if (loan.outstandingMinor === 0) {
      loan.status = "CLOSED";
    } else {
      const nextDue = new Date();
      if (loan.repaymentFrequency === "DAILY") {
        nextDue.setDate(nextDue.getDate() + 1);
      } else {
        nextDue.setMonth(nextDue.getMonth() + 1);
      }
      loan.nextDueDate = nextDue;
    }
    await loan.save();

    // Note: Customer online UPI payment does NOT deduct Agent's wallet balance.
    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: loan.branchId,
      action: "CUSTOMER_UPI_EMI_PAY",
      module: "LOANS",
      entityId: String(loan._id),
      details: `Customer paid EMI ₹${amountRupees} via UPI (${upiRef}); Agent wallet unchanged`,
    });

    return apiSuccess(loan, `EMI of ₹${amountRupees} paid via UPI successfully`);
  } catch (error) {
    return handleApiError(error);
  }
}

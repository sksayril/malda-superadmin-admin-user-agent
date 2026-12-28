import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, Loan, LoanRepayment } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { creditAgentCommission } from "@/lib/services/commission";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const loan = await Loan.findById(id);
    if (!loan) return apiError("Loan not found", 404);
    assertBranchAccess(session, loan.branchId);

    const customer = await Customer.findById(loan.customerId);

    if (body.action === "APPROVE_DISBURSE") {
      if (loan.status === "ACTIVE" || loan.status === "CLOSED") {
        return apiError("Loan is already active or closed", 400);
      }

      const nextDue = new Date();
      nextDue.setMonth(nextDue.getMonth() + 1);

      loan.status = "ACTIVE";
      loan.approvedBy = session.userId as never;
      loan.disbursedAt = new Date();
      loan.nextDueDate = nextDue;
      loan.updatedBy = session.userId as never;
      await loan.save();

      await Approval.updateOne(
        { entityId: loan._id, status: { $in: ["PENDING", "UNDER_REVIEW"] } },
        {
          $set: { status: "APPROVED", approvedBy: session.userId },
          $push: {
            history: { action: "APPROVED", actorId: session.userId, actorName: session.name, timestamp: new Date() },
          },
        }
      );

      await recordFinancialTransaction({
        type: "LOAN_DISBURSEMENT",
        senderName: "Branch Loan Desk",
        receiverName: customer?.name || "Member",
        amountRupees: loan.principalMinor / 100,
        branchId: loan.branchId,
        customerId: loan.customerId,
        description: `Loan disbursement ${loan.businessId} (Authorized workflow)`,
        createdBy: session.userId,
        debitAccountCode: "1201",
        creditAccountCode: "1001",
      });

      await logAudit({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        branchId: loan.branchId,
        action: "LOAN_DISBURSE",
        module: "LOANS",
        entityId: id,
        details: `Approved & disbursed loan ${loan.businessId}`,
      });

      if (loan.agentId) {
        await creditAgentCommission({
          agentId: loan.agentId,
          branchId: loan.branchId,
          module: loan.repaymentFrequency === "DAILY" ? "DAILY_LOAN" : "LOAN",
          baseAmountMinor: loan.principalMinor,
          referenceLabel: loan.businessId,
          actorId: session.userId,
        });
      }

      return apiSuccess(loan, "Loan approved and disbursed");
    }

    if (body.action === "REJECT") {
      loan.status = "REJECTED";
      loan.updatedBy = session.userId as never;
      await loan.save();

      await Approval.updateOne(
        { entityId: loan._id, status: { $in: ["PENDING", "UNDER_REVIEW"] } },
        { $set: { status: "REJECTED", approvedBy: session.userId, remarks: body.remarks || "Rejected" } }
      );
      return apiSuccess(loan, "Loan rejected");
    }

    if (body.action === "REPAY_EMI") {
      const amountRupees = Number(body.amountRupees || loan.emiMinor / 100);
      const amountMinor = toMinorUnits(amountRupees);
      const count = await LoanRepayment.countDocuments({ loanId: loan._id });

      const txn = await recordFinancialTransaction({
        type: "LOAN_REPAYMENT",
        senderName: customer?.name || "Member",
        receiverName: "Branch Loan Desk",
        amountRupees,
        branchId: loan.branchId,
        customerId: loan.customerId,
        description: `EMI #${count + 1} repayment for ${loan.businessId}`,
        createdBy: session.userId,
        debitAccountCode: "1001",
        creditAccountCode: "1201",
      });

      const interestPart = Math.round(amountMinor * 0.2);
      const principalPart = amountMinor - interestPart;

      await LoanRepayment.create({
        businessId: generateBusinessId("EMI"),
        loanId: loan._id,
        customerId: loan.customerId,
        branchId: loan.branchId,
        installmentNumber: count + 1,
        amountMinor,
        principalComponentMinor: principalPart,
        interestComponentMinor: interestPart,
        transactionId: txn._id,
        status: "PAID",
        createdBy: session.userId,
      });

      loan.totalRepaidMinor += amountMinor;
      loan.outstandingMinor = Math.max(0, loan.outstandingMinor - principalPart);
      if (loan.outstandingMinor === 0) {
        loan.status = "CLOSED";
      } else {
        const nextDue = new Date();
        nextDue.setMonth(nextDue.getMonth() + 1);
        loan.nextDueDate = nextDue;
      }
      await loan.save();

      return apiSuccess(loan, "EMI repayment recorded");
    }

    return apiError("Unsupported loan action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

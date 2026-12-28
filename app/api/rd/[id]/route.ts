import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, RecurringDeposit } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { creditAgentCommission } from "@/lib/services/commission";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const rd = await RecurringDeposit.findById(id);
    if (!rd) return apiError("RD record not found", 404);
    assertBranchAccess(session, rd.branchId);

    const customer = await Customer.findById(rd.customerId);

    if (body.action === "APPROVE") {
      rd.status = "ACTIVE";
      rd.approvedBy = session.userId as never;
      await rd.save();

      await Approval.updateOne(
        { entityId: rd._id, status: { $in: ["PENDING", "UNDER_REVIEW"] } },
        { $set: { status: "APPROVED", approvedBy: session.userId } }
      );

      await recordFinancialTransaction({
        type: "RD_INSTALLMENT",
        senderName: customer?.name || "Member",
        receiverName: "RD Desk",
        amountRupees: rd.monthlyInstallmentMinor / 100,
        branchId: rd.branchId,
        customerId: rd.customerId,
        description: `Initial RD installment ${rd.businessId}`,
        createdBy: session.userId,
        debitAccountCode: "1001",
        creditAccountCode: "2201",
      });

      if (rd.agentId) {
        await creditAgentCommission({
          agentId: rd.agentId,
          branchId: rd.branchId,
          module: "RD",
          baseAmountMinor: rd.monthlyInstallmentMinor,
          referenceLabel: rd.businessId,
          actorId: session.userId,
        });
      }

      return apiSuccess(rd, "RD approved");
    }

    if (body.action === "COLLECT_INSTALLMENT") {
      rd.paidInstallments += 1;
      rd.totalDepositedMinor += rd.monthlyInstallmentMinor;
      const nextDue = new Date(rd.nextDueDate || Date.now());
      if (rd.frequency === "DAILY") nextDue.setDate(nextDue.getDate() + 1);
      else if (rd.frequency === "WEEKLY") nextDue.setDate(nextDue.getDate() + 7);
      else nextDue.setMonth(nextDue.getMonth() + 1);
      rd.nextDueDate = nextDue;
      if (rd.paidInstallments >= rd.tenureMonths) rd.status = "MATURING";
      await rd.save();

      await recordFinancialTransaction({
        type: "RD_INSTALLMENT",
        senderName: customer?.name || "Member",
        receiverName: "RD Desk",
        amountRupees: rd.monthlyInstallmentMinor / 100,
        branchId: rd.branchId,
        customerId: rd.customerId,
        description: `RD installment #${rd.paidInstallments} for ${rd.businessId}`,
        createdBy: session.userId,
        debitAccountCode: "1001",
        creditAccountCode: "2201",
      });

      if (rd.agentId) {
        await creditAgentCommission({
          agentId: rd.agentId,
          branchId: rd.branchId,
          module: "RD",
          baseAmountMinor: rd.monthlyInstallmentMinor,
          referenceLabel: rd.businessId,
          actorId: session.userId,
        });
      }

      return apiSuccess(rd, "RD installment collected");
    }

    return apiError("Invalid RD action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

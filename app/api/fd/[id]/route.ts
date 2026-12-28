import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, FixedDeposit } from "@/models";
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

    const fd = await FixedDeposit.findById(id);
    if (!fd) return apiError("FD record not found", 404);
    assertBranchAccess(session, fd.branchId);

    const customer = await Customer.findById(fd.customerId);

    if (body.action === "APPROVE") {
      fd.status = "ACTIVE";
      fd.startDate = new Date();
      const mDate = new Date();
      mDate.setMonth(mDate.getMonth() + fd.tenureMonths);
      fd.maturityDate = mDate;
      fd.approvedBy = session.userId as never;
      await fd.save();

      await Approval.updateOne(
        { entityId: fd._id, status: { $in: ["PENDING", "UNDER_REVIEW"] } },
        { $set: { status: "APPROVED", approvedBy: session.userId } }
      );

      await recordFinancialTransaction({
        type: "FD_ENTRY",
        senderName: customer?.name || "Member",
        receiverName: "Fixed Deposit Desk",
        amountRupees: fd.depositAmountMinor / 100,
        branchId: fd.branchId,
        customerId: fd.customerId,
        description: `FD booking ${fd.businessId} (${fd.planName})`,
        createdBy: session.userId,
        debitAccountCode: "1001",
        creditAccountCode: "2101",
      });

      if (fd.agentId) {
        await creditAgentCommission({
          agentId: fd.agentId,
          branchId: fd.branchId,
          module: "FD",
          baseAmountMinor: fd.depositAmountMinor,
          referenceLabel: fd.businessId,
          actorId: session.userId,
        });
      }

      return apiSuccess(fd, "FD approved and booked to ledger");
    }

    if (body.action === "CLOSE") {
      fd.status = "CLOSED";
      await fd.save();
      return apiSuccess(fd, "FD closed");
    }

    return apiError("Invalid FD action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Approval, Customer, DailyDeposit, Wallet } from "@/models";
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

    const dd = await DailyDeposit.findById(id);
    if (!dd) return apiError("Daily Deposit record not found", 404);
    assertBranchAccess(session, dd.branchId);

    const customer = await Customer.findById(dd.customerId);

    if (body.action === "APPROVE") {
      dd.status = "ACTIVE";
      dd.approvedBy = session.userId as never;
      dd.nextDueDate = new Date();
      await dd.save();

      await Approval.updateOne(
        { entityId: dd._id, status: { $in: ["PENDING", "UNDER_REVIEW"] } },
        {
          $set: { status: "APPROVED", approvedBy: session.userId },
          $push: {
            history: { action: "APPROVED", actorId: session.userId, actorName: session.name, timestamp: new Date() },
          },
        }
      );

      return apiSuccess(dd, "Daily Deposit approved and active for daily collection");
    }

    if (body.action === "REJECT") {
      dd.status = "REJECTED";
      await dd.save();

      await Approval.updateOne(
        { entityId: dd._id, status: { $in: ["PENDING", "UNDER_REVIEW"] } },
        { $set: { status: "REJECTED", approvedBy: session.userId } }
      );

      return apiSuccess(dd, "Daily Deposit rejected");
    }

    if (body.action === "COLLECT") {
      if (dd.status !== "ACTIVE") return apiError("Daily Deposit must be ACTIVE before collecting", 400);

      const collectMinor = dd.dailyAmountMinor;
      const amountRupees = collectMinor / 100;

      await Promise.all([
        Account.updateOne(
          { customerId: dd.customerId },
          { $inc: { balanceMinor: collectMinor, availableBalanceMinor: collectMinor } }
        ),
        Wallet.updateOne(
          { ownerType: "CUSTOMER", ownerId: dd.customerId },
          { $inc: { balanceMinor: collectMinor, availableBalanceMinor: collectMinor } }
        ),
      ]);

      await recordFinancialTransaction({
        type: "DEPOSIT",
        senderName: customer?.name || "Member",
        receiverName: "Daily Collection Fund",
        amountRupees,
        branchId: dd.branchId,
        customerId: dd.customerId,
        agentId: dd.agentId,
        description: `Daily Deposit collection #${dd.collectedDays + 1} for ${dd.businessId}`,
        createdBy: session.userId,
        debitAccountCode: "1001",
        creditAccountCode: "2201",
      });

      dd.collectedDays += 1;
      dd.totalDepositedMinor += collectMinor;
      const nextDue = new Date();
      nextDue.setDate(nextDue.getDate() + 1);
      dd.nextDueDate = nextDue;
      if (dd.collectedDays >= dd.tenureDays) dd.status = "MATURING";
      await dd.save();

      if (dd.agentId) {
        await creditAgentCommission({
          agentId: dd.agentId,
          branchId: dd.branchId,
          module: "DAILY_LOAN",
          baseAmountMinor: collectMinor,
          referenceLabel: `Daily Deposit ${dd.businessId}`,
          actorId: session.userId,
        });
      }

      return apiSuccess(dd, `Collected ₹${amountRupees} into Daily Collection Fund`);
    }

    if (body.action === "CLOSE") {
      dd.status = "CLOSED";
      await dd.save();
      return apiSuccess(dd, "Daily Deposit closed");
    }

    return apiError("Invalid Daily Deposit action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

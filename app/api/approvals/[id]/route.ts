import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  Account,
  Approval,
  Customer,
  DailyDeposit,
  FixedDeposit,
  KycDocument,
  Loan,
  Membership,
  RecurringDeposit,
  User,
  Wallet,
} from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { approvalActionSchema } from "@/lib/validations";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();
    const parsed = approvalActionSchema.parse(body);

    const approval = await Approval.findById(id);
    if (!approval) return apiError("Approval request not found", 404);
    if (approval.branchId) assertBranchAccess(session, approval.branchId);

    // Enforce Maker-Checker separation of duties
    if (
      parsed.action === "APPROVE" &&
      String(approval.requestedBy) === session.userId &&
      session.role !== "SUPER_ADMIN"
    ) {
      return apiError("Maker-Checker violation: you cannot approve your own request", 403);
    }

    const nextStatus =
      parsed.action === "APPROVE"
        ? "APPROVED"
        : parsed.action === "REJECT"
          ? "REJECTED"
          : parsed.action === "UNDER_REVIEW"
            ? "UNDER_REVIEW"
            : "CANCELLED";

    approval.status = nextStatus;
    if (nextStatus === "UNDER_REVIEW") approval.reviewedBy = session.userId as never;
    if (nextStatus === "APPROVED" || nextStatus === "REJECTED") approval.approvedBy = session.userId as never;
    if (parsed.remarks) approval.remarks = parsed.remarks;
    approval.history.push({
      action: nextStatus,
      actorId: session.userId as never,
      actorName: session.name,
      remarks: parsed.remarks,
      timestamp: new Date(),
    });
    await approval.save();

    // Propagate approval to target entity
    if (nextStatus === "APPROVED" || nextStatus === "REJECTED") {
      if (approval.entityType === "Loan") {
        await Loan.updateOne(
          { _id: approval.entityId },
          {
            $set: {
              status: nextStatus === "APPROVED" ? "ACTIVE" : "REJECTED",
              approvedBy: session.userId,
              ...(nextStatus === "APPROVED" ? { disbursedAt: new Date(), nextDueDate: new Date() } : {}),
            },
          }
        );
      } else if (approval.approvalType === "MATURITY_APPROVAL") {
        if (nextStatus === "APPROVED") {
          const deposit =
            approval.entityType === "FixedDeposit"
              ? await FixedDeposit.findByIdAndUpdate(
                  approval.entityId,
                  { $set: { status: "CLOSED", updatedBy: session.userId } },
                  { new: true }
                )
              : approval.entityType === "RecurringDeposit"
                ? await RecurringDeposit.findByIdAndUpdate(
                    approval.entityId,
                    { $set: { status: "CLOSED", updatedBy: session.userId } },
                    { new: true }
                  )
                : await DailyDeposit.findByIdAndUpdate(
                    approval.entityId,
                    { $set: { status: "CLOSED", updatedBy: session.userId } },
                    { new: true }
                  );
          if (deposit) {
            const payoutMinor = approval.amountMinor || deposit.maturityAmountMinor || 0;
            const customer = await Customer.findById(deposit.customerId);
            if (payoutMinor > 0 && customer) {
              const wallet = await Wallet.findOneAndUpdate(
                { ownerType: "CUSTOMER", ownerId: customer._id },
                {
                  $inc: { balanceMinor: payoutMinor, availableBalanceMinor: payoutMinor },
                  $setOnInsert: {
                    businessId: generateBusinessId("WLT"),
                    ownerType: "CUSTOMER",
                    ownerId: customer._id,
                    ownerName: customer.name,
                    branchId: customer.branchId,
                    pendingBalanceMinor: 0,
                    status: "ACTIVE",
                  },
                },
                { upsert: true, new: true }
              );
              await Account.updateOne(
                { customerId: customer._id },
                { $inc: { balanceMinor: payoutMinor, availableBalanceMinor: payoutMinor } }
              );
              await recordFinancialTransaction({
                type: "DEPOSIT",
                senderName: "Maturity Settlement Desk",
                receiverName: customer.name,
                amountRupees: payoutMinor / 100,
                branchId: customer.branchId,
                customerId: customer._id,
                walletId: wallet._id,
                description: `Approved maturity payout (${deposit.businessId}) credited to wallet`,
                createdBy: session.userId,
                debitAccountCode: "2101",
                creditAccountCode: "2301",
              });
            }
          }
        } else {
          if (approval.entityType === "FixedDeposit") {
            await FixedDeposit.updateOne({ _id: approval.entityId }, { $set: { status: "ACTIVE" } });
          } else if (approval.entityType === "RecurringDeposit") {
            await RecurringDeposit.updateOne({ _id: approval.entityId }, { $set: { status: "ACTIVE" } });
          } else {
            await DailyDeposit.updateOne({ _id: approval.entityId }, { $set: { status: "ACTIVE" } });
          }
        }
      } else if (approval.entityType === "FixedDeposit") {
        await FixedDeposit.updateOne(
          { _id: approval.entityId },
          { $set: { status: nextStatus === "APPROVED" ? "ACTIVE" : "REJECTED", approvedBy: session.userId } }
        );
      } else if (approval.entityType === "RecurringDeposit") {
        await RecurringDeposit.updateOne(
          { _id: approval.entityId },
          { $set: { status: nextStatus === "APPROVED" ? "ACTIVE" : "REJECTED", approvedBy: session.userId } }
        );
      } else if (approval.entityType === "DailyDeposit") {
        await DailyDeposit.updateOne(
          { _id: approval.entityId },
          {
            $set: {
              status: nextStatus === "APPROVED" ? "ACTIVE" : "REJECTED",
              approvedBy: session.userId,
              ...(nextStatus === "APPROVED" ? { nextDueDate: new Date() } : {}),
            },
          }
        );
      } else if (approval.entityType === "Membership") {
        const mem = await Membership.findByIdAndUpdate(
          approval.entityId,
          { $set: { status: nextStatus === "APPROVED" ? "ACTIVE" : "REJECTED", approvedBy: session.userId } },
          { new: true }
        );
        if (mem && nextStatus === "APPROVED") {
          const customer = await Customer.findByIdAndUpdate(
            mem.customerId,
            {
              $set: {
                membershipStatus: "ACTIVE",
                status: "ACTIVE",
                kycStatus: "VERIFIED",
              },
            },
            { new: true }
          );
          if (customer?.userId) {
            await User.updateOne(
              { _id: customer.userId },
              { $set: { status: "ACTIVE", emailVerified: true } }
            );
          }
          await KycDocument.updateMany(
            { customerId: mem.customerId, status: "PENDING" },
            { $set: { status: "APPROVED", verifiedBy: session.userId, verifiedAt: new Date() } }
          );
          if (mem.entryFeeMinor > 0 && customer) {
            const creditMinor = mem.entryFeeMinor;
            const wallet = await Wallet.findOneAndUpdate(
              { ownerType: "CUSTOMER", ownerId: customer._id },
              {
                $inc: { balanceMinor: creditMinor, availableBalanceMinor: creditMinor },
                $setOnInsert: {
                  businessId: generateBusinessId("WLT"),
                  ownerType: "CUSTOMER",
                  ownerId: customer._id,
                  ownerName: customer.name,
                  branchId: customer.branchId,
                  pendingBalanceMinor: 0,
                  status: "ACTIVE",
                },
              },
              { upsert: true, new: true }
            );
            await Account.updateOne(
              { customerId: customer._id },
              { $inc: { balanceMinor: creditMinor, availableBalanceMinor: creditMinor } }
            );
            await recordFinancialTransaction({
              type: "WALLET_RECHARGE",
              senderName: "Membership Wallet Credit",
              receiverName: customer.name,
              amountRupees: creditMinor / 100,
              branchId: customer.branchId,
              customerId: customer._id,
              walletId: wallet._id,
              description: `Membership wallet balance credit (${mem.businessId})`,
              createdBy: session.userId,
              debitAccountCode: "1001",
              creditAccountCode: "2301",
            });
          }
        }
      } else if (approval.entityType === "Customer") {
        const customer = await Customer.findByIdAndUpdate(
          approval.entityId,
          {
            $set: {
              status: nextStatus === "APPROVED" ? "ACTIVE" : "BLOCKED",
              kycStatus: nextStatus === "APPROVED" ? "VERIFIED" : "REJECTED",
            },
          },
          { new: true }
        );
        if (customer?.userId) {
          await User.updateOne(
            { _id: customer.userId },
            {
              $set: {
                status: nextStatus === "APPROVED" ? "ACTIVE" : "BLOCKED",
                ...(nextStatus === "APPROVED" ? { emailVerified: true } : {}),
              },
            }
          );
        }
        await KycDocument.updateMany(
          { customerId: approval.entityId, status: "PENDING" },
          {
            $set: {
              status: nextStatus === "APPROVED" ? "APPROVED" : "REJECTED",
              verifiedBy: session.userId,
              verifiedAt: new Date(),
            },
          }
        );
      } else if (approval.entityType === "Wallet" && approval.amountMinor) {
        const targetWallet = await Wallet.findById(approval.entityId);
        if (
          nextStatus === "APPROVED" &&
          (approval.approvalType === "WALLET_RECHARGE" || targetWallet?.ownerType === "ADMIN") &&
          session.role !== "SUPER_ADMIN"
        ) {
          return apiError("Only Super Admin can approve wallet fund additions or Admin wallet withdrawals", 403);
        }

        if (nextStatus === "APPROVED") {
          const isRecharge = approval.approvalType === "WALLET_RECHARGE";
          if (!isRecharge && targetWallet && targetWallet.availableBalanceMinor < approval.amountMinor) {
            return apiError("Insufficient wallet balance to approve withdrawal", 400);
          }
          const delta = isRecharge ? approval.amountMinor : -approval.amountMinor;
          const wallet = await Wallet.findByIdAndUpdate(
            approval.entityId,
            {
              $inc: {
                pendingBalanceMinor: -approval.amountMinor,
                balanceMinor: delta,
                availableBalanceMinor: delta,
              },
            },
            { new: true }
          );
          if (wallet) {
            await recordFinancialTransaction({
              type: isRecharge ? "WALLET_RECHARGE" : "WITHDRAWAL",
              senderName: isRecharge ? "Treasury" : wallet.ownerName,
              receiverName: isRecharge ? wallet.ownerName : "Treasury",
              amountRupees: approval.amountMinor / 100,
              branchId: wallet.branchId,
              walletId: wallet._id,
              description: `Approved ${approval.approvalType} (${approval.businessId})`,
              createdBy: session.userId,
              debitAccountCode: isRecharge ? "1001" : "2301",
              creditAccountCode: isRecharge ? "2301" : "1001",
            });
          }
        } else {
          await Wallet.updateOne(
            { _id: approval.entityId },
            { $inc: { pendingBalanceMinor: -approval.amountMinor } }
          );
        }
      }
    }

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: approval.branchId,
      action: `APPROVAL_${nextStatus}`,
      module: "APPROVALS",
      entityId: id,
      details: `${nextStatus} request ${approval.businessId} (${approval.entityLabel})`,
    });

    return apiSuccess(approval, `Request ${nextStatus.toLowerCase()}`);
  } catch (error) {
    return handleApiError(error);
  }
}

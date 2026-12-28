import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Wallet } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { walletOperationSchema } from "@/lib/validations";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const ownerType = request.nextUrl.searchParams.get("ownerType") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (ownerType) filter.ownerType = ownerType;
    if (search) {
      filter.$or = [
        { ownerName: { $regex: search, $options: "i" } },
        { businessId: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, summaryAgg] = await Promise.all([
      Wallet.find(filter)
        .populate("branchId", "name code")
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Wallet.countDocuments(filter),
      Wallet.aggregate([
        { $match: branchScope },
        {
          $group: {
            _id: "$ownerType",
            totalBalance: { $sum: "$balanceMinor" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    return apiSuccess(
      { items, summary: summaryAgg },
      "Wallets retrieved",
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
    const parsed = walletOperationSchema.parse(body);

    const wallet = await Wallet.findById(parsed.walletId);
    if (!wallet) return apiError("Wallet not found", 404);
    assertBranchAccess(session, wallet.branchId);
    if (wallet.status !== "ACTIVE") return apiError("Wallet is not active", 400);

    const amountMinor = toMinorUnits(parsed.amount);

    if (
      session.role !== "SUPER_ADMIN" &&
      parsed.operation !== "WITHDRAWAL_REQUEST"
    ) {
      return apiError("Only Super Admin can add or transfer funds to accounts", 403);
    }

    if (parsed.operation === "RECHARGE_REQUEST" || parsed.operation === "WITHDRAWAL_REQUEST") {
      if (parsed.operation === "WITHDRAWAL_REQUEST" && wallet.availableBalanceMinor < amountMinor) {
        return apiError("Insufficient wallet available balance for withdrawal request", 400);
      }
      await Wallet.updateOne({ _id: wallet._id }, { $inc: { pendingBalanceMinor: amountMinor } });
      const approval = await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: parsed.operation === "RECHARGE_REQUEST" ? "WALLET_RECHARGE" : "WITHDRAWAL_APPROVAL",
        entityType: "Wallet",
        entityId: wallet._id,
        entityLabel: `${wallet.ownerName} (${wallet.ownerType} • ${wallet.businessId})`,
        branchId: wallet.branchId,
        amountMinor,
        requestedBy: session.userId,
        requestedByName: session.name,
        remarks: parsed.description,
        history: [{ action: "SUBMITTED", actorId: session.userId, actorName: session.name, timestamp: new Date() }],
      });
      return apiSuccess(
        approval,
        parsed.operation === "WITHDRAWAL_REQUEST"
          ? "Withdrawal request sent to Super Admin for approval"
          : "Wallet recharge request submitted for approval",
        201
      );
    }

    if (parsed.operation === "CREDIT") {
      await Wallet.updateOne(
        { _id: wallet._id },
        { $inc: { balanceMinor: amountMinor, availableBalanceMinor: amountMinor } }
      );
      await recordFinancialTransaction({
        type: "WALLET_RECHARGE",
        senderName: "Branch Treasury",
        receiverName: wallet.ownerName,
        amountRupees: parsed.amount,
        branchId: wallet.branchId,
        walletId: wallet._id,
        description: parsed.description,
        idempotencyKey: parsed.idempotencyKey,
        createdBy: session.userId,
        debitAccountCode: "1001",
        creditAccountCode: "2301",
      });
    } else if (parsed.operation === "DEBIT") {
      if (wallet.availableBalanceMinor < amountMinor) {
        return apiError("Insufficient wallet available balance", 400);
      }
      await Wallet.updateOne(
        { _id: wallet._id },
        { $inc: { balanceMinor: -amountMinor, availableBalanceMinor: -amountMinor } }
      );
      await recordFinancialTransaction({
        type: "WITHDRAWAL",
        senderName: wallet.ownerName,
        receiverName: "Branch Treasury",
        amountRupees: parsed.amount,
        branchId: wallet.branchId,
        walletId: wallet._id,
        description: parsed.description,
        idempotencyKey: parsed.idempotencyKey,
        createdBy: session.userId,
        debitAccountCode: "2301",
        creditAccountCode: "1001",
      });
    } else if (parsed.operation === "TRANSFER") {
      if (!parsed.targetWalletId) return apiError("Target wallet is required", 400);
      const target = await Wallet.findById(parsed.targetWalletId);
      if (!target) return apiError("Target wallet not found", 404);
      assertBranchAccess(session, target.branchId);
      if (wallet.availableBalanceMinor < amountMinor) {
        return apiError("Insufficient wallet available balance", 400);
      }
      await Promise.all([
        Wallet.updateOne(
          { _id: wallet._id },
          { $inc: { balanceMinor: -amountMinor, availableBalanceMinor: -amountMinor } }
        ),
        Wallet.updateOne(
          { _id: target._id },
          { $inc: { balanceMinor: amountMinor, availableBalanceMinor: amountMinor } }
        ),
      ]);
      await recordFinancialTransaction({
        type: "TRANSFER",
        senderName: wallet.ownerName,
        receiverName: target.ownerName,
        amountRupees: parsed.amount,
        branchId: wallet.branchId,
        walletId: wallet._id,
        description: parsed.description,
        idempotencyKey: parsed.idempotencyKey,
        createdBy: session.userId,
        debitAccountCode: "2301",
        creditAccountCode: "2301",
      });
    }

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: wallet.branchId,
      action: `WALLET_${parsed.operation}`,
      module: "WALLETS",
      entityId: String(wallet._id),
      details: `${parsed.operation} of ₹${parsed.amount} on ${wallet.businessId}`,
    });

    const updated = await Wallet.findById(wallet._id);
    return apiSuccess(updated, "Wallet operation completed");
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Customer, Wallet } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "SUPER_ADMIN"]);
    await connectDB();

    const body = await request.json();
    const amountRupees = Number(body.amount || 0);
    const description = String(body.description || "Customer wallet fund deposit");

    if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
      return apiError("Amount must be greater than 0", 400);
    }

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const amountMinor = toMinorUnits(amountRupees);

    const [wallet] = await Promise.all([
      Wallet.findOneAndUpdate(
        { ownerType: "CUSTOMER", ownerId: customer._id },
        {
          $inc: { balanceMinor: amountMinor, availableBalanceMinor: amountMinor },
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
      ),
      Account.findOneAndUpdate(
        { customerId: customer._id },
        {
          $inc: { balanceMinor: amountMinor, availableBalanceMinor: amountMinor },
          $setOnInsert: {
            businessId: generateBusinessId("ACC"),
            customerId: customer._id,
            branchId: customer.branchId,
            accountType: "MEMBER_LEDGER",
            status: "ACTIVE",
          },
        },
        { upsert: true, new: true }
      ),
    ]);

    const txn = await recordFinancialTransaction({
      type: "WALLET_RECHARGE",
      senderName: customer.name,
      receiverName: `${customer.name} Wallet`,
      amountRupees,
      branchId: customer.branchId,
      customerId: customer._id,
      agentId: customer.agentId,
      walletId: wallet._id,
      description,
      createdBy: session.userId,
      debitAccountCode: "1001",
      creditAccountCode: "2301",
    });

    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: customer.branchId,
      action: "CUSTOMER_ADD_FUND",
      module: "WALLETS",
      entityId: String(wallet._id),
      details: `Customer ${customer.businessId} added ₹${amountRupees} to wallet`,
    });

    return apiSuccess({ wallet, transaction: txn }, `₹${amountRupees} added to your wallet`, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

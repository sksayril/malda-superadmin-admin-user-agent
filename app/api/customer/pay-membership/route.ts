import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Customer, Membership, MembershipPlan, Wallet } from "@/models";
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
    const planId = String(body.planId || "");
    const sharesCount = Math.max(1, Math.floor(Number(body.sharesCount || 1)));

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const plan = await MembershipPlan.findById(planId);
    if (!plan) return apiError("Membership plan not found", 404);

    const maxShares = plan.maxShares || 10;
    if (sharesCount > maxShares) {
      return apiError(`Maximum ${maxShares} shares allowed for ${plan.name}`, 400);
    }

    const entryFeeMinor = plan.entryFeeMinor ?? plan.feeMinor ?? 0;
    const perShareMinor = plan.perShareValueMinor ?? 0;
    const shareAmountMinor = sharesCount * perShareMinor;
    const totalFeeMinor = entryFeeMinor + shareAmountMinor;

    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + (plan.validityMonths || 12));

    const membership = await Membership.create({
      businessId: generateBusinessId("MEMB"),
      customerId: customer._id,
      planId: plan._id,
      branchId: customer.branchId,
      sharesCount,
      entryFeeMinor,
      shareAmountMinor,
      feeMinor: totalFeeMinor,
      endDate,
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await Customer.updateOne(
      { _id: customer._id },
      { $set: { membershipStatus: "ACTIVE", membershipFeeMinor: totalFeeMinor } }
    );

    if (entryFeeMinor > 0) {
      await Promise.all([
        Account.updateOne(
          { customerId: customer._id },
          { $inc: { balanceMinor: entryFeeMinor, availableBalanceMinor: entryFeeMinor } }
        ),
        Wallet.findOneAndUpdate(
          { ownerType: "CUSTOMER", ownerId: customer._id },
          {
            $inc: { balanceMinor: entryFeeMinor, availableBalanceMinor: entryFeeMinor },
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
          { upsert: true }
        ),
      ]);
    }

    await recordFinancialTransaction({
      type: "DEPOSIT",
      senderName: customer.name,
      receiverName: "Membership & Share Capital",
      amountRupees: totalFeeMinor / 100,
      branchId: customer.branchId,
      customerId: customer._id,
      agentId: customer.agentId,
      description: `Membership fee & ${sharesCount} shares (${plan.name})`,
      createdBy: session.userId,
      debitAccountCode: "1001",
      creditAccountCode: "4101",
    });

    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: customer.branchId,
      action: "CUSTOMER_MEMBERSHIP_PAID",
      module: "MEMBERSHIP",
      entityId: String(membership._id),
      details: `Customer ${customer.businessId} paid ₹${(totalFeeMinor / 100).toFixed(0)} for ${plan.name} (${sharesCount} shares)`,
    });

    return apiSuccess(membership, "Membership payment completed! Welcome to your dashboard.", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

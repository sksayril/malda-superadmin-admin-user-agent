import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, Membership, MembershipPlan } from "@/models";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();

    const customerId = String(body.customerId || "");
    const planId = String(body.planId || "");
    const sharesCount = Math.max(1, Math.floor(Number(body.sharesCount || 1)));
    const paymentRef = String(body.paymentReference || generateBusinessId("PAY"));

    const [customer, plan] = await Promise.all([
      Customer.findById(customerId),
      MembershipPlan.findById(planId),
    ]);

    if (!customer) return apiError("Customer registration record not found", 404);
    if (!plan) return apiError("Selected membership plan not found", 404);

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
      status: "PENDING",
    });

    await Customer.updateOne(
      { _id: customer._id },
      { $set: { membershipFeeMinor: totalFeeMinor, membershipStatus: "PENDING" } }
    );

    await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "MEMBERSHIP_APPROVAL",
      entityType: "Membership",
      entityId: membership._id,
      entityLabel: `${customer.name} (${customer.businessId}) - ${plan.name} • ${sharesCount} shares • Ref: ${paymentRef}`,
      branchId: customer.branchId,
      amountMinor: totalFeeMinor,
      requestedBy: customer.userId || customer._id,
      requestedByName: customer.name,
      remarks: `Customer signup payment submitted (Ref: ${paymentRef})`,
      history: [
        {
          action: "PAYMENT_SUBMITTED",
          actorId: customer.userId || customer._id,
          actorName: customer.name,
          remarks: `Paid ₹${(totalFeeMinor / 100).toFixed(0)} via ${paymentRef}`,
          timestamp: new Date(),
        },
      ],
    });

    await logAudit({
      actorId: customer.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: customer.branchId,
      action: "CUSTOMER_MEMBERSHIP_PAYMENT",
      module: "MEMBERSHIP",
      entityId: String(membership._id),
      details: `Customer ${customer.businessId} submitted payment (${paymentRef}) for ${plan.name} (${sharesCount} shares)`,
    });

    return apiSuccess(
      {
        membershipId: membership.businessId,
        paymentReference: paymentRef,
        totalFeeMinor,
        status: "PENDING_BRANCH_APPROVAL",
      },
      "Payment recorded! Your registration & KYC have been sent to your Branch Admin for approval.",
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

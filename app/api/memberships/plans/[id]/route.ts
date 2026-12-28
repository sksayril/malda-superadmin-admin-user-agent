import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Membership, MembershipPlan } from "@/models";
import { requireSuperAdmin } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const plan = await MembershipPlan.findById(id);
    if (!plan) return apiError("Membership plan not found", 404);

    const updates: Record<string, unknown> = { updatedBy: session.userId };
    if (body.name) updates.name = String(body.name).trim();
    if (body.entryFeeRupees !== undefined) {
      const minor = toMinorUnits(Number(body.entryFeeRupees));
      updates.entryFeeMinor = minor;
      updates.feeMinor = minor;
    }
    if (body.perShareValueRupees !== undefined) {
      updates.perShareValueMinor = toMinorUnits(Number(body.perShareValueRupees));
    }
    if (body.maxShares !== undefined) {
      updates.maxShares = Math.max(1, Math.floor(Number(body.maxShares)));
    }
    if (body.validityMonths !== undefined) {
      updates.validityMonths = Math.max(1, Math.floor(Number(body.validityMonths)));
    }
    if (body.status) updates.status = body.status;

    const updated = await MembershipPlan.findByIdAndUpdate(id, { $set: updates }, { new: true });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "MEMBERSHIP_PLAN_UPDATE",
      module: "MEMBERSHIP",
      entityId: id,
      details: `Updated membership plan ${updated?.name}`,
    });

    return apiSuccess(updated, "Membership plan updated successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;

    const plan = await MembershipPlan.findById(id);
    if (!plan) return apiError("Membership plan not found", 404);

    const activeCount = await Membership.countDocuments({ planId: plan._id });
    if (activeCount > 0) {
      return apiError(
        `Cannot delete "${plan.name}": ${activeCount} member(s) are currently enrolled in this plan.`,
        409
      );
    }

    await MembershipPlan.deleteOne({ _id: plan._id });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "MEMBERSHIP_PLAN_DELETE",
      module: "MEMBERSHIP",
      entityId: id,
      details: `Deleted membership plan ${plan.name} (${plan.businessId})`,
    });

    return apiSuccess(null, `Membership plan "${plan.name}" deleted`);
  } catch (error) {
    return handleApiError(error);
  }
}

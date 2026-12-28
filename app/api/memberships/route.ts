import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, Membership, MembershipPlan } from "@/models";
import { requireBranchAdmin, requireSuperAdmin } from "@/lib/permissions";
import { resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const branchScope = resolveBranchFilter(session, branchId);
    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;

    const [plans, memberships, total] = await Promise.all([
      MembershipPlan.find().sort({ createdAt: -1 }).lean(),
      Membership.find(filter)
        .populate("customerId", "name businessId phone")
        .populate("planId", "name validityMonths entryFeeMinor perShareValueMinor maxShares")
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Membership.countDocuments(filter),
    ]);

    return apiSuccess(
      { plans, items: memberships },
      "Memberships retrieved",
      200,
      { page, limit, total, totalPages: Math.ceil(total / limit) }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();

    if (body.kind === "PLAN") {
      const session = await requireSuperAdmin();
      const name = String(body.name || "").trim();
      const entryFeeRupees = Number(body.entryFeeRupees ?? body.feeRupees ?? 0);
      const perShareValueRupees = Number(body.perShareValueRupees ?? 100);
      const maxShares = Math.max(1, Math.floor(Number(body.maxShares ?? 10)));
      const validityMonths = Math.max(1, Math.floor(Number(body.validityMonths ?? 12)));

      if (!name || entryFeeRupees < 0 || perShareValueRupees <= 0) {
        return apiError("Plan name, non-negative entry fee, and positive share value are required", 400);
      }

      const entryFeeMinor = toMinorUnits(entryFeeRupees);
      const perShareValueMinor = toMinorUnits(perShareValueRupees);

      const plan = await MembershipPlan.create({
        businessId: generateBusinessId("MPL"),
        name,
        entryFeeMinor,
        perShareValueMinor,
        maxShares,
        feeMinor: entryFeeMinor,
        validityMonths,
        benefits: Array.isArray(body.benefits) && body.benefits.length > 0
          ? body.benefits
          : ["First-time Member Entry", `Up to ${maxShares} Shares`],
        createdBy: session.userId,
      });

      await logAudit({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        action: "MEMBERSHIP_PLAN_CREATE",
        module: "MEMBERSHIP",
        entityId: String(plan._id),
        details: `Created plan ${plan.name}: Entry ₹${entryFeeRupees}, Share ₹${perShareValueRupees}, Max ${maxShares} shares`,
      });

      return apiSuccess(plan, "Membership plan created successfully", 201);
    }

    const session = await requireBranchAdmin();
    const customer = await Customer.findById(body.customerId);
    const plan = await MembershipPlan.findById(body.planId);
    if (!customer || !plan) return apiError("Customer or Plan not found", 404);

    const sharesCount = Math.max(1, Math.floor(Number(body.sharesCount || 1)));
    const maxAllowed = plan.maxShares || 10;
    if (sharesCount > maxAllowed) {
      return apiError(`Maximum ${maxAllowed} shares allowed for ${plan.name}`, 400);
    }

    const entryFeeMinor = plan.entryFeeMinor ?? plan.feeMinor ?? 0;
    const perShareMinor = plan.perShareValueMinor ?? 0;
    const shareAmountMinor = sharesCount * perShareMinor;
    const totalFeeMinor = entryFeeMinor + shareAmountMinor;

    const endDate = new Date();
    endDate.setMonth(endDate.getMonth() + plan.validityMonths);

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
      createdBy: session.userId,
    });

    await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "MEMBERSHIP_APPROVAL",
      entityType: "Membership",
      entityId: membership._id,
      entityLabel: `${customer.name} - ${plan.name} (${sharesCount} shares)`,
      branchId: customer.branchId,
      amountMinor: totalFeeMinor,
      requestedBy: session.userId,
      requestedByName: session.name,
      history: [
        {
          action: "SUBMITTED",
          actorId: session.userId,
          actorName: session.name,
          timestamp: new Date(),
        },
      ],
    });

    return apiSuccess(membership, "Membership application submitted for approval", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Agent, Customer, FixedDeposit, KycDocument, Loan, RecurringDeposit, Transaction, User, Wallet } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAudit } from "@/lib/services/audit";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;

    const customer = await Customer.findById(id)
      .populate("branchId", "name code")
      .populate("agentId", "name businessId")
      .lean();
    if (!customer) return apiError("Member not found", 404);
    assertBranchAccess(session, customer.branchId?._id || customer.branchId);

    const [account, loans, fds, rds, transactions] = await Promise.all([
      Account.findOne({ customerId: id }).lean(),
      Loan.find({ customerId: id }).sort({ createdAt: -1 }).lean(),
      FixedDeposit.find({ customerId: id }).sort({ createdAt: -1 }).lean(),
      RecurringDeposit.find({ customerId: id }).sort({ createdAt: -1 }).lean(),
      Transaction.find({ customerId: id }).sort({ createdAt: -1 }).limit(25).lean(),
    ]);

    return apiSuccess({ customer, account, loans, fds, rds, transactions });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const customer = await Customer.findById(id);
    if (!customer) return apiError("Member not found", 404);
    assertBranchAccess(session, customer.branchId);

    const updates: Record<string, unknown> = { updatedBy: session.userId };
    for (const key of [
      "name",
      "email",
      "phone",
      "address",
      "city",
      "state",
      "status",
      "kycStatus",
      "membershipStatus",
      "nomineeName",
      "nomineeRelation",
    ]) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    if (body.agentId !== undefined) {
      if (body.agentId === "" || body.agentId === null) {
        updates.agentId = null;
      } else {
        const agent = await Agent.findById(body.agentId);
        if (!agent) return apiError("Selected agent not found", 404);
        if (session.role !== "SUPER_ADMIN" && String(agent.branchId) !== String(customer.branchId)) {
          return apiError("Cannot assign an agent from another branch", 403);
        }
        updates.agentId = agent._id;
      }
    }

    if (session.role === "SUPER_ADMIN" && body.branchId && String(body.branchId) !== String(customer.branchId)) {
      updates.branchId = body.branchId;
      await Promise.all([
        Account.updateMany({ customerId: customer._id }, { $set: { branchId: body.branchId } }),
        Wallet.updateMany({ ownerType: "CUSTOMER", ownerId: customer._id }, { $set: { branchId: body.branchId } }),
        KycDocument.updateMany({ customerId: customer._id }, { $set: { branchId: body.branchId } }),
        ...(customer.userId ? [User.updateOne({ _id: customer.userId }, { $set: { branchId: body.branchId } })] : []),
      ]);
    }

    const updated = await Customer.findByIdAndUpdate(id, { $set: updates }, { new: true });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: (updates.branchId as string) || customer.branchId,
      action: "MEMBER_UPDATE",
      module: "CUSTOMERS",
      entityId: id,
      details: `Updated member ${customer.name} (${customer.businessId})`,
    });

    return apiSuccess(updated, "Member updated");
  } catch (error) {
    return handleApiError(error);
  }
}

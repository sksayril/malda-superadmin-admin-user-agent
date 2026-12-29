import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  Account,
  Admin,
  Agent,
  Customer,
  DailyDeposit,
  FixedDeposit,
  KycDocument,
  Loan,
  LoanRepayment,
  Membership,
  RecurringDeposit,
  Transaction,
  Wallet,
} from "@/models";
import { requireAuth } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "AGENT", "BRANCH_ADMIN", "SUPER_ADMIN", "EMPLOYEE"]);
    await connectDB();

    const q = (request.nextUrl.searchParams.get("q") || "").trim();
    const customerIdParam = (request.nextUrl.searchParams.get("customerId") || "").trim();

    let scopeFilter: Record<string, unknown> = {};
    let currentAgentId: unknown = null;

    if (session.role === "CUSTOMER") {
      const selfCustomer = await Customer.findOne({
        $or: [{ userId: session.userId }, { email: session.email }],
      }).lean();
      if (!selfCustomer) return apiError("Customer profile not found", 404);
      scopeFilter = { _id: selfCustomer._id };
    } else if (session.role === "AGENT") {
      const agent = await Agent.findOne({
        $or: [{ userId: session.userId }, { email: session.email }],
      }).lean();
      if (!agent) return apiError("Agent profile not found", 404);
      currentAgentId = agent._id;
      scopeFilter = { agentId: agent._id };
    } else if (session.role !== "SUPER_ADMIN") {
      if (!session.branchId) return apiError("Branch assignment missing", 403);
      scopeFilter = { branchId: session.branchId };
    }

    const searchFilter: Record<string, unknown> = { ...scopeFilter };
    if (q && session.role !== "CUSTOMER") {
      searchFilter.$or = [
        { businessId: { $regex: q, $options: "i" } },
        { name: { $regex: q, $options: "i" } },
        { phone: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
      ];
    }

    const matches = await Customer.find(searchFilter)
      .select("businessId name phone email branchId agentId status kycStatus membershipStatus joinedAt")
      .populate("branchId", "name code city")
      .populate("agentId", "name businessId")
      .sort({ createdAt: -1 })
      .limit(15)
      .lean();

    let targetCustomerId = customerIdParam;
    if (session.role === "CUSTOMER" && matches[0]) {
      targetCustomerId = String(matches[0]._id);
    } else if (!targetCustomerId && q && matches.length > 0) {
      const exact = matches.find((m) => m.businessId.toUpperCase() === q.toUpperCase());
      targetCustomerId = String((exact || matches[0])._id);
    }

    if (!targetCustomerId) {
      return apiSuccess({ matches, selected: null });
    }

    const customer = await Customer.findById(targetCustomerId)
      .populate("branchId", "name code address city state phone email")
      .populate("agentId", "name businessId phone email levelName")
      .lean();

    if (!customer) return apiError("Member not found", 404);

    if (session.role === "AGENT" && String((customer.agentId as { _id?: unknown })?._id || customer.agentId) !== String(currentAgentId)) {
      return apiError("You can only query customers assigned to you", 403);
    }
    if (session.role !== "CUSTOMER" && session.role !== "AGENT" && session.role !== "SUPER_ADMIN") {
      assertBranchAccess(session, (customer.branchId as { _id?: unknown })?._id || customer.branchId);
    }

    const branchObjectId = (customer.branchId as { _id?: unknown })?._id || customer.branchId;

    const [
      branchAdmins,
      account,
      wallet,
      memberships,
      dailyDeposits,
      rds,
      fds,
      loans,
      loanRepayments,
      kycDocuments,
      transactions,
    ] = await Promise.all([
      Admin.find({ branchId: branchObjectId, status: "ACTIVE" })
        .select("businessId name email phone status")
        .lean(),
      Account.findOne({ customerId: customer._id }).lean(),
      Wallet.findOne({ ownerType: "CUSTOMER", ownerId: customer._id }).lean(),
      Membership.find({ customerId: customer._id })
        .populate("planId", "name perShareValueMinor entryFeeMinor")
        .sort({ createdAt: -1 })
        .lean(),
      DailyDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      RecurringDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      FixedDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      Loan.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      LoanRepayment.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(30).lean(),
      KycDocument.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      Transaction.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(30).lean(),
    ]);

    const activeMemberships = memberships.filter((m) => m.status === "ACTIVE");
    const totalSharesCount = activeMemberships.reduce((s, m) => s + (m.sharesCount || 0), 0);
    const totalShareAmountMinor = activeMemberships.reduce((s, m) => s + (m.shareAmountMinor || 0), 0);

    return apiSuccess({
      matches,
      selected: {
        customer,
        branchAdmins,
        account,
        wallet,
        memberships,
        totalSharesCount,
        totalShareAmountMinor,
        dailyDeposits,
        rds,
        fds,
        loans,
        loanRepayments,
        kycDocuments,
        transactions,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

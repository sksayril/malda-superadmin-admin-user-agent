import { connectDB } from "@/lib/mongodb";
import {
  Agent,
  AgentLevel,
  Approval,
  Commission,
  Customer,
  DailyDeposit,
  FdScheme,
  FixedDeposit,
  Loan,
  RdScheme,
  RecurringDeposit,
  Transaction,
  Wallet,
} from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const session = await requireAuth(["AGENT", "SUPER_ADMIN"]);
    await connectDB();

    const agent = await Agent.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    })
      .populate("branchId", "name code city")
      .lean();

    if (!agent) {
      return apiSuccess({
        agent: null,
        wallet: null,
        customers: [],
        loans: [],
        fds: [],
        rds: [],
        dailyDeposits: [],
        fdSchemes: [],
        rdSchemes: [],
        commissions: [],
        transactions: [],
        requests: [],
        levels: [],
        totalCollectionMinor: 0,
      });
    }

    const customers = await Customer.find({ agentId: agent._id }).sort({ createdAt: -1 }).lean();
    const customerIds = customers.map((c) => c._id);

    const [wallet, loans, fds, rds, dailyDeposits, fdSchemes, rdSchemes, commissions, transactions, requests, levels, colAgg] =
      await Promise.all([
        Wallet.findOne({ ownerType: "AGENT", ownerId: agent._id }).lean(),
        Loan.find({ agentId: agent._id }).populate("customerId", "name businessId phone").sort({ createdAt: -1 }).lean(),
        FixedDeposit.find({ $or: [{ agentId: agent._id }, { customerId: { $in: customerIds } }] })
          .populate("customerId", "name businessId phone")
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
        RecurringDeposit.find({ $or: [{ agentId: agent._id }, { customerId: { $in: customerIds } }] })
          .populate("customerId", "name businessId phone")
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
        DailyDeposit.find({ $or: [{ agentId: agent._id }, { customerId: { $in: customerIds } }] })
          .populate("customerId", "name businessId phone")
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
        FdScheme.find({ status: "ACTIVE" }).sort({ createdAt: -1 }).lean(),
        RdScheme.find({ status: "ACTIVE" }).sort({ createdAt: -1 }).lean(),
        Commission.find({ agentId: agent._id }).sort({ createdAt: -1 }).limit(20).lean(),
        Transaction.find({ $or: [{ agentId: agent._id }, { walletId: { $exists: true }, senderName: agent.name }] })
          .sort({ createdAt: -1 })
          .limit(25)
          .lean(),
        Approval.find({ requestedBy: session.userId }).sort({ createdAt: -1 }).limit(20).lean(),
        AgentLevel.find({ status: "ACTIVE" }).sort({ minCollectionMinor: 1 }).lean(),
        Transaction.aggregate([
          {
            $match: {
              agentId: agent._id,
              type: { $in: ["LOAN_REPAYMENT", "RD_INSTALLMENT", "FD_ENTRY", "DEPOSIT"] },
            },
          },
          { $group: { _id: null, total: { $sum: "$amountMinor" } } },
        ]),
      ]);

    return apiSuccess({
      agent,
      wallet,
      customers,
      loans,
      fds,
      rds,
      dailyDeposits,
      fdSchemes,
      rdSchemes,
      commissions,
      transactions,
      requests,
      levels,
      totalCollectionMinor: colAgg[0]?.total || 0,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

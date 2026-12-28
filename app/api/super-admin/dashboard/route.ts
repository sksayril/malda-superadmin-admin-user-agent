import { connectDB } from "@/lib/mongodb";
import {
  Admin,
  Agent,
  Approval,
  AuditLog,
  Branch,
  ChartOfAccount,
  Customer,
  Employee,
  FixedDeposit,
  Loan,
  RecurringDeposit,
  Transaction,
  Wallet,
} from "@/models";
import { requireSuperAdmin } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    await requireSuperAdmin();
    await connectDB();

    const [
      totalBranches,
      activeBranches,
      totalAdmins,
      totalEmployees,
      totalAgents,
      totalMembers,
      pendingApprovals,
      loanAgg,
      fdAgg,
      rdAgg,
      walletAgg,
      txnAgg,
      coaAgg,
      loanStatusAgg,
      branchPerf,
      approvalCounts,
      recentLogs,
      monthlyTxns,
    ] = await Promise.all([
      Branch.countDocuments(),
      Branch.countDocuments({ status: "ACTIVE" }),
      Admin.countDocuments(),
      Employee.countDocuments(),
      Agent.countDocuments(),
      Customer.countDocuments(),
      Approval.countDocuments({ status: { $in: ["PENDING", "UNDER_REVIEW"] } }),
      Loan.aggregate([
        {
          $group: {
            _id: null,
            totalPrincipal: { $sum: "$principalMinor" },
            totalOutstanding: { $sum: "$outstandingMinor" },
            count: { $sum: 1 },
          },
        },
      ]),
      FixedDeposit.aggregate([
        { $group: { _id: null, totalDeposit: { $sum: "$depositAmountMinor" }, count: { $sum: 1 } } },
      ]),
      RecurringDeposit.aggregate([
        { $group: { _id: null, totalDeposit: { $sum: "$totalDepositedMinor" }, count: { $sum: 1 } } },
      ]),
      Wallet.aggregate([
        {
          $group: {
            _id: "$ownerType",
            totalBalance: { $sum: "$balanceMinor" },
          },
        },
      ]),
      Transaction.aggregate([
        {
          $group: {
            _id: "$type",
            totalAmount: { $sum: "$amountMinor" },
            count: { $sum: 1 },
          },
        },
      ]),
      ChartOfAccount.aggregate([
        {
          $group: {
            _id: "$category",
            totalBalance: { $sum: "$balanceMinor" },
          },
        },
      ]),
      Loan.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Branch.aggregate([
        { $sort: { createdAt: 1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: "customers",
            localField: "_id",
            foreignField: "branchId",
            as: "members",
          },
        },
        {
          $lookup: {
            from: "loans",
            localField: "_id",
            foreignField: "branchId",
            as: "loans",
          },
        },
        {
          $lookup: {
            from: "fixedDeposits",
            localField: "_id",
            foreignField: "branchId",
            as: "fds",
          },
        },
        {
          $lookup: {
            from: "transactions",
            localField: "_id",
            foreignField: "branchId",
            as: "txns",
          },
        },
        {
          $project: {
            name: 1,
            code: 1,
            memberCount: { $size: "$members" },
            loanMinor: { $sum: "$loans.principalMinor" },
            fdMinor: { $sum: "$fds.depositAmountMinor" },
            collectionMinor: { $sum: "$txns.amountMinor" },
          },
        },
      ]),
      Approval.aggregate([
        { $match: { status: { $in: ["PENDING", "UNDER_REVIEW"] } } },
        { $group: { _id: "$approvalType", count: { $sum: 1 } } },
      ]),
      AuditLog.find().sort({ createdAt: -1 }).limit(6).lean(),
      Transaction.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
            collection: {
              $sum: {
                $cond: [
                  { $in: ["$type", ["DEPOSIT", "LOAN_REPAYMENT", "FD_ENTRY", "RD_INSTALLMENT", "WALLET_RECHARGE"]] },
                  "$amountMinor",
                  0,
                ],
              },
            },
            disbursement: {
              $sum: {
                $cond: [{ $in: ["$type", ["WITHDRAWAL", "LOAN_DISBURSEMENT"]] }, "$amountMinor", 0],
              },
            },
          },
        },
        { $sort: { _id: 1 } },
        { $limit: 12 },
      ]),
    ]);

    const walletMap = Object.fromEntries(walletAgg.map((w) => [w._id, w.totalBalance]));
    const coaMap = Object.fromEntries(coaAgg.map((c) => [c._id, c.totalBalance]));
    const totalIncomeMinor = coaMap.INCOME || 0;
    const totalExpenseMinor = coaMap.EXPENSE || 0;
    const totalTransactionsCount = txnAgg.reduce((acc, t) => acc + t.count, 0);
    const totalCollectionMinor = txnAgg
      .filter((t) => ["DEPOSIT", "LOAN_REPAYMENT", "FD_ENTRY", "RD_INSTALLMENT", "WALLET_RECHARGE"].includes(t._id))
      .reduce((acc, t) => acc + t.totalAmount, 0);

    return apiSuccess({
      kpis: {
        totalBranches,
        activeBranches,
        totalAdmins,
        totalEmployees,
        totalAgents,
        totalMembers,
        pendingApprovals,
        totalLoanPortfolioMinor: loanAgg[0]?.totalPrincipal || 0,
        totalLoanOutstandingMinor: loanAgg[0]?.totalOutstanding || 0,
        totalLoansCount: loanAgg[0]?.count || 0,
        totalFdPortfolioMinor: fdAgg[0]?.totalDeposit || 0,
        totalFdCount: fdAgg[0]?.count || 0,
        totalRdPortfolioMinor: rdAgg[0]?.totalDeposit || 0,
        totalRdCount: rdAgg[0]?.count || 0,
        agentWalletBalanceMinor: walletMap.AGENT || 0,
        adminWalletBalanceMinor: walletMap.ADMIN || 0,
        totalTransactionsCount,
        totalCollectionMinor,
        totalIncomeMinor,
        totalExpenseMinor,
        netProfitMinor: totalIncomeMinor - totalExpenseMinor,
      },
      charts: {
        monthlyTrend: monthlyTxns.map((m) => ({
          label: m._id,
          collection: Math.round(m.collection / 100),
          disbursement: Math.round(m.disbursement / 100),
        })),
        loanStatus: loanStatusAgg.map((s) => ({ status: s._id, count: s.count })),
      },
      branchPerformance: branchPerf,
      approvalCounts,
      recentLogs,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

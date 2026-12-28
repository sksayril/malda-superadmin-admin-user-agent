import mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import {
  Agent,
  Approval,
  Complaint,
  Customer,
  Employee,
  FixedDeposit,
  Loan,
  PinRecord,
  RecurringDeposit,
  Transaction,
  Wallet,
} from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    if (!session.branchId && session.role !== "SUPER_ADMIN") {
      return apiSuccess({
        kpis: {},
        charts: { monthlyTrend: [], portfolioBreakdown: [] },
        recentTransactions: [],
        pendingApprovalsByType: [],
      });
    }

    const branchMatch = session.branchId
      ? { branchId: new mongoose.Types.ObjectId(session.branchId) }
      : {};

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      totalMembers,
      verifiedKyc,
      totalAgents,
      totalEmployees,
      activePins,
      loanAgg,
      fdAgg,
      rdAgg,
      adminWalletAgg,
      todayCollectionAgg,
      todayDisbursementAgg,
      pendingApprovals,
      openComplaints,
      monthlyTxns,
      recentTransactions,
      pendingApprovalsByType,
    ] = await Promise.all([
      Customer.countDocuments(branchMatch),
      Customer.countDocuments({ ...branchMatch, kycStatus: "VERIFIED" }),
      Agent.countDocuments(branchMatch),
      Employee.countDocuments(branchMatch),
      PinRecord.countDocuments({ ...branchMatch, status: "ACTIVE" }),
      Loan.aggregate([
        { $match: branchMatch },
        { $group: { _id: null, totalMinor: { $sum: "$principalMinor" }, count: { $sum: 1 } } },
      ]),
      FixedDeposit.aggregate([
        { $match: branchMatch },
        { $group: { _id: null, totalMinor: { $sum: "$depositAmountMinor" }, count: { $sum: 1 } } },
      ]),
      RecurringDeposit.aggregate([
        { $match: branchMatch },
        { $group: { _id: null, totalMinor: { $sum: "$totalDepositedMinor" }, count: { $sum: 1 } } },
      ]),
      Wallet.aggregate([
        { $match: { ...branchMatch, ownerType: "ADMIN" } },
        { $group: { _id: null, totalMinor: { $sum: "$balanceMinor" } } },
      ]),
      Transaction.aggregate([
        {
          $match: {
            ...branchMatch,
            createdAt: { $gte: startOfToday },
            type: { $in: ["DEPOSIT", "LOAN_REPAYMENT", "FD_ENTRY", "RD_INSTALLMENT", "WALLET_RECHARGE"] },
          },
        },
        { $group: { _id: null, totalMinor: { $sum: "$amountMinor" } } },
      ]),
      Transaction.aggregate([
        {
          $match: {
            ...branchMatch,
            createdAt: { $gte: startOfToday },
            type: { $in: ["WITHDRAWAL", "LOAN_DISBURSEMENT"] },
          },
        },
        { $group: { _id: null, totalMinor: { $sum: "$amountMinor" } } },
      ]),
      Approval.countDocuments({ ...branchMatch, status: { $in: ["PENDING", "UNDER_REVIEW"] } }),
      Complaint.countDocuments({ ...branchMatch, status: { $in: ["OPEN", "IN_PROGRESS"] } }),
      Transaction.aggregate([
        { $match: branchMatch },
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
      Transaction.find(branchMatch).sort({ createdAt: -1 }).limit(6).lean(),
      Approval.aggregate([
        { $match: { ...branchMatch, status: { $in: ["PENDING", "UNDER_REVIEW"] } } },
        { $group: { _id: "$approvalType", count: { $sum: 1 } } },
      ]),
    ]);

    const loansMinor = loanAgg[0]?.totalMinor || 0;
    const fdMinor = fdAgg[0]?.totalMinor || 0;
    const rdMinor = rdAgg[0]?.totalMinor || 0;
    const walletMinor = adminWalletAgg[0]?.totalMinor || 0;

    return apiSuccess({
      kpis: {
        totalMembers,
        verifiedKyc,
        totalAgents,
        totalEmployees,
        activePins,
        totalLoansCount: loanAgg[0]?.count || 0,
        totalLoansMinor: loansMinor,
        totalFdCount: fdAgg[0]?.count || 0,
        totalFdMinor: fdMinor,
        totalRdCount: rdAgg[0]?.count || 0,
        totalRdMinor: rdMinor,
        adminWalletBalanceMinor: walletMinor,
        todayCollectionMinor: todayCollectionAgg[0]?.totalMinor || 0,
        todayDisbursementMinor: todayDisbursementAgg[0]?.totalMinor || 0,
        pendingApprovals,
        openComplaints,
      },
      charts: {
        monthlyTrend: monthlyTxns.map((m) => ({
          label: m._id,
          collection: Math.round(m.collection / 100),
          disbursement: Math.round(m.disbursement / 100),
        })),
        portfolioBreakdown: [
          { name: "Loans", value: Math.round(loansMinor / 100), color: "#2563EB" },
          { name: "Fixed Deposit", value: Math.round(fdMinor / 100), color: "#10B981" },
          { name: "Recurring Deposit", value: Math.round(rdMinor / 100), color: "#F59E0B" },
          { name: "Admin Wallet", value: Math.round(walletMinor / 100), color: "#8B5CF6" },
        ],
      },
      recentTransactions,
      pendingApprovalsByType,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

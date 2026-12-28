import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Customer, FixedDeposit, Loan, RecurringDeposit, Transaction, Wallet } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter } from "@/lib/branch-access";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const branchScope = resolveBranchFilter(session, request.nextUrl.searchParams.get("branchId"));
    const from = request.nextUrl.searchParams.get("from");
    const to = request.nextUrl.searchParams.get("to");

    const dateFilter: Record<string, unknown> = {};
    if (from || to) {
      dateFilter.createdAt = {
        ...(from ? { $gte: new Date(from) } : {}),
        ...(to ? { $lte: new Date(to) } : {}),
      };
    }

    const match = { ...branchScope, ...dateFilter };

    const [txnsByType, loanStats, fdStats, rdStats, memberCount, walletStats] = await Promise.all([
      Transaction.aggregate([
        { $match: match },
        { $group: { _id: "$type", totalMinor: { $sum: "$amountMinor" }, count: { $sum: 1 } } },
      ]),
      Loan.aggregate([
        { $match: branchScope },
        {
          $group: {
            _id: "$status",
            principalMinor: { $sum: "$principalMinor" },
            outstandingMinor: { $sum: "$outstandingMinor" },
            count: { $sum: 1 },
          },
        },
      ]),
      FixedDeposit.aggregate([
        { $match: branchScope },
        { $group: { _id: "$status", totalMinor: { $sum: "$depositAmountMinor" }, count: { $sum: 1 } } },
      ]),
      RecurringDeposit.aggregate([
        { $match: branchScope },
        { $group: { _id: "$status", totalMinor: { $sum: "$totalDepositedMinor" }, count: { $sum: 1 } } },
      ]),
      Customer.countDocuments(branchScope),
      Wallet.aggregate([
        { $match: branchScope },
        { $group: { _id: "$ownerType", totalMinor: { $sum: "$balanceMinor" }, count: { $sum: 1 } } },
      ]),
    ]);

    return apiSuccess({
      txnsByType,
      loanStats,
      fdStats,
      rdStats,
      memberCount,
      walletStats,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

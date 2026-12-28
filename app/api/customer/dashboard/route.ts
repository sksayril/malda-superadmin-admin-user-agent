import { connectDB } from "@/lib/mongodb";
import { Account, Customer, DailyDeposit, FdScheme, FixedDeposit, Loan, RdScheme, RecurringDeposit, Transaction, Wallet } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const session = await requireAuth(["CUSTOMER", "SUPER_ADMIN"]);
    await connectDB();

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    })
      .populate("branchId", "name code city")
      .lean();

    if (!customer) {
      return apiSuccess({ customer: null, account: null, loans: [], fds: [], rds: [], dailyDeposits: [], fdSchemes: [], rdSchemes: [], transactions: [] });
    }

    const [account, wallet, loans, fds, rds, dailyDeposits, fdSchemes, rdSchemes, transactions] = await Promise.all([
      Account.findOne({ customerId: customer._id }).lean(),
      Wallet.findOne({ ownerType: "CUSTOMER", ownerId: customer._id }).lean(),
      Loan.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      FixedDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      RecurringDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      DailyDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      FdScheme.find({ status: "ACTIVE" }).sort({ createdAt: -1 }).lean(),
      RdScheme.find({ status: "ACTIVE" }).sort({ createdAt: -1 }).lean(),
      Transaction.find({ customerId: customer._id }).sort({ createdAt: -1 }).limit(15).lean(),
    ]);

    return apiSuccess({ customer, account, wallet, loans, fds, rds, dailyDeposits, fdSchemes, rdSchemes, transactions });
  } catch (error) {
    return handleApiError(error);
  }
}

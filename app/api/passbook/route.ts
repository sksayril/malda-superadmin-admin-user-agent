import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  Account,
  Customer,
  FixedDeposit,
  Loan,
  Membership,
  RecurringDeposit,
  SystemSetting,
  Transaction,
  Wallet,
} from "@/models";
import { requireAuth } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";

const DEBIT_TYPES = new Set([
  "WITHDRAWAL",
  "CUSTOMER_TRANSFER",
  "AGENT_TRANSFER",
  "TRANSFER",
  "LOAN_REPAYMENT",
  "FD_ENTRY",
  "RD_INSTALLMENT",
  "MEMBERSHIP_FEE",
]);

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "BRANCH_ADMIN", "SUPER_ADMIN", "EMPLOYEE"]);
    await connectDB();

    const customerIdParam = request.nextUrl.searchParams.get("customerId") || "";

    const customer =
      session.role === "CUSTOMER"
        ? await Customer.findOne({ $or: [{ userId: session.userId }, { email: session.email }] })
            .populate("branchId", "name code address city state phone email")
            .populate("agentId", "name businessId phone")
            .lean()
        : await Customer.findById(customerIdParam)
            .populate("branchId", "name code address city state phone email")
            .populate("agentId", "name businessId phone")
            .lean();

    if (!customer) return apiError("Customer not found", 404);

    if (session.role !== "CUSTOMER" && session.role !== "SUPER_ADMIN") {
      assertBranchAccess(session, (customer.branchId as { _id?: unknown })?._id || customer.branchId);
    }

    const [globalSetting, account, wallet, txns, loans, fds, rds, memberships] = await Promise.all([
      SystemSetting.findOne({ scope: "GLOBAL" }).lean(),
      Account.findOne({ customerId: customer._id }).lean(),
      Wallet.findOne({ ownerType: "CUSTOMER", ownerId: customer._id }).lean(),
      Transaction.find({ customerId: customer._id }).sort({ createdAt: 1 }).lean(),
      Loan.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      FixedDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      RecurringDeposit.find({ customerId: customer._id }).sort({ createdAt: -1 }).lean(),
      Membership.find({ customerId: customer._id, status: "ACTIVE" }).lean(),
    ]);

    const totalSharesCount = memberships.reduce((s, m) => s + (m.sharesCount || 0), 0);
    const totalShareAmountMinor = memberships.reduce((s, m) => s + (m.shareAmountMinor || 0), 0);

    const organizationName = globalSetting?.organizationName?.trim() || "Jana Kalyan Samiti";

    // Compute chronological running balance aligned to current account/wallet balance
    const currentBalanceMinor = account?.balanceMinor ?? wallet?.balanceMinor ?? 0;
    const classified = txns.map((t) => {
      const isCredit =
        t.type === "DEPOSIT" ||
        t.type === "WALLET_RECHARGE" ||
        t.type === "LOAN_DISBURSEMENT" ||
        t.type === "REFUND" ||
        t.type === "REVERSAL" ||
        (t.receiverName && t.receiverName.toLowerCase().includes(customer.name.toLowerCase()) && !DEBIT_TYPES.has(t.type));

      const debitMinor = isCredit ? 0 : t.amountMinor;
      const creditMinor = isCredit ? t.amountMinor : 0;
      return {
        _id: String(t._id),
        businessId: t.businessId,
        referenceNumber: t.referenceNumber,
        date: t.createdAt,
        type: t.type,
        particulars: t.description || `${t.type.replace(/_/g, " ")} (${t.senderName} → ${t.receiverName})`,
        debitMinor,
        creditMinor,
        status: t.status,
      };
    });

    const netDeltaMinor = classified.reduce((sum, e) => sum + e.creditMinor - e.debitMinor, 0);
    let runningBalance = currentBalanceMinor - netDeltaMinor;
    const entries = classified.map((e) => {
      runningBalance += e.creditMinor - e.debitMinor;
      return {
        ...e,
        balanceMinor: runningBalance,
      };
    });

    return apiSuccess({
      organizationName,
      customer,
      account,
      wallet,
      currentBalanceMinor,
      entries,
      loans,
      fds,
      rds,
      totalSharesCount,
      totalShareAmountMinor,
      generatedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

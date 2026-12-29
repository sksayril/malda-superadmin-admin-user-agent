import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Customer, Loan, LoanRepayment, PinRecord, Wallet } from "@/models";
import { verifyPassword } from "@/lib/auth";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "SUPER_ADMIN"]);
    await connectDB();

    const body = await request.json();
    const loanId = String(body.loanId || "");
    const paymentMethod = body.paymentMethod === "WALLET" ? "WALLET" : "UPI";
    const upiRef = String(body.upiReference || generateBusinessId("UPI")).trim();
    const pin = String(body.pin || "").trim();

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const loan = await Loan.findOne({ _id: loanId, customerId: customer._id });
    if (!loan) return apiError("Loan not found", 404);
    if (loan.status !== "ACTIVE") return apiError("Loan is not active", 400);

    const emiMinor = loan.dailyEmiMinor || loan.emiMinor;
    const payMinor = Math.min(emiMinor, loan.outstandingMinor);
    const amountRupees = payMinor / 100;

    let walletId: unknown = undefined;
    if (paymentMethod === "WALLET") {
      if (!/^\d{4,6}$/.test(pin)) {
        return apiError("Valid 4-6 digit Transaction PIN is required for My Wallet payment", 400);
      }
      const pinRecord = await PinRecord.findOne({ userId: session.userId });
      if (!pinRecord) {
        return apiError("Please create your Transaction PIN first (in Transfer My Money)", 400);
      }
      if (pinRecord.status === "LOCKED") {
        return apiError("Your Transaction PIN is locked. Contact Branch Admin to unlock.", 403);
      }
      const pinValid = await verifyPassword(pin, pinRecord.pinHash);
      if (!pinValid) {
        const nextFails = (pinRecord.failedAttempts || 0) + 1;
        await PinRecord.updateOne(
          { _id: pinRecord._id },
          { $set: { failedAttempts: nextFails, ...(nextFails >= 5 ? { status: "LOCKED" } : {}) } }
        );
        return apiError(nextFails >= 5 ? "PIN locked after 5 failed attempts" : "Incorrect Transaction PIN", 401);
      }
      if (pinRecord.failedAttempts > 0) {
        await PinRecord.updateOne({ _id: pinRecord._id }, { $set: { failedAttempts: 0 } });
      }

      const wallet = await Wallet.findOne({ ownerType: "CUSTOMER", ownerId: customer._id });
      if (!wallet || wallet.availableBalanceMinor < payMinor) {
        return apiError(
          `Insufficient My Wallet balance (₹${((wallet?.availableBalanceMinor || 0) / 100).toFixed(2)}) for ₹${amountRupees} EMI`,
          400
        );
      }
      walletId = wallet._id;
      await Promise.all([
        Wallet.updateOne(
          { _id: wallet._id },
          { $inc: { balanceMinor: -payMinor, availableBalanceMinor: -payMinor } }
        ),
        Account.updateOne(
          { customerId: customer._id },
          { $inc: { balanceMinor: -payMinor, availableBalanceMinor: -payMinor } }
        ),
      ]);
    }

    const txn = await recordFinancialTransaction({
      type: "LOAN_REPAYMENT",
      senderName: paymentMethod === "WALLET" ? `${customer.name} (My Wallet)` : `${customer.name} (UPI Online)`,
      receiverName: "Branch Loan Desk",
      amountRupees,
      branchId: loan.branchId,
      customerId: customer._id,
      agentId: loan.agentId,
      walletId: walletId as never,
      description:
        paymentMethod === "WALLET"
          ? `Customer My Wallet EMI #${(loan.paidInstallments || 0) + 1} for ${loan.businessId}`
          : `Customer Online UPI EMI #${(loan.paidInstallments || 0) + 1} (${upiRef}) for ${loan.businessId}`,
      createdBy: session.userId,
      debitAccountCode: paymentMethod === "WALLET" ? "2301" : "1001",
      creditAccountCode: "1201",
    });

    await LoanRepayment.create({
      businessId: generateBusinessId("EMI"),
      loanId: loan._id,
      customerId: customer._id,
      branchId: loan.branchId,
      installmentNumber: (loan.paidInstallments || 0) + 1,
      amountMinor: payMinor,
      principalComponentMinor: payMinor,
      interestComponentMinor: 0,
      transactionId: txn._id,
      status: "PAID",
      createdBy: session.userId,
    });

    loan.paidInstallments = (loan.paidInstallments || 0) + 1;
    loan.totalRepaidMinor = (loan.totalRepaidMinor || 0) + payMinor;
    loan.outstandingMinor = Math.max(0, loan.outstandingMinor - payMinor);
    if (loan.outstandingMinor === 0) {
      loan.status = "CLOSED";
    } else {
      const nextDue = new Date();
      if (loan.repaymentFrequency === "DAILY") {
        nextDue.setDate(nextDue.getDate() + 1);
      } else {
        nextDue.setMonth(nextDue.getMonth() + 1);
      }
      loan.nextDueDate = nextDue;
    }
    await loan.save();

    // Note: Customer online UPI / My Wallet payment does NOT deduct Agent's wallet balance.
    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: loan.branchId,
      action: paymentMethod === "WALLET" ? "CUSTOMER_WALLET_EMI_PAY" : "CUSTOMER_UPI_EMI_PAY",
      module: "LOANS",
      entityId: String(loan._id),
      details:
        paymentMethod === "WALLET"
          ? `Customer paid EMI ₹${amountRupees} from My Wallet`
          : `Customer paid EMI ₹${amountRupees} via UPI (${upiRef}); Agent wallet unchanged`,
    });

    return apiSuccess(
      loan,
      paymentMethod === "WALLET"
        ? `EMI of ₹${amountRupees} paid from My Wallet successfully`
        : `EMI of ₹${amountRupees} paid via UPI successfully`
    );
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Customer, DailyDeposit, Wallet } from "@/models";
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
    const dailyDepositId = String(body.dailyDepositId || "");
    const upiRef = String(body.upiReference || generateBusinessId("UPI")).trim();

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const dd = await DailyDeposit.findOne({ _id: dailyDepositId, customerId: customer._id });
    if (!dd) return apiError("Daily Deposit account not found", 404);
    if (dd.status !== "ACTIVE") return apiError("Daily Deposit is not active", 400);

    const payMinor = dd.dailyAmountMinor;
    const amountRupees = payMinor / 100;

    await Promise.all([
      Account.updateOne(
        { customerId: customer._id },
        { $inc: { balanceMinor: payMinor, availableBalanceMinor: payMinor } }
      ),
      Wallet.updateOne(
        { ownerType: "CUSTOMER", ownerId: customer._id },
        { $inc: { balanceMinor: payMinor, availableBalanceMinor: payMinor } }
      ),
    ]);

    await recordFinancialTransaction({
      type: "DEPOSIT",
      senderName: `${customer.name} (UPI Online)`,
      receiverName: "Daily Collection Fund",
      amountRupees,
      branchId: dd.branchId,
      customerId: customer._id,
      agentId: dd.agentId,
      description: `Customer Online UPI Daily Deposit #${dd.collectedDays + 1} (${upiRef}) for ${dd.businessId}`,
      createdBy: session.userId,
      debitAccountCode: "1001",
      creditAccountCode: "2201",
    });

    dd.collectedDays += 1;
    dd.totalDepositedMinor += payMinor;
    const nextDue = new Date();
    nextDue.setDate(nextDue.getDate() + 1);
    dd.nextDueDate = nextDue;
    if (dd.collectedDays >= dd.tenureDays) dd.status = "MATURING";
    await dd.save();

    // Online UPI payment does NOT deduct Agent's wallet balance.
    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: dd.branchId,
      action: "CUSTOMER_UPI_DAILY_DEPOSIT",
      module: "DAILY_DEPOSIT",
      entityId: String(dd._id),
      details: `Customer deposited ₹${amountRupees} via UPI (${upiRef}) into Daily Collection Fund`,
    });

    return apiSuccess(dd, `Daily Deposit of ₹${amountRupees} credited to your Collection Fund via UPI`);
  } catch (error) {
    return handleApiError(error);
  }
}

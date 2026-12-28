import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Customer, RecurringDeposit } from "@/models";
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
    const rdId = String(body.rdId || "");
    const upiRef = String(body.upiReference || generateBusinessId("UPI")).trim();

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    const rd = await RecurringDeposit.findOne({ _id: rdId, customerId: customer._id });
    if (!rd) return apiError("RD account not found", 404);
    if (rd.status !== "ACTIVE") return apiError("RD account is not active", 400);

    const payMinor = rd.monthlyInstallmentMinor;
    const amountRupees = payMinor / 100;

    await recordFinancialTransaction({
      type: "RD_INSTALLMENT",
      senderName: `${customer.name} (UPI Online)`,
      receiverName: "RD Desk",
      amountRupees,
      branchId: rd.branchId,
      customerId: customer._id,
      agentId: rd.agentId,
      description: `Customer Online UPI RD installment #${rd.paidInstallments + 1} (${upiRef}) for ${rd.businessId}`,
      createdBy: session.userId,
      debitAccountCode: "1001",
      creditAccountCode: "2201",
    });

    rd.paidInstallments += 1;
    rd.totalDepositedMinor += payMinor;
    const nextDue = new Date(rd.nextDueDate || Date.now());
    if (rd.frequency === "DAILY") nextDue.setDate(nextDue.getDate() + 1);
    else if (rd.frequency === "WEEKLY") nextDue.setDate(nextDue.getDate() + 7);
    else nextDue.setMonth(nextDue.getMonth() + 1);
    rd.nextDueDate = nextDue;
    if (rd.paidInstallments >= rd.tenureMonths) rd.status = "MATURING";
    await rd.save();

    // Note: Customer online UPI payment does NOT deduct Agent's wallet balance.
    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: rd.branchId,
      action: "CUSTOMER_UPI_RD_PAY",
      module: "RD",
      entityId: String(rd._id),
      details: `Customer paid RD installment ₹${amountRupees} via UPI (${upiRef}); Agent wallet unchanged`,
    });

    return apiSuccess(rd, `RD installment of ₹${amountRupees} paid via UPI successfully`);
  } catch (error) {
    return handleApiError(error);
  }
}

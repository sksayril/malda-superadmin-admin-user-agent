import { NextRequest } from "next/server";
import type mongoose from "mongoose";
import { connectDB } from "@/lib/mongodb";
import { Approval, Customer, DailyDeposit, FixedDeposit, RecurringDeposit } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "SUPER_ADMIN"]);
    await connectDB();

    const body = await request.json();
    const depositType = String(body.depositType || "").toUpperCase();
    const depositId = String(body.depositId || "").trim();

    if (!depositId || !["FD", "RD", "DAILY_DEPOSIT"].includes(depositType)) {
      return apiError("Valid depositType (FD, RD, DAILY_DEPOSIT) and depositId are required", 400);
    }

    const customer = await Customer.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!customer) return apiError("Customer profile not found", 404);

    let entityType = "FixedDeposit";
    let record: {
      _id: mongoose.Types.ObjectId;
      businessId: string;
      planName?: string;
      status: string;
      maturityAmountMinor: number;
      branchId: mongoose.Types.ObjectId;
      save: () => Promise<unknown>;
    } | null = null;

    if (depositType === "FD") {
      entityType = "FixedDeposit";
      record = await FixedDeposit.findOne({ _id: depositId, customerId: customer._id });
    } else if (depositType === "RD") {
      entityType = "RecurringDeposit";
      record = await RecurringDeposit.findOne({ _id: depositId, customerId: customer._id });
    } else {
      entityType = "DailyDeposit";
      record = await DailyDeposit.findOne({ _id: depositId, customerId: customer._id });
    }

    if (!record) return apiError("Deposit account not found", 404);
    if (record.status === "CLOSED" || record.status === "REJECTED" || record.status === "PENDING") {
      return apiError(`Cannot request maturity when status is ${record.status}`, 400);
    }

    const existingApproval = await Approval.findOne({
      approvalType: "MATURITY_APPROVAL",
      entityId: record._id,
      status: { $in: ["PENDING", "UNDER_REVIEW"] },
    });
    if (existingApproval) {
      return apiError("A maturity request is already pending Admin approval", 400);
    }

    record.status = "MATURING";
    await record.save();

    const approval = await Approval.create({
      businessId: generateBusinessId("APR"),
      approvalType: "MATURITY_APPROVAL",
      entityType,
      entityId: record._id,
      entityLabel: `Maturity Payout: ${record.businessId} - ${customer.name} (${record.planName || depositType})`,
      branchId: record.branchId,
      amountMinor: record.maturityAmountMinor,
      requestedBy: session.userId,
      requestedByName: customer.name,
      remarks: `Customer requested maturity payout of ₹${(record.maturityAmountMinor / 100).toFixed(2)}`,
      history: [
        {
          action: "MATURITY_REQUESTED",
          actorId: session.userId,
          actorName: customer.name,
          timestamp: new Date(),
        },
      ],
    });

    await logAudit({
      actorId: session.userId,
      actorName: customer.name,
      actorRole: "CUSTOMER",
      branchId: record.branchId as never,
      action: "CUSTOMER_MATURITY_REQUEST",
      module: depositType,
      entityId: String(record._id),
      details: `Requested maturity payout for ${record.businessId} (₹${(record.maturityAmountMinor / 100).toFixed(2)})`,
    });

    return apiSuccess(
      approval,
      `Maturity request for ${record.businessId} sent to Branch Admin for approval`,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

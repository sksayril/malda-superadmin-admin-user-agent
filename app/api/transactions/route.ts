import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Customer, Transaction } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { toMinorUnits } from "@/lib/utils";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const type = request.nextUrl.searchParams.get("type") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (type) filter.type = type;
    if (search) {
      filter.$or = [
        { businessId: { $regex: search, $options: "i" } },
        { referenceNumber: { $regex: search, $options: "i" } },
        { senderName: { $regex: search, $options: "i" } },
        { receiverName: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total] = await Promise.all([
      Transaction.find(filter)
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Transaction.countDocuments(filter),
    ]);

    return apiSuccess(
      { items },
      "Transactions retrieved",
      200,
      { page, limit, total, totalPages: Math.ceil(total / limit) }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const body = await request.json();

    const customerId = String(body.customerId || "");
    const type = body.type === "WITHDRAWAL" ? "WITHDRAWAL" : "DEPOSIT";
    const amountRupees = Number(body.amount || 0);
    const description = String(body.description || `${type} entry`);
    const idempotencyKey = body.idempotencyKey ? String(body.idempotencyKey) : undefined;

    const customer = await Customer.findById(customerId);
    if (!customer) return apiError("Member not found", 404);
    assertBranchAccess(session, customer.branchId);

    const amountMinor = toMinorUnits(amountRupees);
    if (amountMinor <= 0) return apiError("Amount must be positive", 400);

    const account = await Account.findOne({ customerId: customer._id });
    if (type === "WITHDRAWAL" && (!account || account.availableBalanceMinor < amountMinor)) {
      return apiError("Insufficient member account balance", 400);
    }

    const delta = type === "DEPOSIT" ? amountMinor : -amountMinor;
    if (account) {
      await Account.updateOne(
        { _id: account._id },
        { $inc: { balanceMinor: delta, availableBalanceMinor: delta } }
      );
    }

    const txn = await recordFinancialTransaction({
      type,
      senderName: type === "DEPOSIT" ? customer.name : "Branch Counter",
      receiverName: type === "DEPOSIT" ? "Branch Counter" : customer.name,
      amountRupees,
      branchId: customer.branchId,
      customerId: customer._id,
      agentId: customer.agentId,
      description,
      idempotencyKey,
      createdBy: session.userId,
      debitAccountCode: type === "DEPOSIT" ? "1001" : "2001",
      creditAccountCode: type === "DEPOSIT" ? "2001" : "1001",
    });

    return apiSuccess(txn, "Transaction posted to immutable ledger", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

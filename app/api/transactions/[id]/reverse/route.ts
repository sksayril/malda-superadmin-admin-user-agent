import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Transaction } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { reverseTransaction } from "@/lib/accounting/ledger";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();
    const reason = String(body.reason || "Administrative correction reversal").trim();

    const txn = await Transaction.findById(id);
    if (!txn) return apiError("Transaction not found", 404);
    assertBranchAccess(session, txn.branchId);

    const reversal = await reverseTransaction({
      transactionId: id,
      reason,
      actorId: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: txn.branchId,
      action: "TRANSACTION_REVERSE",
      module: "TRANSACTIONS",
      entityId: id,
      details: `Reversed transaction ${txn.businessId} via ${reversal.businessId}: ${reason}`,
    });

    return apiSuccess(reversal, "Reversal entry posted successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

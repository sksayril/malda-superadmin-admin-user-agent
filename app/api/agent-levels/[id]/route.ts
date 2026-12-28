import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { AgentLevel } from "@/models";
import { requireSuperAdmin } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { toMinorUnits } from "@/lib/utils";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const updates: Record<string, unknown> = {};
    if (body.name) updates.name = String(body.name).trim();
    if (body.minMembers !== undefined) updates.minMembers = Math.max(1, Math.floor(Number(body.minMembers)));
    if (body.minCollectionRupees !== undefined) {
      updates.minCollectionMinor = toMinorUnits(Number(body.minCollectionRupees));
    }
    if (body.commissionRatePercent !== undefined) {
      updates.commissionRatePercent = Math.max(0, Number(body.commissionRatePercent));
    }
    if (body.loanCommissionPercent !== undefined) {
      updates.loanCommissionPercent = Math.max(0, Number(body.loanCommissionPercent));
    }
    if (body.dailyLoanCommissionPercent !== undefined) {
      updates.dailyLoanCommissionPercent = Math.max(0, Number(body.dailyLoanCommissionPercent));
    }
    if (body.fdCommissionPercent !== undefined) {
      updates.fdCommissionPercent = Math.max(0, Number(body.fdCommissionPercent));
    }
    if (body.rdCommissionPercent !== undefined) {
      updates.rdCommissionPercent = Math.max(0, Number(body.rdCommissionPercent));
    }
    if (body.dailyCollectionBonusRupees !== undefined) {
      updates.dailyCollectionBonusMinor = toMinorUnits(Math.max(0, Number(body.dailyCollectionBonusRupees)));
    }

    const updated = await AgentLevel.findByIdAndUpdate(id, { $set: updates }, { new: true });
    if (!updated) return apiError("Level not found", 404);
    return apiSuccess(updated, "Agent level updated");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;
    await AgentLevel.deleteOne({ _id: id });
    return apiSuccess(null, "Agent level deleted");
  } catch (error) {
    return handleApiError(error);
  }
}

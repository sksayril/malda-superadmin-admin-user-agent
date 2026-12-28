import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { AgentLevel } from "@/models";
import { requireAuth, requireSuperAdmin } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET() {
  try {
    await requireAuth();
    await connectDB();
    const levels = await AgentLevel.find({ status: "ACTIVE" }).sort({ minCollectionMinor: 1 }).lean();
    return apiSuccess({ levels });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireSuperAdmin();
    await connectDB();
    const body = await request.json();

    const name = String(body.name || "").trim();
    const minMembers = Math.max(1, Math.floor(Number(body.minMembers || 10)));
    const minCollectionRupees = Math.max(0, Number(body.minCollectionRupees || 0));
    const commissionRatePercent = Math.max(0, Number(body.commissionRatePercent || 1));
    const loanCommissionPercent =
      body.loanCommissionPercent !== undefined ? Math.max(0, Number(body.loanCommissionPercent)) : commissionRatePercent;
    const dailyLoanCommissionPercent =
      body.dailyLoanCommissionPercent !== undefined
        ? Math.max(0, Number(body.dailyLoanCommissionPercent))
        : commissionRatePercent;
    const fdCommissionPercent =
      body.fdCommissionPercent !== undefined ? Math.max(0, Number(body.fdCommissionPercent)) : commissionRatePercent;
    const rdCommissionPercent =
      body.rdCommissionPercent !== undefined ? Math.max(0, Number(body.rdCommissionPercent)) : commissionRatePercent;
    const dailyCollectionBonusRupees = Math.max(0, Number(body.dailyCollectionBonusRupees || 0));

    if (!name) return apiError("Level name is required", 400);

    const level = await AgentLevel.create({
      businessId: generateBusinessId("LVL"),
      name,
      minMembers,
      minCollectionMinor: toMinorUnits(minCollectionRupees),
      commissionRatePercent,
      loanCommissionPercent,
      dailyLoanCommissionPercent,
      fdCommissionPercent,
      rdCommissionPercent,
      dailyCollectionBonusMinor: toMinorUnits(dailyCollectionBonusRupees),
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "AGENT_LEVEL_CREATE",
      module: "AGENT_LEVELS",
      entityId: String(level._id),
      details: `Created level ${level.name}: ${minMembers} customers, ₹${minCollectionRupees}, ${commissionRatePercent}%`,
    });

    return apiSuccess(level, `Level "${level.name}" created`, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

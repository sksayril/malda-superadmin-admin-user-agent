import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Agent } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { logAudit } from "@/lib/services/audit";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const agent = await Agent.findById(id);
    if (!agent) return apiError("Agent not found", 404);
    assertBranchAccess(session, agent.branchId);

    const updates: Record<string, unknown> = { updatedBy: session.userId };
    for (const key of [
      "name",
      "phone",
      "levelName",
      "commissionRatePercent",
      "monthlyMemberTarget",
      "monthlyCollectionTargetMinor",
      "assignedEmployeeId",
      "status",
    ]) {
      if (body[key] !== undefined) updates[key] = body[key];
    }
    if (session.role === "SUPER_ADMIN" && body.branchId) {
      updates.branchId = body.branchId;
    }

    const updated = await Agent.findByIdAndUpdate(id, { $set: updates }, { new: true });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: agent.branchId,
      action: "AGENT_UPDATE",
      module: "AGENTS",
      entityId: id,
      details: `Updated agent ${agent.name}`,
    });

    return apiSuccess(updated, "Agent updated");
  } catch (error) {
    return handleApiError(error);
  }
}

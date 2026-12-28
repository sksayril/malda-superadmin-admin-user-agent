import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Agent, SystemSetting } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { createPresignedDownloadUrl } from "@/lib/s3";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(["AGENT", "BRANCH_ADMIN", "SUPER_ADMIN", "EMPLOYEE"]);
    await connectDB();

    const agentIdParam = request.nextUrl.searchParams.get("agentId") || "";

    const agent =
      session.role === "AGENT"
        ? await Agent.findOne({ $or: [{ userId: session.userId }, { email: session.email }] })
            .populate("branchId", "name code address city state phone email")
            .lean()
        : await Agent.findById(agentIdParam)
            .populate("branchId", "name code address city state phone email")
            .lean();

    if (!agent) return apiError("Agent not found", 404);

    if (session.role !== "AGENT" && session.role !== "SUPER_ADMIN") {
      assertBranchAccess(session, (agent.branchId as { _id?: unknown })?._id || agent.branchId);
    }

    const globalSetting = await SystemSetting.findOne({ scope: "GLOBAL" }).lean();
    const organizationName = globalSetting?.organizationName?.trim() || "Jana Kalyan Samiti";

    let photoUrl: string | null = null;
    if (agent.avatarS3Key) {
      try {
        photoUrl = await createPresignedDownloadUrl({ key: agent.avatarS3Key, expiresInSeconds: 900 });
      } catch {
        photoUrl = null;
      }
    }

    return apiSuccess({
      organizationName,
      agent,
      photoUrl,
      issuedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Agent, MembershipPlan } from "@/models";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    await connectDB();
    const agentCode = (request.nextUrl.searchParams.get("agentCode") || "").trim().toUpperCase();

    const plans = await MembershipPlan.find({ status: "ACTIVE" }).sort({ entryFeeMinor: 1 }).lean();

    let agentInfo = null;
    if (agentCode) {
      const agent = await Agent.findOne({ businessId: agentCode, status: "ACTIVE" })
        .populate("branchId", "name code city")
        .lean();
      if (agent) {
        agentInfo = {
          businessId: agent.businessId,
          name: agent.name,
          branch: agent.branchId,
        };
      }
    }

    return apiSuccess({ plans, agentInfo });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import {
  Agent,
  Customer,
  DailyDeposit,
  FixedDeposit,
  Loan,
  RecurringDeposit,
  SystemSetting,
  Transaction,
} from "@/models";
import { requireAuth } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(["CUSTOMER", "AGENT", "BRANCH_ADMIN", "SUPER_ADMIN", "EMPLOYEE"]);
    await connectDB();

    const type = (request.nextUrl.searchParams.get("type") || "").toUpperCase();
    const id = (request.nextUrl.searchParams.get("id") || "").trim();

    if (!id || !["LOAN", "FD", "RD", "DAILY_DEPOSIT"].includes(type)) {
      return apiError("Valid policy type (LOAN, FD, RD, DAILY_DEPOSIT) and id are required", 400);
    }

    let policy: Record<string, unknown> | null = null;
    if (type === "LOAN") {
      policy = (await Loan.findById(id)
        .populate("customerId", "businessId name phone email address city state nomineeName nomineeRelation agentId")
        .populate("branchId", "name code address city state phone email")
        .populate("agentId", "businessId name phone levelName")
        .lean()) as Record<string, unknown> | null;
    } else if (type === "FD") {
      policy = (await FixedDeposit.findById(id)
        .populate("customerId", "businessId name phone email address city state nomineeName nomineeRelation agentId")
        .populate("branchId", "name code address city state phone email")
        .populate("agentId", "businessId name phone levelName")
        .lean()) as Record<string, unknown> | null;
    } else if (type === "RD") {
      policy = (await RecurringDeposit.findById(id)
        .populate("customerId", "businessId name phone email address city state nomineeName nomineeRelation agentId")
        .populate("branchId", "name code address city state phone email")
        .populate("agentId", "businessId name phone levelName")
        .lean()) as Record<string, unknown> | null;
    } else if (type === "DAILY_DEPOSIT") {
      policy = (await DailyDeposit.findById(id)
        .populate("customerId", "businessId name phone email address city state nomineeName nomineeRelation agentId")
        .populate("branchId", "name code address city state phone email")
        .populate("agentId", "businessId name phone levelName")
        .lean()) as Record<string, unknown> | null;
    }

    if (!policy) return apiError("Policy record not found", 404);

    const customerObj = policy.customerId as { _id?: unknown; agentId?: unknown } | null;
    const branchObj = policy.branchId as { _id?: unknown } | null;
    const agentObj = policy.agentId as { _id?: unknown } | null;

    if (session.role === "CUSTOMER") {
      const selfCustomer = await Customer.findOne({
        $or: [{ userId: session.userId }, { email: session.email }],
      }).lean();
      if (!selfCustomer || String(customerObj?._id) !== String(selfCustomer._id)) {
        return apiError("Unauthorized policy access", 403);
      }
    } else if (session.role === "AGENT") {
      const agent = await Agent.findOne({
        $or: [{ userId: session.userId }, { email: session.email }],
      }).lean();
      const policyAgentId = agentObj?._id || customerObj?.agentId;
      if (!agent || String(policyAgentId) !== String(agent._id)) {
        return apiError("You can only view policies of your assigned customers", 403);
      }
    } else if (session.role !== "SUPER_ADMIN") {
      assertBranchAccess(session, branchObj?._id || (policy.branchId as string));
    }

    let resolvedAgent = agentObj;
    if (!resolvedAgent && customerObj?.agentId) {
      resolvedAgent = (await Agent.findById(customerObj.agentId)
        .select("businessId name phone levelName")
        .lean()) as { _id?: unknown } | null;
    }

    const globalSetting = await SystemSetting.findOne({ scope: "GLOBAL" }).lean();
    const organizationName = globalSetting?.organizationName?.trim() || "Jana Kalyan Samiti";

    const policyBusinessId = String(policy.businessId || "");
    const transactions =
      policyBusinessId && customerObj?._id
        ? await Transaction.find({
            customerId: customerObj._id,
            description: { $regex: policyBusinessId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" },
          })
            .sort({ createdAt: 1 })
            .lean()
        : [];

    return apiSuccess({
      organizationName,
      policyType: type,
      policy,
      customer: customerObj,
      branch: branchObj,
      agent: resolvedAgent || null,
      transactions,
      issuedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Agent, AgentLevel, Wallet } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter, resolveWriteBranchId } from "@/lib/branch-access";
import { apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { agentCreateSchema } from "@/lib/validations";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const levelName = request.nextUrl.searchParams.get("levelName") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (levelName) filter.levelName = levelName;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { businessId: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg, wallets, levels] = await Promise.all([
      Agent.find(filter)
        .populate("branchId", "name code")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Agent.countDocuments(filter),
      Agent.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      Wallet.find({ ownerType: "AGENT", ...branchScope }).lean(),
      AgentLevel.find().sort({ minMembers: 1 }).lean(),
    ]);

    const walletByOwner = Object.fromEntries(wallets.map((w) => [String(w.ownerId), w]));
    const enriched = items.map((a) => ({
      ...a,
      walletBalanceMinor: walletByOwner[String(a._id)]?.balanceMinor || 0,
    }));

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    const totalAgentWalletMinor = wallets.reduce((sum, w) => sum + w.balanceMinor, 0);

    return apiSuccess(
      { items: enriched, statusCounts, totalAgentWalletMinor, levels },
      "Agents retrieved",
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
    const parsed = agentCreateSchema.parse(body);
    const targetBranchId = resolveWriteBranchId(session, parsed.branchId);
    const count = await Agent.countDocuments();

    const agent = await Agent.create({
      businessId: generateBusinessId("AGT", 1001 + count),
      branchId: targetBranchId,
      assignedEmployeeId: parsed.assignedEmployeeId || undefined,
      name: parsed.name,
      email: parsed.email.toLowerCase(),
      phone: parsed.phone,
      levelName: parsed.levelName,
      commissionRatePercent: parsed.commissionRatePercent,
      monthlyMemberTarget: parsed.monthlyMemberTarget,
      monthlyCollectionTargetMinor: toMinorUnits(parsed.monthlyCollectionTarget),
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await Wallet.create({
      businessId: generateBusinessId("WLT"),
      ownerType: "AGENT",
      ownerId: agent._id,
      ownerName: agent.name,
      branchId: targetBranchId,
      balanceMinor: 0,
      availableBalanceMinor: 0,
      pendingBalanceMinor: 0,
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: targetBranchId,
      action: "AGENT_CREATE",
      module: "AGENTS",
      entityId: String(agent._id),
      details: `Created agent ${agent.name} (${agent.businessId})`,
    });

    return apiSuccess(agent, "Agent created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

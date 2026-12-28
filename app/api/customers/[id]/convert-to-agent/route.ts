import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Agent, Customer, KycDocument, User, Wallet } from "@/models";
import { hashPassword } from "@/lib/auth";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));

    const customer = await Customer.findById(id);
    if (!customer) return apiError("Member not found", 404);
    assertBranchAccess(session, customer.branchId);

    if (!customer.email) {
      return apiError("Member must have an email address to be converted into an Agent", 400);
    }

    const email = customer.email.toLowerCase();
    const existingAgent = await Agent.findOne({
      $or: [{ email }, ...(customer.userId ? [{ userId: customer.userId }] : [])],
    });
    if (existingAgent) {
      return apiError(`An agent account (${existingAgent.businessId}) already exists for ${email}`, 409);
    }

    // Preserve existing User (same email & passwordHash) and upgrade role to AGENT
    let user = customer.userId
      ? await User.findById(customer.userId)
      : await User.findOne({ email });

    if (user) {
      user.role = "AGENT";
      user.status = "ACTIVE";
      user.branchId = customer.branchId;
      user.emailVerified = true;
      await user.save();
    } else {
      const fallbackPass = String(body.password || "Agent@123");
      user = await User.create({
        businessId: generateBusinessId("USR"),
        name: customer.name,
        email,
        phone: customer.phone,
        passwordHash: await hashPassword(fallbackPass),
        role: "AGENT",
        branchId: customer.branchId,
        status: "ACTIVE",
        emailVerified: true,
        createdBy: session.userId,
      });
    }

    const count = await Agent.countDocuments();
    const levelName = ["Bronze", "Silver", "Gold", "Platinum"].includes(body.levelName)
      ? body.levelName
      : "Bronze";
    const commissionRatePercent = Number(body.commissionRatePercent ?? 1.0);

    const agent = await Agent.create({
      businessId: generateBusinessId("AGT", 1001 + count),
      userId: user._id,
      branchId: customer.branchId,
      name: customer.name,
      email,
      phone: customer.phone,
      avatarS3Key: customer.avatarS3Key || undefined,
      levelName,
      commissionRatePercent,
      monthlyMemberTarget: Number(body.monthlyMemberTarget ?? 20),
      monthlyCollectionTargetMinor: toMinorUnits(Number(body.monthlyCollectionTarget ?? 100000)),
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await Wallet.findOneAndUpdate(
      { ownerType: "AGENT", ownerId: agent._id },
      {
        $setOnInsert: {
          businessId: generateBusinessId("WLT"),
          ownerType: "AGENT",
          ownerId: agent._id,
          ownerName: agent.name,
          branchId: customer.branchId,
          balanceMinor: 0,
          availableBalanceMinor: 0,
          pendingBalanceMinor: 0,
          status: "ACTIVE",
          createdBy: session.userId,
        },
      },
      { upsert: true }
    );

    const kycDocsCount = await KycDocument.countDocuments({ customerId: customer._id });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: customer.branchId,
      action: "CUSTOMER_CONVERT_TO_AGENT",
      module: "AGENTS",
      entityId: String(agent._id),
      details: `Converted member ${customer.businessId} to Agent ${agent.businessId} (same email/password & ${kycDocsCount} KYC docs)`,
    });

    return apiSuccess(
      {
        agent,
        kycDocsCount,
      },
      `Member converted to Agent ${agent.businessId} using the same login credentials & KYC documents`,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Admin, Agent, Branch, Customer, PinRecord, Wallet } from "@/models";
import { verifyPassword } from "@/lib/auth";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

async function findPartyByBusinessId(recipientId: string, senderBranchId?: unknown) {
  const code = recipientId.trim().toUpperCase();

  if (code === "MY_BRANCH" || code === "BRANCH_ADMIN") {
    if (!senderBranchId) return null;
    const branchAdmin = await Admin.findOne({ branchId: senderBranchId, status: "ACTIVE" }).lean();
    if (!branchAdmin) return null;
    return {
      ownerType: "ADMIN" as const,
      ownerId: branchAdmin._id,
      userId: branchAdmin.userId ? String(branchAdmin.userId) : undefined,
      name: `${branchAdmin.name} (Branch Admin)`,
      businessId: branchAdmin.businessId,
      branchId: branchAdmin.branchId,
    };
  }

  const [customer, agent, admin, branch] = await Promise.all([
    Customer.findOne({ businessId: code }).lean(),
    Agent.findOne({ businessId: code }).lean(),
    Admin.findOne({ businessId: code }).lean(),
    Branch.findOne({ code }).lean(),
  ]);
  if (customer) {
    return {
      ownerType: "CUSTOMER" as const,
      ownerId: customer._id,
      userId: customer.userId ? String(customer.userId) : undefined,
      name: customer.name,
      businessId: customer.businessId,
      branchId: customer.branchId,
    };
  }
  if (agent) {
    return {
      ownerType: "AGENT" as const,
      ownerId: agent._id,
      userId: agent.userId ? String(agent.userId) : undefined,
      name: agent.name,
      businessId: agent.businessId,
      branchId: agent.branchId,
    };
  }
  if (admin) {
    return {
      ownerType: "ADMIN" as const,
      ownerId: admin._id,
      userId: admin.userId ? String(admin.userId) : undefined,
      name: `${admin.name} (Branch Admin)`,
      businessId: admin.businessId,
      branchId: admin.branchId,
    };
  }
  if (branch) {
    const branchAdmin = await Admin.findOne({ branchId: branch._id, status: "ACTIVE" }).lean();
    if (branchAdmin) {
      return {
        ownerType: "ADMIN" as const,
        ownerId: branchAdmin._id,
        userId: branchAdmin.userId ? String(branchAdmin.userId) : undefined,
        name: `${branchAdmin.name} (${branch.name})`,
        businessId: branchAdmin.businessId,
        branchId: branchAdmin.branchId,
      };
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth(["AGENT", "CUSTOMER", "SUPER_ADMIN", "BRANCH_ADMIN"]);
    await connectDB();

    const recipientId = (request.nextUrl.searchParams.get("recipientId") || "").trim();
    if (!recipientId) return apiError("Recipient ID is required", 400);

    let senderBranchId: unknown = session.branchId;
    if (!senderBranchId && session.role === "AGENT") {
      const ag = await Agent.findOne({ $or: [{ userId: session.userId }, { email: session.email }] }).lean();
      senderBranchId = ag?.branchId;
    } else if (!senderBranchId && session.role === "CUSTOMER") {
      const cu = await Customer.findOne({ $or: [{ userId: session.userId }, { email: session.email }] }).lean();
      senderBranchId = cu?.branchId;
    }

    const party = await findPartyByBusinessId(recipientId, senderBranchId);
    if (!party) return apiError(`No Customer, Agent, or Branch Admin found for "${recipientId.toUpperCase()}"`, 404);

    if (party.userId === session.userId || party.businessId === session.businessId) {
      return apiError("You cannot transfer money to your own account", 400);
    }

    return apiSuccess({
      businessId: party.businessId,
      name: party.name,
      ownerType: party.ownerType,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["AGENT", "CUSTOMER"]);
    await connectDB();

    const body = await request.json();
    const recipientId = String(body.recipientId || "").trim();
    const amountRupees = Number(body.amount || 0);
    const pin = String(body.pin || "").trim();
    const description = String(body.description || "Wallet money transfer").trim();

    if (!recipientId) return apiError("Recipient ID is required", 400);
    if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
      return apiError("Transfer amount must be greater than 0", 400);
    }
    if (!/^\d{4,6}$/.test(pin)) {
      return apiError("Valid 4-6 digit Transaction PIN is required", 400);
    }

    // 1. Verify Sender's Transaction PIN
    const pinRecord = await PinRecord.findOne({ userId: session.userId });
    if (!pinRecord) {
      return apiError("Please create your Transaction PIN first", 400);
    }
    if (pinRecord.status === "LOCKED") {
      return apiError("Your Transaction PIN is locked. Contact Branch Admin to unlock.", 403);
    }

    const pinValid = await verifyPassword(pin, pinRecord.pinHash);
    if (!pinValid) {
      const nextFails = (pinRecord.failedAttempts || 0) + 1;
      await PinRecord.updateOne(
        { _id: pinRecord._id },
        {
          $set: {
            failedAttempts: nextFails,
            ...(nextFails >= 5 ? { status: "LOCKED" } : {}),
          },
        }
      );
      return apiError(
        nextFails >= 5 ? "PIN locked after 5 failed attempts" : "Incorrect Transaction PIN",
        401
      );
    }

    if (pinRecord.failedAttempts > 0) {
      await PinRecord.updateOne({ _id: pinRecord._id }, { $set: { failedAttempts: 0 } });
    }

    // 2. Resolve Sender Party & Wallet
    const [senderAgent, senderCustomer] = await Promise.all([
      session.role === "AGENT"
        ? Agent.findOne({ $or: [{ userId: session.userId }, { email: session.email }] })
        : null,
      session.role === "CUSTOMER"
        ? Customer.findOne({ $or: [{ userId: session.userId }, { email: session.email }] })
        : null,
    ]);

    const senderParty = senderAgent
      ? {
          ownerType: "AGENT" as const,
          ownerId: senderAgent._id,
          name: senderAgent.name,
          businessId: senderAgent.businessId,
          branchId: senderAgent.branchId,
        }
      : senderCustomer
        ? {
            ownerType: "CUSTOMER" as const,
            ownerId: senderCustomer._id,
            name: senderCustomer.name,
            businessId: senderCustomer.businessId,
            branchId: senderCustomer.branchId,
          }
        : null;

    if (!senderParty) return apiError("Sender profile not found", 404);

    // 3. Resolve Recipient Party
    const recipientParty = await findPartyByBusinessId(recipientId, senderParty.branchId);
    if (!recipientParty) return apiError("Recipient ID not found", 404);
    if (String(recipientParty.ownerId) === String(senderParty.ownerId)) {
      return apiError("Cannot transfer to your own wallet", 400);
    }

    // 4. Validate Sender Wallet Balance
    const amountMinor = toMinorUnits(amountRupees);
    const senderWallet = await Wallet.findOne({
      ownerType: senderParty.ownerType,
      ownerId: senderParty.ownerId,
    });

    if (!senderWallet || senderWallet.availableBalanceMinor < amountMinor) {
      return apiError("Insufficient wallet balance for this transfer", 400);
    }

    // 5. Credit Recipient Wallet & Debit Sender Wallet
    const recipientWallet = await Wallet.findOneAndUpdate(
      { ownerType: recipientParty.ownerType, ownerId: recipientParty.ownerId },
      {
        $inc: { balanceMinor: amountMinor, availableBalanceMinor: amountMinor },
        $setOnInsert: {
          businessId: generateBusinessId("WLT"),
          ownerType: recipientParty.ownerType,
          ownerId: recipientParty.ownerId,
          ownerName: recipientParty.name,
          branchId: recipientParty.branchId,
          pendingBalanceMinor: 0,
          status: "ACTIVE",
        },
      },
      { upsert: true, new: true }
    );

    await Wallet.updateOne(
      { _id: senderWallet._id },
      { $inc: { balanceMinor: -amountMinor, availableBalanceMinor: -amountMinor } }
    );

    // Keep Customer Account ledger synced if sender or recipient is a Customer
    if (senderParty.ownerType === "CUSTOMER") {
      await Account.updateOne(
        { customerId: senderParty.ownerId },
        { $inc: { balanceMinor: -amountMinor, availableBalanceMinor: -amountMinor } }
      );
    }
    if (recipientParty.ownerType === "CUSTOMER") {
      await Account.updateOne(
        { customerId: recipientParty.ownerId },
        { $inc: { balanceMinor: amountMinor, availableBalanceMinor: amountMinor } }
      );
    }

    const txnType =
      senderParty.ownerType === "AGENT"
        ? "AGENT_TRANSFER"
        : recipientParty.ownerType === "CUSTOMER"
          ? "CUSTOMER_TRANSFER"
          : "TRANSFER";

    const txn = await recordFinancialTransaction({
      type: txnType,
      senderName: `${senderParty.name} (${senderParty.businessId})`,
      receiverName: `${recipientParty.name} (${recipientParty.businessId})`,
      amountRupees,
      branchId: senderParty.branchId,
      agentId:
        senderParty.ownerType === "AGENT"
          ? senderParty.ownerId
          : recipientParty.ownerType === "AGENT"
            ? recipientParty.ownerId
            : undefined,
      customerId:
        senderParty.ownerType === "CUSTOMER"
          ? senderParty.ownerId
          : recipientParty.ownerType === "CUSTOMER"
            ? recipientParty.ownerId
            : undefined,
      walletId: senderWallet._id,
      description: `${description} → ${recipientParty.businessId}`,
      createdBy: session.userId,
      debitAccountCode: "2301",
      creditAccountCode: "2301",
    });

    await logAudit({
      actorId: session.userId,
      actorName: senderParty.name,
      actorRole: session.role,
      branchId: senderParty.branchId,
      action: "WALLET_TRANSFER",
      module: "WALLETS",
      entityId: String(txn._id),
      details: `${senderParty.businessId} transferred ₹${amountRupees} to ${recipientParty.businessId}`,
    });

    return apiSuccess(
      {
        transaction: txn,
        recipientWalletId: recipientWallet._id,
      },
      `₹${amountRupees} transferred to ${recipientParty.name} (${recipientParty.businessId}) successfully`,
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

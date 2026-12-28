import type mongoose from "mongoose";
import { Agent, AgentLevel, Commission, Wallet } from "@/models";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { generateBusinessId } from "@/lib/utils";

export type CommissionModule = "DAILY_LOAN" | "LOAN" | "FD" | "RD";

export async function creditAgentCommission(params: {
  agentId?: mongoose.Types.ObjectId | string | null;
  branchId: mongoose.Types.ObjectId | string;
  module: CommissionModule;
  baseAmountMinor: number;
  referenceLabel: string;
  actorId: string;
}) {
  if (!params.agentId || params.baseAmountMinor <= 0) return null;

  const agent = await Agent.findById(params.agentId);
  if (!agent) return null;

  const level = await AgentLevel.findOne({
    status: "ACTIVE",
    name: { $regex: `^${agent.levelName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
  }).lean();

  let ratePercent = level?.commissionRatePercent ?? agent.commissionRatePercent ?? 1;
  if (params.module === "DAILY_LOAN") {
    ratePercent = level?.dailyLoanCommissionPercent ?? ratePercent;
  } else if (params.module === "LOAN") {
    ratePercent = level?.loanCommissionPercent ?? ratePercent;
  } else if (params.module === "FD") {
    ratePercent = level?.fdCommissionPercent ?? ratePercent;
  } else if (params.module === "RD") {
    ratePercent = level?.rdCommissionPercent ?? ratePercent;
  }

  const percentageMinor = Math.round((params.baseAmountMinor * ratePercent) / 100);
  const bonusMinor = params.module === "DAILY_LOAN" ? level?.dailyCollectionBonusMinor || 0 : 0;
  const commissionMinor = percentageMinor + bonusMinor;

  if (commissionMinor <= 0) return null;

  const wallet = await Wallet.findOneAndUpdate(
    { ownerType: "AGENT", ownerId: agent._id },
    {
      $inc: { balanceMinor: commissionMinor, availableBalanceMinor: commissionMinor },
      $setOnInsert: {
        businessId: generateBusinessId("WLT"),
        ownerType: "AGENT",
        ownerId: agent._id,
        ownerName: agent.name,
        branchId: agent.branchId,
        pendingBalanceMinor: 0,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  await Agent.updateOne({ _id: agent._id }, { $inc: { walletBalanceMinor: commissionMinor } });

  const txn = await recordFinancialTransaction({
    type: "COMMISSION",
    senderName: "Branch Commission Pool",
    receiverName: `${agent.name} (${agent.businessId})`,
    amountRupees: commissionMinor / 100,
    branchId: params.branchId,
    agentId: agent._id,
    walletId: wallet._id,
    description: `${params.module.replace(/_/g, " ")} commission (${ratePercent}%${bonusMinor > 0 ? ` + ₹${bonusMinor / 100} bonus` : ""}) for ${params.referenceLabel}`,
    createdBy: params.actorId,
    debitAccountCode: "5101",
    creditAccountCode: "2301",
  });

  const commission = await Commission.create({
    businessId: generateBusinessId("COM"),
    agentId: agent._id,
    branchId: params.branchId,
    transactionId: txn._id,
    amountMinor: commissionMinor,
    ratePercent,
    description: `${params.module.replace(/_/g, " ")} commission for ${params.referenceLabel}`,
    status: "CREDITED",
    createdBy: params.actorId,
  });

  return commission;
}

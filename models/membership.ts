import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IMembershipPlan extends Document {
  businessId: string;
  name: string;
  entryFeeMinor: number;
  perShareValueMinor: number;
  maxShares: number;
  feeMinor: number;
  validityMonths: number;
  benefits: string[];
  branchId?: mongoose.Types.ObjectId;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const MembershipPlanSchema = new Schema<IMembershipPlan>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    entryFeeMinor: { type: Number, required: true, default: 0 },
    perShareValueMinor: { type: Number, required: true, default: 10000 },
    maxShares: { type: Number, required: true, default: 10 },
    feeMinor: { type: Number, required: true },
    validityMonths: { type: Number, default: 12 },
    benefits: [{ type: String }],
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "membershipPlans" }
);

export const MembershipPlan: Model<IMembershipPlan> =
  mongoose.models.MembershipPlan || mongoose.model<IMembershipPlan>("MembershipPlan", MembershipPlanSchema);

export interface IMembership extends Document {
  businessId: string;
  customerId: mongoose.Types.ObjectId;
  planId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  sharesCount: number;
  entryFeeMinor: number;
  shareAmountMinor: number;
  feeMinor: number;
  startDate: Date;
  endDate: Date;
  status: "PENDING" | "ACTIVE" | "EXPIRED" | "REJECTED";
  approvedBy?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const MembershipSchema = new Schema<IMembership>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    planId: { type: Schema.Types.ObjectId, ref: "MembershipPlan", required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    sharesCount: { type: Number, default: 1 },
    entryFeeMinor: { type: Number, default: 0 },
    shareAmountMinor: { type: Number, default: 0 },
    feeMinor: { type: Number, required: true },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date, required: true },
    status: { type: String, enum: ["PENDING", "ACTIVE", "EXPIRED", "REJECTED"], default: "PENDING", index: true },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "memberships" }
);

export const Membership: Model<IMembership> =
  mongoose.models.Membership || mongoose.model<IMembership>("Membership", MembershipSchema);

export interface IAgentLevel extends Document {
  businessId: string;
  name: string;
  minMembers: number;
  minCollectionMinor: number;
  commissionRatePercent: number;
  loanCommissionPercent?: number;
  dailyLoanCommissionPercent?: number;
  fdCommissionPercent?: number;
  rdCommissionPercent?: number;
  dailyCollectionBonusMinor?: number;
  branchId?: mongoose.Types.ObjectId;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
}

const AgentLevelSchema = new Schema<IAgentLevel>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    minMembers: { type: Number, required: true },
    minCollectionMinor: { type: Number, required: true },
    commissionRatePercent: { type: Number, required: true },
    loanCommissionPercent: { type: Number },
    dailyLoanCommissionPercent: { type: Number },
    fdCommissionPercent: { type: Number },
    rdCommissionPercent: { type: Number },
    dailyCollectionBonusMinor: { type: Number, default: 0 },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "agentLevels" }
);

if (
  mongoose.models.AgentLevel &&
  ((mongoose.models.AgentLevel.schema.path("name") as { enumValues?: string[] })?.enumValues?.length ||
    !mongoose.models.AgentLevel.schema.path("dailyLoanCommissionPercent"))
) {
  delete mongoose.models.AgentLevel;
}

export const AgentLevel: Model<IAgentLevel> =
  mongoose.models.AgentLevel || mongoose.model<IAgentLevel>("AgentLevel", AgentLevelSchema);

export interface IAgentTarget extends Document {
  businessId: string;
  agentId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  month: string; // YYYY-MM
  memberTarget: number;
  membersAchieved: number;
  collectionTargetMinor: number;
  collectionAchievedMinor: number;
  status: "ACTIVE" | "COMPLETED" | "MISSED";
  createdBy?: mongoose.Types.ObjectId;
}

const AgentTargetSchema = new Schema<IAgentTarget>(
  {
    businessId: { type: String, required: true, unique: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    month: { type: String, required: true },
    memberTarget: { type: Number, required: true },
    membersAchieved: { type: Number, default: 0 },
    collectionTargetMinor: { type: Number, required: true },
    collectionAchievedMinor: { type: Number, default: 0 },
    status: { type: String, enum: ["ACTIVE", "COMPLETED", "MISSED"], default: "ACTIVE" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "agentTargets" }
);

export const AgentTarget: Model<IAgentTarget> =
  mongoose.models.AgentTarget || mongoose.model<IAgentTarget>("AgentTarget", AgentTargetSchema);

export interface ICommission extends Document {
  businessId: string;
  agentId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  transactionId?: mongoose.Types.ObjectId;
  amountMinor: number;
  ratePercent: number;
  description: string;
  status: "PENDING" | "CREDITED" | "REVERSED";
  createdBy?: mongoose.Types.ObjectId;
}

const CommissionSchema = new Schema<ICommission>(
  {
    businessId: { type: String, required: true, unique: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
    amountMinor: { type: Number, required: true },
    ratePercent: { type: Number, required: true },
    description: { type: String, required: true },
    status: { type: String, enum: ["PENDING", "CREDITED", "REVERSED"], default: "CREDITED", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "commissions" }
);

export const Commission: Model<ICommission> =
  mongoose.models.Commission || mongoose.model<ICommission>("Commission", CommissionSchema);

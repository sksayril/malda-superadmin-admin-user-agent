import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface ILoanScheme extends Document {
  businessId: string;
  name: string;
  loanType: "Personal" | "Business" | "Home" | "Gold" | "Education" | "Vehicle" | "Two Wheeler";
  minAmountMinor: number;
  maxAmountMinor: number;
  interestRatePercent: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  processingFeePercent: number;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
}

const LoanSchemeSchema = new Schema<ILoanScheme>(
  {
    businessId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    loanType: {
      type: String,
      enum: ["Personal", "Business", "Home", "Gold", "Education", "Vehicle", "Two Wheeler"],
      required: true,
    },
    minAmountMinor: { type: Number, required: true },
    maxAmountMinor: { type: Number, required: true },
    interestRatePercent: { type: Number, required: true },
    minTenureMonths: { type: Number, default: 6 },
    maxTenureMonths: { type: Number, default: 60 },
    processingFeePercent: { type: Number, default: 1.5 },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "loanSchemes" }
);

export const LoanScheme: Model<ILoanScheme> =
  mongoose.models.LoanScheme || mongoose.model<ILoanScheme>("LoanScheme", LoanSchemeSchema);

export interface ILoan extends Document {
  businessId: string;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  schemeId?: mongoose.Types.ObjectId;
  loanType: string;
  repaymentFrequency: "MONTHLY" | "DAILY";
  principalMinor: number;
  interestRatePercent: number;
  tenureMonths: number;
  tenureDays?: number;
  emiMinor: number;
  dailyEmiMinor?: number;
  paidInstallments: number;
  processingFeeMinor: number;
  outstandingMinor: number;
  totalRepaidMinor: number;
  purpose?: string;
  disbursedAt?: Date;
  nextDueDate?: Date;
  status: "PENDING" | "UNDER_REVIEW" | "APPROVED" | "ACTIVE" | "OVERDUE" | "CLOSED" | "REJECTED";
  approvedBy?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const LoanSchema = new Schema<ILoan>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent" },
    schemeId: { type: Schema.Types.ObjectId, ref: "LoanScheme" },
    loanType: { type: String, required: true },
    repaymentFrequency: { type: String, enum: ["MONTHLY", "DAILY"], default: "MONTHLY" },
    principalMinor: { type: Number, required: true },
    interestRatePercent: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
    tenureDays: { type: Number },
    emiMinor: { type: Number, required: true },
    dailyEmiMinor: { type: Number },
    paidInstallments: { type: Number, default: 0 },
    processingFeeMinor: { type: Number, default: 0 },
    outstandingMinor: { type: Number, required: true },
    totalRepaidMinor: { type: Number, default: 0 },
    purpose: { type: String },
    disbursedAt: { type: Date },
    nextDueDate: { type: Date },
    status: {
      type: String,
      enum: ["PENDING", "UNDER_REVIEW", "APPROVED", "ACTIVE", "OVERDUE", "CLOSED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "loans" }
);

LoanSchema.index({ branchId: 1, status: 1, createdAt: -1 });

export const Loan: Model<ILoan> = mongoose.models.Loan || mongoose.model<ILoan>("Loan", LoanSchema);

export interface ILoanRepayment extends Document {
  businessId: string;
  loanId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  installmentNumber: number;
  amountMinor: number;
  principalComponentMinor: number;
  interestComponentMinor: number;
  paidAt: Date;
  transactionId?: mongoose.Types.ObjectId;
  status: "PAID" | "PENDING" | "OVERDUE";
  createdBy?: mongoose.Types.ObjectId;
}

const LoanRepaymentSchema = new Schema<ILoanRepayment>(
  {
    businessId: { type: String, required: true, unique: true },
    loanId: { type: Schema.Types.ObjectId, ref: "Loan", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    installmentNumber: { type: Number, required: true },
    amountMinor: { type: Number, required: true },
    principalComponentMinor: { type: Number, required: true },
    interestComponentMinor: { type: Number, required: true },
    paidAt: { type: Date, default: Date.now },
    transactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
    status: { type: String, enum: ["PAID", "PENDING", "OVERDUE"], default: "PAID" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "loanRepayments" }
);

export const LoanRepayment: Model<ILoanRepayment> =
  mongoose.models.LoanRepayment || mongoose.model<ILoanRepayment>("LoanRepayment", LoanRepaymentSchema);

export interface IFdScheme extends Document {
  businessId: string;
  name: string;
  minDepositMinor: number;
  maxDepositMinor: number;
  interestRatePercent: number;
  tenureMonths: number;
  prematurePenaltyPercent: number;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
}

const FdSchemeSchema = new Schema<IFdScheme>(
  {
    businessId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    minDepositMinor: { type: Number, required: true },
    maxDepositMinor: { type: Number, required: true },
    interestRatePercent: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
    prematurePenaltyPercent: { type: Number, default: 1.0 },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "fdSchemes" }
);

export const FdScheme: Model<IFdScheme> =
  mongoose.models.FdScheme || mongoose.model<IFdScheme>("FdScheme", FdSchemeSchema);

export interface IFixedDeposit extends Document {
  businessId: string;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  schemeId?: mongoose.Types.ObjectId;
  planName: string;
  depositAmountMinor: number;
  interestRatePercent: number;
  tenureMonths: number;
  maturityAmountMinor: number;
  startDate: Date;
  maturityDate: Date;
  status: "PENDING" | "ACTIVE" | "MATURING" | "CLOSED" | "REJECTED";
  approvedBy?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const FixedDepositSchema = new Schema<IFixedDeposit>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent", index: true },
    schemeId: { type: Schema.Types.ObjectId, ref: "FdScheme" },
    planName: { type: String, required: true },
    depositAmountMinor: { type: Number, required: true },
    interestRatePercent: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
    maturityAmountMinor: { type: Number, required: true },
    startDate: { type: Date, default: Date.now },
    maturityDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ["PENDING", "ACTIVE", "MATURING", "CLOSED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "fixedDeposits" }
);

export const FixedDeposit: Model<IFixedDeposit> =
  mongoose.models.FixedDeposit || mongoose.model<IFixedDeposit>("FixedDeposit", FixedDepositSchema);

export interface IRdScheme extends Document {
  businessId: string;
  name: string;
  minInstallmentMinor: number;
  maxInstallmentMinor?: number;
  interestRatePercent: number;
  tenureMonths: number;
  frequency: "MONTHLY" | "DAILY" | "WEEKLY";
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
}

const RdSchemeSchema = new Schema<IRdScheme>(
  {
    businessId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    minInstallmentMinor: { type: Number, required: true },
    maxInstallmentMinor: { type: Number, default: 10000000 },
    interestRatePercent: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
    frequency: { type: String, enum: ["MONTHLY", "DAILY", "WEEKLY"], default: "MONTHLY" },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "rdSchemes" }
);

export const RdScheme: Model<IRdScheme> =
  mongoose.models.RdScheme || mongoose.model<IRdScheme>("RdScheme", RdSchemeSchema);

export interface IRecurringDeposit extends Document {
  businessId: string;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  schemeId?: mongoose.Types.ObjectId;
  planName: string;
  frequency: "MONTHLY" | "DAILY" | "WEEKLY";
  monthlyInstallmentMinor: number;
  interestRatePercent: number;
  tenureMonths: number;
  paidInstallments: number;
  totalDepositedMinor: number;
  maturityAmountMinor: number;
  nextDueDate: Date;
  maturityDate: Date;
  status: "PENDING" | "ACTIVE" | "MATURING" | "CLOSED" | "REJECTED";
  approvedBy?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const RecurringDepositSchema = new Schema<IRecurringDeposit>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent", index: true },
    schemeId: { type: Schema.Types.ObjectId, ref: "RdScheme" },
    planName: { type: String, required: true },
    frequency: { type: String, enum: ["MONTHLY", "DAILY", "WEEKLY"], default: "MONTHLY" },
    monthlyInstallmentMinor: { type: Number, required: true },
    interestRatePercent: { type: Number, required: true },
    tenureMonths: { type: Number, required: true },
    paidInstallments: { type: Number, default: 1 },
    totalDepositedMinor: { type: Number, required: true },
    maturityAmountMinor: { type: Number, required: true },
    nextDueDate: { type: Date, required: true },
    maturityDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["PENDING", "ACTIVE", "MATURING", "CLOSED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "recurringDeposits" }
);

export const RecurringDeposit: Model<IRecurringDeposit> =
  mongoose.models.RecurringDeposit || mongoose.model<IRecurringDeposit>("RecurringDeposit", RecurringDepositSchema);

export interface IDailyDeposit extends Document {
  businessId: string;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  planName: string;
  dailyAmountMinor: number;
  interestRatePercent: number;
  tenureDays: number;
  collectedDays: number;
  totalDepositedMinor: number;
  maturityAmountMinor: number;
  nextDueDate: Date;
  maturityDate: Date;
  status: "PENDING" | "ACTIVE" | "MATURING" | "CLOSED" | "REJECTED";
  approvedBy?: mongoose.Types.ObjectId;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const DailyDepositSchema = new Schema<IDailyDeposit>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent", index: true },
    planName: { type: String, default: "Daily Savings Deposit" },
    dailyAmountMinor: { type: Number, required: true },
    interestRatePercent: { type: Number, default: 6.5 },
    tenureDays: { type: Number, required: true },
    collectedDays: { type: Number, default: 0 },
    totalDepositedMinor: { type: Number, default: 0 },
    maturityAmountMinor: { type: Number, required: true },
    nextDueDate: { type: Date, default: Date.now },
    maturityDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ["PENDING", "ACTIVE", "MATURING", "CLOSED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "dailyDeposits" }
);

export const DailyDeposit: Model<IDailyDeposit> =
  mongoose.models.DailyDeposit || mongoose.model<IDailyDeposit>("DailyDeposit", DailyDepositSchema);

import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IAccount extends Document {
  businessId: string;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  accountType: "SAVINGS" | "CURRENT" | "MEMBER_LEDGER";
  balanceMinor: number;
  availableBalanceMinor: number;
  holdBalanceMinor: number;
  status: "ACTIVE" | "FROZEN" | "CLOSED";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const AccountSchema = new Schema<IAccount>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    accountType: { type: String, enum: ["SAVINGS", "CURRENT", "MEMBER_LEDGER"], default: "MEMBER_LEDGER" },
    balanceMinor: { type: Number, default: 0 },
    availableBalanceMinor: { type: Number, default: 0 },
    holdBalanceMinor: { type: Number, default: 0 },
    status: { type: String, enum: ["ACTIVE", "FROZEN", "CLOSED"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "accounts" }
);

export const Account: Model<IAccount> =
  mongoose.models.Account || mongoose.model<IAccount>("Account", AccountSchema);

export interface IWallet extends Document {
  businessId: string;
  ownerType: "ADMIN" | "AGENT" | "CUSTOMER" | "BRANCH";
  ownerId: mongoose.Types.ObjectId;
  ownerName: string;
  branchId: mongoose.Types.ObjectId;
  balanceMinor: number;
  availableBalanceMinor: number;
  pendingBalanceMinor: number;
  status: "ACTIVE" | "FROZEN" | "BLOCKED";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const WalletSchema = new Schema<IWallet>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    ownerType: { type: String, enum: ["ADMIN", "AGENT", "CUSTOMER", "BRANCH"], required: true, index: true },
    ownerId: { type: Schema.Types.ObjectId, required: true, index: true },
    ownerName: { type: String, required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    balanceMinor: { type: Number, default: 0 },
    availableBalanceMinor: { type: Number, default: 0 },
    pendingBalanceMinor: { type: Number, default: 0 },
    status: { type: String, enum: ["ACTIVE", "FROZEN", "BLOCKED"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "wallets" }
);

WalletSchema.index({ ownerType: 1, ownerId: 1 }, { unique: true });

export const Wallet: Model<IWallet> = mongoose.models.Wallet || mongoose.model<IWallet>("Wallet", WalletSchema);

export type TransactionType =
  | "DEPOSIT"
  | "WITHDRAWAL"
  | "TRANSFER"
  | "AGENT_TRANSFER"
  | "CUSTOMER_TRANSFER"
  | "LOAN_DISBURSEMENT"
  | "LOAN_REPAYMENT"
  | "FD_ENTRY"
  | "RD_INSTALLMENT"
  | "COMMISSION"
  | "REFUND"
  | "REVERSAL"
  | "WALLET_RECHARGE";

export interface ITransaction extends Document {
  businessId: string;
  referenceNumber: string;
  idempotencyKey?: string;
  type: TransactionType;
  senderName: string;
  receiverName: string;
  amountMinor: number;
  branchId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  walletId?: mongoose.Types.ObjectId;
  journalEntryId?: mongoose.Types.ObjectId;
  reversedTransactionId?: mongoose.Types.ObjectId;
  description: string;
  isImmutable: boolean;
  status: "PENDING" | "POSTED" | "REVERSED" | "FAILED";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const TransactionSchema = new Schema<ITransaction>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    referenceNumber: { type: String, required: true, unique: true, index: true },
    idempotencyKey: { type: String, sparse: true, unique: true },
    type: {
      type: String,
      enum: [
        "DEPOSIT",
        "WITHDRAWAL",
        "TRANSFER",
        "AGENT_TRANSFER",
        "CUSTOMER_TRANSFER",
        "LOAN_DISBURSEMENT",
        "LOAN_REPAYMENT",
        "FD_ENTRY",
        "RD_INSTALLMENT",
        "COMMISSION",
        "REFUND",
        "REVERSAL",
        "WALLET_RECHARGE",
      ],
      required: true,
      index: true,
    },
    senderName: { type: String, required: true },
    receiverName: { type: String, required: true },
    amountMinor: { type: Number, required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent", index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", index: true },
    walletId: { type: Schema.Types.ObjectId, ref: "Wallet" },
    journalEntryId: { type: Schema.Types.ObjectId, ref: "JournalEntry" },
    reversedTransactionId: { type: Schema.Types.ObjectId, ref: "Transaction" },
    description: { type: String, required: true },
    isImmutable: { type: Boolean, default: true },
    status: { type: String, enum: ["PENDING", "POSTED", "REVERSED", "FAILED"], default: "POSTED", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "transactions" }
);

TransactionSchema.index({ branchId: 1, status: 1, createdAt: -1 });
TransactionSchema.index({ createdAt: -1, status: 1 });

export const Transaction: Model<ITransaction> =
  mongoose.models.Transaction || mongoose.model<ITransaction>("Transaction", TransactionSchema);

export interface IChartOfAccount extends Document {
  businessId: string;
  code: string;
  name: string;
  category: "ASSET" | "LIABILITY" | "EQUITY" | "INCOME" | "EXPENSE";
  normalBalance: "DEBIT" | "CREDIT";
  balanceMinor: number;
  branchId?: mongoose.Types.ObjectId;
  isSystem: boolean;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
}

const ChartOfAccountSchema = new Schema<IChartOfAccount>(
  {
    businessId: { type: String, required: true, unique: true },
    code: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    category: { type: String, enum: ["ASSET", "LIABILITY", "EQUITY", "INCOME", "EXPENSE"], required: true, index: true },
    normalBalance: { type: String, enum: ["DEBIT", "CREDIT"], required: true },
    balanceMinor: { type: Number, default: 0 },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    isSystem: { type: Boolean, default: false },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "chartOfAccounts" }
);

export const ChartOfAccount: Model<IChartOfAccount> =
  mongoose.models.ChartOfAccount || mongoose.model<IChartOfAccount>("ChartOfAccount", ChartOfAccountSchema);

export interface IJournalEntry extends Document {
  businessId: string;
  entryType: "JOURNAL" | "PAYMENT" | "RECEIPT" | "CONTRA";
  branchId?: mongoose.Types.ObjectId;
  narration: string;
  totalDebitMinor: number;
  totalCreditMinor: number;
  postedAt: Date;
  isPosted: boolean;
  status: "POSTED" | "REVERSED";
  createdBy?: mongoose.Types.ObjectId;
}

const JournalEntrySchema = new Schema<IJournalEntry>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    entryType: { type: String, enum: ["JOURNAL", "PAYMENT", "RECEIPT", "CONTRA"], default: "JOURNAL" },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    narration: { type: String, required: true },
    totalDebitMinor: { type: Number, required: true },
    totalCreditMinor: { type: Number, required: true },
    postedAt: { type: Date, default: Date.now },
    isPosted: { type: Boolean, default: true },
    status: { type: String, enum: ["POSTED", "REVERSED"], default: "POSTED", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "journalEntries" }
);

export const JournalEntry: Model<IJournalEntry> =
  mongoose.models.JournalEntry || mongoose.model<IJournalEntry>("JournalEntry", JournalEntrySchema);

export interface ILedgerEntry extends Document {
  businessId: string;
  journalEntryId: mongoose.Types.ObjectId;
  accountId: mongoose.Types.ObjectId;
  accountCode: string;
  accountName: string;
  branchId?: mongoose.Types.ObjectId;
  debitMinor: number;
  creditMinor: number;
  description?: string;
  status: "POSTED" | "REVERSED";
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const LedgerEntrySchema = new Schema<ILedgerEntry>(
  {
    businessId: { type: String, required: true, unique: true },
    journalEntryId: { type: Schema.Types.ObjectId, ref: "JournalEntry", required: true, index: true },
    accountId: { type: Schema.Types.ObjectId, ref: "ChartOfAccount", required: true, index: true },
    accountCode: { type: String, required: true },
    accountName: { type: String, required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    debitMinor: { type: Number, default: 0 },
    creditMinor: { type: Number, default: 0 },
    description: { type: String },
    status: { type: String, enum: ["POSTED", "REVERSED"], default: "POSTED" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "ledgerEntries" }
);

export const LedgerEntry: Model<ILedgerEntry> =
  mongoose.models.LedgerEntry || mongoose.model<ILedgerEntry>("LedgerEntry", LedgerEntrySchema);

export interface IBankReconciliation extends Document {
  businessId: string;
  branchId?: mongoose.Types.ObjectId;
  bankAccountName: string;
  statementDate: Date;
  statementBalanceMinor: number;
  bookBalanceMinor: number;
  differenceMinor: number;
  notes?: string;
  status: "MATCHED" | "UNRECONCILED" | "RESOLVED";
  createdBy?: mongoose.Types.ObjectId;
}

const BankReconciliationSchema = new Schema<IBankReconciliation>(
  {
    businessId: { type: String, required: true, unique: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    bankAccountName: { type: String, required: true },
    statementDate: { type: Date, required: true },
    statementBalanceMinor: { type: Number, required: true },
    bookBalanceMinor: { type: Number, required: true },
    differenceMinor: { type: Number, required: true },
    notes: { type: String },
    status: { type: String, enum: ["MATCHED", "UNRECONCILED", "RESOLVED"], default: "UNRECONCILED" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "bankReconciliations" }
);

export const BankReconciliation: Model<IBankReconciliation> =
  mongoose.models.BankReconciliation ||
  mongoose.model<IBankReconciliation>("BankReconciliation", BankReconciliationSchema);

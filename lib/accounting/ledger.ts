import mongoose from "mongoose";
import {
  ChartOfAccount,
  JournalEntry,
  LedgerEntry,
  Transaction,
  Wallet,
  type TransactionType,
} from "@/models";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";

export interface JournalLineInput {
  accountId?: string;
  accountCode?: string;
  debitMinor: number;
  creditMinor: number;
  description?: string;
}

/**
 * Ensure default Chart of Accounts exist in MongoDB for double-entry bookkeeping.
 */
export async function ensureDefaultChartOfAccounts() {
  const defaults = [
    { code: "1001", name: "Cash & Bank Control", category: "ASSET", normalBalance: "DEBIT" },
    { code: "1101", name: "Branch Cash Vault", category: "ASSET", normalBalance: "DEBIT" },
    { code: "1201", name: "Loans & Advances Receivable", category: "ASSET", normalBalance: "DEBIT" },
    { code: "2001", name: "Customer Deposits Liability", category: "LIABILITY", normalBalance: "CREDIT" },
    { code: "2101", name: "Fixed Deposit Liability", category: "LIABILITY", normalBalance: "CREDIT" },
    { code: "2201", name: "Recurring Deposit Liability", category: "LIABILITY", normalBalance: "CREDIT" },
    { code: "2301", name: "Agent & Admin Wallet Liability", category: "LIABILITY", normalBalance: "CREDIT" },
    { code: "3001", name: "Platform Equity Capital", category: "EQUITY", normalBalance: "CREDIT" },
    { code: "4001", name: "Interest & Processing Fee Income", category: "INCOME", normalBalance: "CREDIT" },
    { code: "4101", name: "Membership Fee Income", category: "INCOME", normalBalance: "CREDIT" },
    { code: "5001", name: "Agent Commission Expense", category: "EXPENSE", normalBalance: "DEBIT" },
    { code: "5101", name: "Interest Payout Expense", category: "EXPENSE", normalBalance: "DEBIT" },
  ] as const;

  for (const acc of defaults) {
    await ChartOfAccount.findOneAndUpdate(
      { code: acc.code },
      {
        $setOnInsert: {
          businessId: `COA-${acc.code}`,
          code: acc.code,
          name: acc.name,
          category: acc.category,
          normalBalance: acc.normalBalance,
          balanceMinor: 0,
          isSystem: true,
          status: "ACTIVE",
        },
      },
      { upsert: true, new: true }
    );
  }
}

/**
 * Post a strictly balanced double-entry journal and update Chart of Accounts balances.
 */
export async function postBalancedJournal(params: {
  entryType: "JOURNAL" | "PAYMENT" | "RECEIPT" | "CONTRA";
  branchId?: mongoose.Types.ObjectId | string;
  narration: string;
  lines: JournalLineInput[];
  createdBy?: mongoose.Types.ObjectId | string;
  session?: mongoose.ClientSession;
}) {
  await ensureDefaultChartOfAccounts();

  let totalDebit = 0;
  let totalCredit = 0;

  for (const line of params.lines) {
    if (line.debitMinor < 0 || line.creditMinor < 0) {
      throw new Error("Journal line amounts cannot be negative");
    }
    if (line.debitMinor === 0 && line.creditMinor === 0) {
      throw new Error("Journal line must have a non-zero debit or credit");
    }
    totalDebit += Math.round(line.debitMinor);
    totalCredit += Math.round(line.creditMinor);
  }

  if (totalDebit !== totalCredit || totalDebit <= 0) {
    throw new Error(`Unbalanced journal entry: Debit (${totalDebit}) !== Credit (${totalCredit})`);
  }

  const [journal] = await JournalEntry.create(
    [
      {
        businessId: generateBusinessId("JRN"),
        entryType: params.entryType,
        branchId: params.branchId || undefined,
        narration: params.narration,
        totalDebitMinor: totalDebit,
        totalCreditMinor: totalCredit,
        isPosted: true,
        status: "POSTED",
        createdBy: params.createdBy || undefined,
      },
    ],
    params.session ? { session: params.session } : undefined
  );

  const ledgerDocs = [];
  for (const line of params.lines) {
    const account = line.accountId
      ? await ChartOfAccount.findById(line.accountId)
      : await ChartOfAccount.findOne({ code: line.accountCode });

    if (!account) {
      throw new Error(`Chart of Account not found (${line.accountId || line.accountCode})`);
    }

    const netDelta =
      account.normalBalance === "DEBIT"
        ? line.debitMinor - line.creditMinor
        : line.creditMinor - line.debitMinor;

    await ChartOfAccount.updateOne(
      { _id: account._id },
      { $inc: { balanceMinor: netDelta } },
      params.session ? { session: params.session } : undefined
    );

    ledgerDocs.push({
      businessId: generateBusinessId("LDG"),
      journalEntryId: journal._id,
      accountId: account._id,
      accountCode: account.code,
      accountName: account.name,
      branchId: params.branchId || undefined,
      debitMinor: Math.round(line.debitMinor),
      creditMinor: Math.round(line.creditMinor),
      description: line.description || params.narration,
      status: "POSTED" as const,
      createdBy: params.createdBy || undefined,
    });
  }

  await LedgerEntry.insertMany(ledgerDocs, params.session ? { session: params.session } : {});
  return journal;
}

/**
 * Record an immutable financial transaction with its corresponding double-entry journal.
 */
export async function recordFinancialTransaction(params: {
  type: TransactionType;
  senderName: string;
  receiverName: string;
  amountRupees: number;
  branchId: mongoose.Types.ObjectId | string;
  agentId?: mongoose.Types.ObjectId | string;
  customerId?: mongoose.Types.ObjectId | string;
  walletId?: mongoose.Types.ObjectId | string;
  description: string;
  idempotencyKey?: string;
  createdBy?: mongoose.Types.ObjectId | string;
  debitAccountCode?: string;
  creditAccountCode?: string;
}) {
  if (params.idempotencyKey) {
    const existing = await Transaction.findOne({ idempotencyKey: params.idempotencyKey });
    if (existing) return existing;
  }

  const amountMinor = toMinorUnits(params.amountRupees);
  if (amountMinor <= 0) {
    throw new Error("Transaction amount must be positive");
  }

  const debitCode = params.debitAccountCode || "1001";
  const creditCode = params.creditAccountCode || "2001";

  const journal = await postBalancedJournal({
    entryType: params.type === "WITHDRAWAL" || params.type === "LOAN_DISBURSEMENT" ? "PAYMENT" : "RECEIPT",
    branchId: params.branchId,
    narration: `${params.type}: ${params.description}`,
    lines: [
      { accountCode: debitCode, debitMinor: amountMinor, creditMinor: 0, description: params.description },
      { accountCode: creditCode, debitMinor: 0, creditMinor: amountMinor, description: params.description },
    ],
    createdBy: params.createdBy,
  });

  const txn = await Transaction.create({
    businessId: generateBusinessId("TXN"),
    referenceNumber: generateBusinessId("REF"),
    idempotencyKey: params.idempotencyKey || undefined,
    type: params.type,
    senderName: params.senderName,
    receiverName: params.receiverName,
    amountMinor,
    branchId: params.branchId,
    agentId: params.agentId || undefined,
    customerId: params.customerId || undefined,
    walletId: params.walletId || undefined,
    journalEntryId: journal._id,
    description: params.description,
    isImmutable: true,
    status: "POSTED",
    createdBy: params.createdBy || undefined,
  });

  return txn;
}

/**
 * Reverse an immutable posted transaction by creating a compensating reversal entry.
 */
export async function reverseTransaction(params: {
  transactionId: string;
  reason: string;
  actorId: mongoose.Types.ObjectId | string;
}) {
  const original = await Transaction.findById(params.transactionId);
  if (!original) throw new Error("Transaction not found");
  if (original.status === "REVERSED") throw new Error("Transaction is already reversed");

  const journal = await postBalancedJournal({
    entryType: "JOURNAL",
    branchId: original.branchId,
    narration: `REVERSAL of ${original.businessId}: ${params.reason}`,
    lines: [
      { accountCode: "2001", debitMinor: original.amountMinor, creditMinor: 0, description: params.reason },
      { accountCode: "1001", debitMinor: 0, creditMinor: original.amountMinor, description: params.reason },
    ],
    createdBy: params.actorId,
  });

  if (original.walletId) {
    const delta =
      original.type === "DEPOSIT" || original.type === "WALLET_RECHARGE"
        ? -original.amountMinor
        : original.amountMinor;
    await Wallet.updateOne(
      { _id: original.walletId },
      { $inc: { balanceMinor: delta, availableBalanceMinor: delta } }
    );
  }

  await Transaction.updateOne({ _id: original._id }, { $set: { status: "REVERSED", updatedBy: params.actorId } });

  const reversal = await Transaction.create({
    businessId: generateBusinessId("REV"),
    referenceNumber: generateBusinessId("REF"),
    type: "REVERSAL",
    senderName: original.receiverName,
    receiverName: original.senderName,
    amountMinor: original.amountMinor,
    branchId: original.branchId,
    agentId: original.agentId,
    customerId: original.customerId,
    walletId: original.walletId,
    journalEntryId: journal._id,
    reversedTransactionId: original._id,
    description: `Reversal of ${original.businessId}: ${params.reason}`,
    isImmutable: true,
    status: "POSTED",
    createdBy: params.actorId,
  });

  return reversal;
}

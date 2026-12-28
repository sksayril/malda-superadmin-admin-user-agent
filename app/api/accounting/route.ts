import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { BankReconciliation, ChartOfAccount, JournalEntry, LedgerEntry } from "@/models";
import { requireSuperAdmin } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { ensureDefaultChartOfAccounts, postBalancedJournal } from "@/lib/accounting/ledger";
import { journalEntrySchema } from "@/lib/validations";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";

export async function GET() {
  try {
    await requireSuperAdmin();
    await connectDB();
    await ensureDefaultChartOfAccounts();

    const [accounts, journals, ledgerEntries, reconciliations] = await Promise.all([
      ChartOfAccount.find().sort({ code: 1 }).lean(),
      JournalEntry.find().sort({ createdAt: -1 }).limit(30).lean(),
      LedgerEntry.find().sort({ createdAt: -1 }).limit(50).lean(),
      BankReconciliation.find().sort({ statementDate: -1 }).limit(20).lean(),
    ]);

    // Compute Trial Balance, P&L, Balance Sheet totals from Chart of Accounts
    const sumByCat = (cat: string) =>
      accounts.filter((a) => a.category === cat).reduce((s, a) => s + a.balanceMinor, 0);

    const assetsMinor = sumByCat("ASSET");
    const liabilitiesMinor = sumByCat("LIABILITY");
    const equityMinor = sumByCat("EQUITY");
    const incomeMinor = sumByCat("INCOME");
    const expenseMinor = sumByCat("EXPENSE");

    return apiSuccess({
      accounts,
      journals,
      ledgerEntries,
      reconciliations,
      statements: {
        assetsMinor,
        liabilitiesMinor,
        equityMinor,
        incomeMinor,
        expenseMinor,
        netProfitMinor: incomeMinor - expenseMinor,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireSuperAdmin();
    await connectDB();
    const body = await request.json();

    if (body.kind === "RECONCILIATION") {
      const stmtMinor = toMinorUnits(Number(body.statementBalance || 0));
      const bookMinor = toMinorUnits(Number(body.bookBalance || 0));
      const diff = stmtMinor - bookMinor;
      const rec = await BankReconciliation.create({
        businessId: generateBusinessId("REC"),
        bankAccountName: String(body.bankAccountName || "Main Operating Bank"),
        statementDate: new Date(body.statementDate || Date.now()),
        statementBalanceMinor: stmtMinor,
        bookBalanceMinor: bookMinor,
        differenceMinor: diff,
        notes: body.notes ? String(body.notes) : undefined,
        status: diff === 0 ? "MATCHED" : "UNRECONCILED",
        createdBy: session.userId,
      });
      return apiSuccess(rec, "Bank reconciliation recorded", 201);
    }

    const parsed = journalEntrySchema.parse(body);
    const journal = await postBalancedJournal({
      entryType: parsed.entryType,
      branchId: parsed.branchId,
      narration: parsed.narration,
      lines: parsed.lines.map((l) => ({
        accountId: l.accountId,
        debitMinor: toMinorUnits(l.debit),
        creditMinor: toMinorUnits(l.credit),
        description: l.description,
      })),
      createdBy: session.userId,
    });

    return apiSuccess(journal, "Balanced journal entry posted", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

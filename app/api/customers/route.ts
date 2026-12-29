import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Customer, FixedDeposit, Loan, Membership, Wallet } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { resolveBranchFilter, resolveWriteBranchId } from "@/lib/branch-access";
import { apiSuccess, handleApiError, parsePagination } from "@/lib/api-response";
import { customerCreateSchema } from "@/lib/validations";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const { page, limit, skip, search, status, branchId } = parsePagination(request.nextUrl.searchParams);
    const agentId = request.nextUrl.searchParams.get("agentId") || "";
    const kycStatus = request.nextUrl.searchParams.get("kycStatus") || "";
    const branchScope = resolveBranchFilter(session, branchId);

    const filter: Record<string, unknown> = { ...branchScope };
    if (status && status !== "ALL") filter.status = status;
    if (agentId) filter.agentId = agentId;
    if (kycStatus) filter.kycStatus = kycStatus;
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { businessId: { $regex: search, $options: "i" } },
      ];
    }

    const [items, total, countsAgg, accounts, loans, fds, sharesAgg] = await Promise.all([
      Customer.find(filter)
        .populate("branchId", "name code")
        .populate("agentId", "name businessId")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Customer.countDocuments(filter),
      Customer.aggregate([{ $match: branchScope }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
      Account.find(branchScope).lean(),
      Loan.aggregate([
        { $match: branchScope },
        { $group: { _id: "$customerId", totalLoan: { $sum: "$principalMinor" } } },
      ]),
      FixedDeposit.aggregate([
        { $match: branchScope },
        { $group: { _id: "$customerId", totalFd: { $sum: "$depositAmountMinor" } } },
      ]),
      Membership.aggregate([
        { $match: { ...branchScope, status: "ACTIVE" } },
        {
          $group: {
            _id: "$customerId",
            totalSharesCount: { $sum: "$sharesCount" },
            totalShareAmountMinor: { $sum: "$shareAmountMinor" },
          },
        },
      ]),
    ]);

    const accByCust = Object.fromEntries(accounts.map((a) => [String(a.customerId), a.balanceMinor]));
    const loanByCust = Object.fromEntries(loans.map((l) => [String(l._id), l.totalLoan]));
    const fdByCust = Object.fromEntries(fds.map((f) => [String(f._id), f.totalFd]));
    const sharesByCust = Object.fromEntries(sharesAgg.map((s) => [String(s._id), s]));

    const enriched = items.map((c) => ({
      ...c,
      accountBalanceMinor: accByCust[String(c._id)] || 0,
      loanTotalMinor: loanByCust[String(c._id)] || 0,
      fdTotalMinor: fdByCust[String(c._id)] || 0,
      totalSharesCount: sharesByCust[String(c._id)]?.totalSharesCount || 0,
      totalShareAmountMinor: sharesByCust[String(c._id)]?.totalShareAmountMinor || 0,
    }));

    const statusCounts = Object.fromEntries(countsAgg.map((c) => [c._id, c.count]));
    const totalMemberBalanceMinor = accounts.reduce((sum, a) => sum + a.balanceMinor, 0);

    return apiSuccess(
      { items: enriched, statusCounts, totalMemberBalanceMinor },
      "Members retrieved",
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
    const parsed = customerCreateSchema.parse(body);
    const targetBranchId = resolveWriteBranchId(session, parsed.branchId);
    const count = await Customer.countDocuments();

    const customer = await Customer.create({
      businessId: generateBusinessId("MEM", 100245 + count),
      branchId: targetBranchId,
      agentId: parsed.agentId || undefined,
      name: parsed.name,
      email: parsed.email || undefined,
      phone: parsed.phone,
      avatarS3Key: body.profilePhotoS3Key ? String(body.profilePhotoS3Key) : undefined,
      address: parsed.address,
      city: parsed.city,
      state: parsed.state,
      nomineeName: parsed.nomineeName,
      nomineeRelation: parsed.nomineeRelation,
      panNumber: parsed.panNumber,
      aadhaarLast4: parsed.aadhaarLast4,
      membershipStatus: "ACTIVE",
      kycStatus: "PENDING",
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await Promise.all([
      Account.create({
        businessId: generateBusinessId("ACC"),
        customerId: customer._id,
        branchId: targetBranchId,
        accountType: "MEMBER_LEDGER",
        balanceMinor: 0,
        availableBalanceMinor: 0,
        status: "ACTIVE",
        createdBy: session.userId,
      }),
      Wallet.create({
        businessId: generateBusinessId("WLT"),
        ownerType: "CUSTOMER",
        ownerId: customer._id,
        ownerName: customer.name,
        branchId: targetBranchId,
        balanceMinor: 0,
        availableBalanceMinor: 0,
        status: "ACTIVE",
        createdBy: session.userId,
      }),
    ]);

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: targetBranchId,
      action: "MEMBER_CREATE",
      module: "CUSTOMERS",
      entityId: String(customer._id),
      details: `Created member ${customer.name} (${customer.businessId})`,
    });

    return apiSuccess(customer, "Member created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { FdScheme } from "@/models";
import { requireAuth, requireSuperAdmin } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId, toMinorUnits } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireAuth();
    await connectDB();

    const showAll = request.nextUrl.searchParams.get("all") === "1" && session.role === "SUPER_ADMIN";
    const filter: Record<string, unknown> = showAll ? {} : { status: "ACTIVE" };
    const schemes = await FdScheme.find(filter).sort({ createdAt: -1 }).lean();
    return apiSuccess({ schemes });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireSuperAdmin();
    await connectDB();
    const body = await request.json();

    const name = String(body.name || "").trim();
    const minDeposit = Math.max(100, Number(body.minDeposit || 5000));
    const maxDeposit = Math.max(minDeposit, Number(body.maxDeposit || 5000000));
    const interestRatePercent = Math.max(1, Math.min(25, Number(body.interestRatePercent || 7.5)));
    const tenureMonths = Math.max(1, Math.min(240, Math.floor(Number(body.tenureMonths || 12))));
    const prematurePenaltyPercent = Math.max(0, Math.min(10, Number(body.prematurePenaltyPercent ?? 1)));

    if (!name) return apiError("FD Plan name is required", 400);

    const scheme = await FdScheme.create({
      businessId: generateBusinessId("FDP"),
      name,
      minDepositMinor: toMinorUnits(minDeposit),
      maxDepositMinor: toMinorUnits(maxDeposit),
      interestRatePercent,
      tenureMonths,
      prematurePenaltyPercent,
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "FD_SCHEME_CREATE",
      module: "FD",
      entityId: String(scheme._id),
      details: `Created FD plan ${scheme.name}: ${interestRatePercent}% for ${tenureMonths}M (₹${minDeposit}-₹${maxDeposit})`,
    });

    return apiSuccess(scheme, `FD Plan "${scheme.name}" created`, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

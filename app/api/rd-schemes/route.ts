import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RdScheme } from "@/models";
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
    const schemes = await RdScheme.find(filter).sort({ createdAt: -1 }).lean();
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
    const minInstallment = Math.max(50, Number(body.minInstallment || 500));
    const maxInstallment = Math.max(minInstallment, Number(body.maxInstallment || 100000));
    const interestRatePercent = Math.max(1, Math.min(25, Number(body.interestRatePercent || 7.5)));
    const tenureMonths = Math.max(1, Math.min(240, Math.floor(Number(body.tenureMonths || 12))));
    const frequency =
      body.frequency === "DAILY" || body.frequency === "WEEKLY" ? body.frequency : "MONTHLY";

    if (!name) return apiError("RD Plan name is required", 400);

    const scheme = await RdScheme.create({
      businessId: generateBusinessId("RDP"),
      name,
      minInstallmentMinor: toMinorUnits(minInstallment),
      maxInstallmentMinor: toMinorUnits(maxInstallment),
      interestRatePercent,
      tenureMonths,
      frequency,
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      action: "RD_SCHEME_CREATE",
      module: "RD",
      entityId: String(scheme._id),
      details: `Created RD plan ${scheme.name} (${frequency}): ${interestRatePercent}% for ${tenureMonths} installments`,
    });

    return apiSuccess(scheme, `RD Plan "${scheme.name}" created`, 201);
  } catch (error) {
    return handleApiError(error);
  }
}

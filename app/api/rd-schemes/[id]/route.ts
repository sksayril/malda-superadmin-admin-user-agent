import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { RdScheme } from "@/models";
import { requireSuperAdmin } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { toMinorUnits } from "@/lib/utils";

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;
    const body = await request.json();

    const scheme = await RdScheme.findById(id);
    if (!scheme) return apiError("RD Plan not found", 404);

    if (body.name) scheme.name = String(body.name).trim();
    if (body.minInstallment !== undefined) scheme.minInstallmentMinor = toMinorUnits(Number(body.minInstallment));
    if (body.maxInstallment !== undefined) scheme.maxInstallmentMinor = toMinorUnits(Number(body.maxInstallment));
    if (body.interestRatePercent !== undefined) scheme.interestRatePercent = Number(body.interestRatePercent);
    if (body.tenureMonths !== undefined) scheme.tenureMonths = Math.floor(Number(body.tenureMonths));
    if (body.frequency === "MONTHLY" || body.frequency === "DAILY" || body.frequency === "WEEKLY") {
      scheme.frequency = body.frequency;
    }
    if (body.status === "ACTIVE" || body.status === "INACTIVE") scheme.status = body.status;

    await scheme.save();
    return apiSuccess(scheme, "RD Plan updated");
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    await requireSuperAdmin();
    await connectDB();
    const { id } = await context.params;
    const deleted = await RdScheme.findByIdAndDelete(id);
    if (!deleted) return apiError("RD Plan not found", 404);
    return apiSuccess(deleted, "RD Plan deleted");
  } catch (error) {
    return handleApiError(error);
  }
}

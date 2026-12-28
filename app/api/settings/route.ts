import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { SystemSetting } from "@/models";
import { requireBranchAdmin } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET() {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const filter =
      session.role === "SUPER_ADMIN"
        ? { scope: "GLOBAL" as const }
        : { scope: "BRANCH" as const, branchId: session.branchId };

    let setting = await SystemSetting.findOne(filter);
    if (!setting) {
      setting = await SystemSetting.create({
        businessId: generateBusinessId("SET"),
        scope: session.role === "SUPER_ADMIN" ? "GLOBAL" : "BRANCH",
        branchId: session.role === "SUPER_ADMIN" ? undefined : session.branchId,
      });
    }

    return apiSuccess(setting);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const body = await request.json();

    const filter =
      session.role === "SUPER_ADMIN"
        ? { scope: "GLOBAL" as const }
        : { scope: "BRANCH" as const, branchId: session.branchId };

    const updated = await SystemSetting.findOneAndUpdate(
      filter,
      {
        $set: {
          organizationName: body.organizationName,
          currency: body.currency,
          timezone: body.timezone,
          dateFormat: body.dateFormat,
          language: body.language,
          maintenanceMode: Boolean(body.maintenanceMode),
          sessionTimeoutMinutes: Number(body.sessionTimeoutMinutes || 60),
          requireTwoFactorForAdmins: Boolean(body.requireTwoFactorForAdmins),
          emailNotificationsEnabled: Boolean(body.emailNotificationsEnabled),
          smsOtpEnabled: Boolean(body.smsOtpEnabled),
          fcmPushReady: Boolean(body.fcmPushReady),
          updatedBy: session.userId,
        },
        $setOnInsert: {
          businessId: generateBusinessId("SET"),
          scope: session.role === "SUPER_ADMIN" ? "GLOBAL" : "BRANCH",
          branchId: session.role === "SUPER_ADMIN" ? undefined : session.branchId,
        },
      },
      { upsert: true, new: true }
    );

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: session.branchId,
      action: "SETTINGS_UPDATE",
      module: "SETTINGS",
      details: "Updated system settings configuration",
    });

    return apiSuccess(updated, "Settings saved");
  } catch (error) {
    return handleApiError(error);
  }
}

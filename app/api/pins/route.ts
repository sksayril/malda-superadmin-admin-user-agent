import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { PinRecord, User } from "@/models";
import { hashPassword } from "@/lib/auth";
import { requireBranchAdmin } from "@/lib/permissions";
import { assertBranchAccess, resolveBranchFilter } from "@/lib/branch-access";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { pinActionSchema } from "@/lib/validations";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();

    const branchScope = resolveBranchFilter(session, request.nextUrl.searchParams.get("branchId"));
    const items = await PinRecord.find(branchScope)
      .select("-pinHash") // NEVER expose PIN hash or plaintext PIN
      .populate("branchId", "name code")
      .sort({ updatedAt: -1 })
      .lean();

    return apiSuccess({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireBranchAdmin();
    await connectDB();
    const body = await request.json();
    const parsed = pinActionSchema.parse(body);

    const targetUser = await User.findById(parsed.targetUserId);
    if (!targetUser) return apiError("Target user not found", 404);
    if (targetUser.branchId) assertBranchAccess(session, targetUser.branchId);

    if (parsed.action === "CREATE" || parsed.action === "RESET") {
      const pinValue = parsed.pin || String(Math.floor(1000 + Math.random() * 9000));
      const pinHash = await hashPassword(pinValue);
      const record = await PinRecord.findOneAndUpdate(
        { userId: targetUser._id },
        {
          $set: {
            userName: targetUser.name,
            userRole: targetUser.role,
            branchId: targetUser.branchId || session.branchId,
            pinHash,
            failedAttempts: 0,
            lastChangedAt: new Date(),
            status: "ACTIVE",
            updatedBy: session.userId,
          },
          $setOnInsert: {
            businessId: generateBusinessId("PIN"),
            createdBy: session.userId,
          },
        },
        { upsert: true, new: true }
      ).select("-pinHash");

      await logAudit({
        actorId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        branchId: targetUser.branchId,
        action: `PIN_${parsed.action}`,
        module: "PIN_MANAGEMENT",
        entityId: String(record._id),
        details: `Updated transaction PIN for ${targetUser.name} (never stored in plaintext)`,
      });

      return apiSuccess(record, `PIN ${parsed.action.toLowerCase()} completed securely`);
    }

    const nextStatus = parsed.action === "LOCK" ? "LOCKED" : "ACTIVE";
    const updated = await PinRecord.findOneAndUpdate(
      { userId: targetUser._id },
      { $set: { status: nextStatus, updatedBy: session.userId } },
      { new: true }
    ).select("-pinHash");

    return apiSuccess(updated, `PIN ${nextStatus.toLowerCase()}`);
  } catch (error) {
    return handleApiError(error);
  }
}

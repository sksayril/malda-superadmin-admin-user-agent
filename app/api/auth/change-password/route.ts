import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { changePasswordSchema } from "@/lib/validations";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth();
    await connectDB();
    const body = await request.json();
    const parsed = changePasswordSchema.parse(body);

    const user = await User.findById(session.userId);
    if (!user) return apiError("User not found", 404);

    const valid = await verifyPassword(parsed.currentPassword, user.passwordHash);
    if (!valid) return apiError("Current password is incorrect", 400);

    const passwordHash = await hashPassword(parsed.newPassword);
    await User.updateOne({ _id: user._id }, { $set: { passwordHash } });

    await logAudit({
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      branchId: user.branchId,
      action: "CHANGE_PASSWORD",
      module: "AUTH",
      details: "User updated password",
    });

    return apiSuccess(null, "Password changed successfully");
  } catch (error) {
    return handleApiError(error);
  }
}

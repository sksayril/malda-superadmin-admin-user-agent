import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Session, User } from "@/models";
import { hashPassword, hashToken } from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { resetPasswordSchema } from "@/lib/validations";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const parsed = resetPasswordSchema.parse(body);

    const user = await User.findOne({
      resetTokenHash: hashToken(parsed.token),
      resetTokenExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return apiError("Invalid or expired password reset token", 400);
    }

    const passwordHash = await hashPassword(parsed.password);
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          passwordHash,
          resetTokenHash: null,
          resetTokenExpiresAt: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }
    );

    await Session.updateMany(
      { userId: user._id, status: "ACTIVE" },
      { $set: { status: "REVOKED", revokedAt: new Date() } }
    );

    await logAudit({
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      branchId: user.branchId,
      action: "PASSWORD_RESET",
      module: "AUTH",
      details: "Password reset completed and active sessions revoked",
    });

    return apiSuccess(null, "Password has been reset successfully. Please sign in.");
  } catch (error) {
    return handleApiError(error);
  }
}

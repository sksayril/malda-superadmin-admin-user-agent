import { cookies } from "next/headers";
import { connectDB } from "@/lib/mongodb";
import { Session, User } from "@/models";
import {
  REFRESH_COOKIE,
  hashToken,
  setAuthCookies,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "@/lib/auth";
import { apiError, apiSuccess } from "@/lib/api-response";

export async function POST() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
  if (!refreshToken) return apiError("Refresh token missing", 401);

  const decoded = await verifyRefreshToken(refreshToken);
  if (!decoded) return apiError("Invalid refresh token", 401);

  await connectDB();
  const session = await Session.findOne({
    businessId: decoded.sessionId,
    refreshTokenHash: hashToken(refreshToken),
    status: "ACTIVE",
  });

  if (!session || session.expiresAt < new Date()) {
    return apiError("Session expired or revoked", 401);
  }

  const user = await User.findById(session.userId);
  if (!user || user.status !== "ACTIVE") {
    return apiError("Account not active", 403);
  }

  const newRefreshToken = await signRefreshToken({
    userId: String(user._id),
    sessionId: session.businessId,
  });

  await Session.updateOne(
    { _id: session._id },
    { $set: { refreshTokenHash: hashToken(newRefreshToken) } }
  );

  const accessToken = await signAccessToken({
    userId: String(user._id),
    businessId: user.businessId,
    name: user.name,
    email: user.email,
    role: user.role,
    branchId: user.branchId ? String(user.branchId) : undefined,
    sessionId: session.businessId,
    permissions: Array.isArray(user.permissions) ? user.permissions.map(String) : [],
  });

  await setAuthCookies(accessToken, newRefreshToken, true);
  return apiSuccess({ refreshed: true }, "Session refreshed");
}

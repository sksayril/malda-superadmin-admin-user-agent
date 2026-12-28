import { connectDB } from "@/lib/mongodb";
import { Branch, Notification, Session, User } from "@/models";
import { requireAuth } from "@/lib/permissions";
import { apiSuccess, handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    const session = await requireAuth();
    await connectDB();

    const [user, branch, notifications, activeSessions] = await Promise.all([
      User.findById(session.userId)
        .select("businessId name email phone role branchId status twoFactorEnabled lastLoginAt permissions")
        .lean(),
      session.branchId ? Branch.findById(session.branchId).select("businessId code name city state").lean() : null,
      Notification.find({ userId: session.userId, status: "ACTIVE" })
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Session.find({ userId: session.userId, status: "ACTIVE" })
        .select("businessId userAgent ipAddress createdAt expiresAt")
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    return apiSuccess({
      user,
      branch,
      notifications,
      activeSessions,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

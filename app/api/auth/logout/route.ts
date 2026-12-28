import { clearAuthCookies, getCurrentSession } from "@/lib/auth";
import { connectDB } from "@/lib/mongodb";
import { Session } from "@/models";
import { apiSuccess } from "@/lib/api-response";
import { logAudit } from "@/lib/services/audit";

export async function POST() {
  const session = await getCurrentSession();
  if (session) {
    await connectDB();
    await Session.updateOne(
      { businessId: session.sessionId },
      { $set: { status: "REVOKED", revokedAt: new Date() } }
    );
    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId: session.branchId,
      action: "LOGOUT",
      module: "AUTH",
      details: "User logged out and session revoked",
    });
  }
  await clearAuthCookies();
  return apiSuccess(null, "Logged out successfully");
}

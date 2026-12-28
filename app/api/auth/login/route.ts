import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Agent, Admin, User } from "@/models";
import {
  verifyPassword,
  createUserSession,
  setAuthCookies,
  generateNumericOtp,
  hashToken,
} from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { loginSchema } from "@/lib/validations";
import { logAudit } from "@/lib/services/audit";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const parsed = loginSchema.parse(body);

    const rawIdentifier = parsed.identifier.trim();
    const identifier = rawIdentifier.toLowerCase();
    const expectedRole = typeof body.expectedRole === "string" ? body.expectedRole : undefined;

    let user = await User.findOne({
      $or: [
        { email: identifier },
        { username: identifier },
        { businessId: rawIdentifier.toUpperCase() },
        { phone: rawIdentifier },
      ],
    });

    if (!user) {
      const agentMatch = await Agent.findOne({
        $or: [{ businessId: rawIdentifier.toUpperCase() }, { phone: rawIdentifier }],
      });
      if (agentMatch?.userId) {
        user = await User.findById(agentMatch.userId);
      }
    }

    const ip = request.headers.get("x-forwarded-for") || "127.0.0.1";
    const ua = request.headers.get("user-agent") || "Unknown";

    if (!user) {
      await logAudit({
        actorName: identifier,
        actorRole: "UNKNOWN",
        action: "LOGIN_FAILED",
        module: "AUTH",
        details: "Invalid credentials (user not found)",
        ipAddress: ip,
        status: "FAILED",
      });
      return apiError("Invalid email/username or password", 401);
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      return apiError(
        `Account temporarily locked due to multiple failed attempts. Try again after ${user.lockedUntil.toLocaleTimeString()}.`,
        423
      );
    }

    if (user.status === "BLOCKED") {
      await logAudit({
        actorId: user._id,
        actorName: user.name,
        actorRole: user.role,
        branchId: user.branchId,
        action: "LOGIN_BLOCKED",
        module: "AUTH",
        details: "Blocked account attempted login",
        ipAddress: ip,
        status: "DENIED",
      });
      return apiError("Your account has been blocked by an administrator. Please contact support.", 403);
    }

    if (user.status === "PENDING") {
      return apiError("Your account is pending activation. Please complete verification or await approval.", 403);
    }

    if (user.status === "INACTIVE") {
      return apiError("Your account is currently inactive.", 403);
    }

    if (expectedRole && user.role !== expectedRole) {
      return apiError(
        `This account belongs to ${user.role.replace(/_/g, " ")}. Please use the matching login portal.`,
        403
      );
    }

    const valid = await verifyPassword(parsed.password, user.passwordHash);
    if (!valid) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const update: Record<string, unknown> = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= MAX_FAILED_ATTEMPTS) {
        update.lockedUntil = new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000);
      }
      await User.updateOne({ _id: user._id }, { $set: update });

      await logAudit({
        actorId: user._id,
        actorName: user.name,
        actorRole: user.role,
        branchId: user.branchId,
        action: "LOGIN_FAILED",
        module: "AUTH",
        details: `Invalid password (attempt ${nextAttempts}/${MAX_FAILED_ATTEMPTS})`,
        ipAddress: ip,
        status: "FAILED",
      });

      return apiError("Invalid email/username or password", 401);
    }

    // Two-Factor / OTP challenge if enabled
    if (user.twoFactorEnabled && !parsed.otpCode) {
      const otp = generateNumericOtp();
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            otpCodeHash: hashToken(otp),
            otpExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
          },
        }
      );
      return apiSuccess(
        {
          requiresTwoFactor: true,
          email: user.email,
          devOtpHint: process.env.NODE_ENV !== "production" ? otp : undefined,
        },
        "Two-factor verification code generated"
      );
    }

    if (user.twoFactorEnabled && parsed.otpCode) {
      if (
        !user.otpCodeHash ||
        !user.otpExpiresAt ||
        user.otpExpiresAt < new Date() ||
        hashToken(parsed.otpCode) !== user.otpCodeHash
      ) {
        return apiError("Invalid or expired verification code", 401);
      }
    }

    // Reset lockout & update login metadata
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          otpCodeHash: null,
          otpExpiresAt: null,
          lastLoginAt: new Date(),
          lastLoginIp: ip,
        },
      }
    );

    if (user.role === "BRANCH_ADMIN") {
      await Admin.updateOne({ userId: user._id }, { $set: { lastLoginAt: new Date() } });
    }

    const { accessToken, refreshToken } = await createUserSession({
      userId: String(user._id),
      businessId: user.businessId,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId ? String(user.branchId) : undefined,
      permissions: Array.isArray(user.permissions) ? user.permissions.map(String) : [],
      rememberMe: parsed.rememberMe,
      userAgent: ua,
      ipAddress: ip,
    });

    await setAuthCookies(accessToken, refreshToken, parsed.rememberMe);

    await logAudit({
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      branchId: user.branchId,
      action: "LOGIN_SUCCESS",
      module: "AUTH",
      details: "User signed in successfully",
      ipAddress: ip,
      status: "SUCCESS",
    });

    const redirectTo =
      user.role === "SUPER_ADMIN"
        ? "/super-admin/dashboard"
        : user.role === "BRANCH_ADMIN"
          ? "/admin/dashboard"
          : user.role === "EMPLOYEE"
            ? "/employee/dashboard"
            : user.role === "AGENT"
              ? "/agent/dashboard"
              : user.role === "CUSTOMER"
                ? "/customer/dashboard"
                : "/auth/unauthorized";

    return apiSuccess(
      {
        user: {
          id: String(user._id),
          businessId: user.businessId,
          name: user.name,
          email: user.email,
          role: user.role,
          branchId: user.branchId ? String(user.branchId) : undefined,
        },
        redirectTo,
      },
      "Login successful"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

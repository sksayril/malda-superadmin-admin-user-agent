import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models";
import { createUserSession, hashToken, setAuthCookies } from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { verifyOtpSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const parsed = verifyOtpSchema.parse(body);

    const user = await User.findOne({ email: parsed.email.toLowerCase() });
    if (
      !user ||
      !user.otpCodeHash ||
      !user.otpExpiresAt ||
      user.otpExpiresAt < new Date() ||
      hashToken(parsed.otp) !== user.otpCodeHash
    ) {
      return apiError("Invalid or expired OTP code", 400);
    }

    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          emailVerified: true,
          otpCodeHash: null,
          otpExpiresAt: null,
        },
      }
    );

    if (user.status === "ACTIVE" && (parsed.purpose === "LOGIN" || parsed.purpose === "TWO_FACTOR")) {
      const { accessToken, refreshToken } = await createUserSession({
        userId: String(user._id),
        businessId: user.businessId,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.branchId ? String(user.branchId) : undefined,
        permissions: Array.isArray(user.permissions) ? user.permissions.map(String) : [],
      });
      await setAuthCookies(accessToken, refreshToken, false);
    }

    return apiSuccess(
      {
        email: user.email,
        emailVerified: true,
        role: user.role,
      },
      "OTP verified successfully"
    );
  } catch (error) {
    return handleApiError(error);
  }
}

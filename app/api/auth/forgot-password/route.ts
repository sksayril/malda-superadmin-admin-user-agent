import { NextRequest } from "next/server";
import crypto from "crypto";
import { connectDB } from "@/lib/mongodb";
import { User } from "@/models";
import { hashToken } from "@/lib/auth";
import { apiSuccess, handleApiError } from "@/lib/api-response";
import { forgotPasswordSchema } from "@/lib/validations";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const parsed = forgotPasswordSchema.parse(body);

    const user = await User.findOne({ email: parsed.email.toLowerCase() });
    let devResetToken: string | undefined;

    if (user) {
      const rawToken = crypto.randomBytes(24).toString("hex");
      await User.updateOne(
        { _id: user._id },
        {
          $set: {
            resetTokenHash: hashToken(rawToken),
            resetTokenExpiresAt: new Date(Date.now() + 30 * 60 * 1000),
          },
        }
      );
      if (process.env.NODE_ENV !== "production") {
        devResetToken = rawToken;
      }
    }

    return apiSuccess(
      { devResetToken },
      "If an account exists for that email, password reset instructions have been issued."
    );
  } catch (error) {
    return handleApiError(error);
  }
}

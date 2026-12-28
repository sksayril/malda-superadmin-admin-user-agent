import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Agent, Customer, KycDocument, User, Wallet } from "@/models";
import { generateNumericOtp, hashPassword, hashToken } from "@/lib/auth";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { signupSchema } from "@/lib/validations";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function POST(request: NextRequest) {
  try {
    await connectDB();
    const body = await request.json();
    const parsed = signupSchema.parse(body);

    const existing = await User.findOne({ email: parsed.email.toLowerCase() });
    if (existing) {
      return apiError("An account with this email already exists", 409);
    }

    const requestedRole = body.role === "SUPER_ADMIN" ? "SUPER_ADMIN" : "CUSTOMER";

    if (requestedRole === "SUPER_ADMIN") {
      const superAdminCount = await User.countDocuments({ role: "SUPER_ADMIN" });
      const bootstrapKey = String(body.bootstrapKey || "");
      const envKey = process.env.SUPER_ADMIN_BOOTSTRAP_KEY || "";

      if (superAdminCount > 0 && (!envKey || bootstrapKey !== envKey)) {
        return apiError(
          "A Super Admin already exists. Provide a valid Bootstrap Setup Key to register another Super Admin.",
          403
        );
      }

      const passwordHash = await hashPassword(parsed.password);
      const user = await User.create({
        businessId: generateBusinessId("SA"),
        name: parsed.name,
        email: parsed.email.toLowerCase(),
        phone: parsed.phone,
        passwordHash,
        role: "SUPER_ADMIN",
        status: "ACTIVE",
        emailVerified: true,
      });

      await logAudit({
        actorId: user._id,
        actorName: user.name,
        actorRole: user.role,
        action: "SUPER_ADMIN_BOOTSTRAP_SIGNUP",
        module: "AUTH",
        details: `Super Admin ${user.email} registered via bootstrap setup`,
      });

      return apiSuccess(
        { email: user.email, role: user.role, status: user.status },
        "Super Admin account created successfully. You can now log in.",
        201
      );
    }

    // Customer Registration requires valid Agent / Referral Code
    const agentCode = String(body.agentCode || "").trim().toUpperCase();
    if (!agentCode) {
      return apiError("Agent / Referral Code is required (e.g. AGT-1001)", 400);
    }

    const agent = await Agent.findOne({ businessId: agentCode, status: "ACTIVE" }).populate(
      "branchId",
      "name code"
    );
    if (!agent) {
      return apiError("Invalid or inactive Agent / Referral Code", 404);
    }

    const panNumber = String(body.panNumber || "").trim().toUpperCase();
    const aadhaarNumber = String(body.aadhaarNumber || "").replace(/\s+/g, "");
    const panS3Key = String(body.panS3Key || "");
    const aadhaarS3Key = String(body.aadhaarS3Key || "");
    const profilePhotoS3Key = String(body.profilePhotoS3Key || "");

    if (panNumber.length < 5 || aadhaarNumber.length < 8) {
      return apiError("Valid PAN Number and Aadhaar Number are required", 400);
    }
    if (!panS3Key || !aadhaarS3Key) {
      return apiError("Please upload both PAN Card photo and Aadhaar Card photo", 400);
    }

    const otp = generateNumericOtp();
    const passwordHash = await hashPassword(parsed.password);
    const custCount = await Customer.countDocuments();
    const memBusinessId = generateBusinessId("MEM", 100245 + custCount);

    const user = await User.create({
      businessId: memBusinessId,
      name: parsed.name,
      email: parsed.email.toLowerCase(),
      phone: parsed.phone,
      passwordHash,
      role: "CUSTOMER",
      branchId: agent.branchId._id || agent.branchId,
      avatarKey: profilePhotoS3Key || undefined,
      status: "PENDING",
      emailVerified: false,
      otpCodeHash: hashToken(otp),
      otpExpiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    const customer = await Customer.create({
      businessId: memBusinessId,
      userId: user._id,
      branchId: agent.branchId._id || agent.branchId,
      agentId: agent._id,
      name: parsed.name,
      email: parsed.email.toLowerCase(),
      phone: parsed.phone,
      avatarS3Key: profilePhotoS3Key || undefined,
      address: String(body.address || "Address Pending"),
      city: String(body.city || "City"),
      state: String(body.state || "State"),
      nomineeName: String(body.nomineeName || ""),
      nomineeRelation: String(body.nomineeRelation || ""),
      panNumber,
      aadhaarLast4: aadhaarNumber.slice(-4),
      membershipStatus: "PENDING",
      kycStatus: "PENDING",
      status: "PENDING",
      createdBy: user._id,
    });

    await Promise.all([
      Account.create({
        businessId: generateBusinessId("ACC"),
        customerId: customer._id,
        branchId: customer.branchId,
        accountType: "MEMBER_LEDGER",
        balanceMinor: 0,
        availableBalanceMinor: 0,
        status: "ACTIVE",
      }),
      Wallet.create({
        businessId: generateBusinessId("WLT"),
        ownerType: "CUSTOMER",
        ownerId: customer._id,
        ownerName: customer.name,
        branchId: customer.branchId,
        balanceMinor: 0,
        availableBalanceMinor: 0,
        status: "ACTIVE",
      }),
      KycDocument.create({
        businessId: generateBusinessId("KYC"),
        customerId: customer._id,
        branchId: customer.branchId,
        documentType: "PAN",
        documentNumberMasked: `${panNumber.slice(0, 4)}****${panNumber.slice(-1)}`,
        s3Key: panS3Key,
        mimeType: String(body.panMimeType || "image/jpeg"),
        sizeBytes: Number(body.panSizeBytes || 1024),
        status: "PENDING",
        createdBy: user._id,
      }),
      KycDocument.create({
        businessId: generateBusinessId("KYC"),
        customerId: customer._id,
        branchId: customer.branchId,
        documentType: "AADHAAR",
        documentNumberMasked: `XXXX-XXXX-${aadhaarNumber.slice(-4)}`,
        s3Key: aadhaarS3Key,
        mimeType: String(body.aadhaarMimeType || "image/jpeg"),
        sizeBytes: Number(body.aadhaarSizeBytes || 1024),
        status: "PENDING",
        createdBy: user._id,
      }),
    ]);

    await logAudit({
      actorId: user._id,
      actorName: user.name,
      actorRole: user.role,
      branchId: customer.branchId,
      action: "CUSTOMER_SIGNUP_KYC",
      module: "AUTH",
      entityId: String(customer._id),
      details: `Customer ${memBusinessId} registered under Agent ${agent.businessId} with PAN & Aadhaar KYC`,
    });

    return apiSuccess(
      {
        customerId: String(customer._id),
        businessId: customer.businessId,
        email: user.email,
        agentName: agent.name,
        branchName: (agent.branchId as unknown as { name?: string })?.name || "Assigned Branch",
        status: user.status,
      },
      "Details & KYC uploaded! Now select a Membership Plan and complete payment.",
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}

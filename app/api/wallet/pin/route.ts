import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Agent, Customer, PinRecord } from "@/models";
import { hashPassword } from "@/lib/auth";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { generateBusinessId } from "@/lib/utils";
import { logAudit } from "@/lib/services/audit";

export async function GET() {
  try {
    const session = await requireAuth(["AGENT", "CUSTOMER", "SUPER_ADMIN", "BRANCH_ADMIN"]);
    await connectDB();

    const record = await PinRecord.findOne({ userId: session.userId }).select("status lastChangedAt").lean();
    return apiSuccess({
      hasPin: Boolean(record),
      status: record?.status || null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["AGENT", "CUSTOMER", "SUPER_ADMIN", "BRANCH_ADMIN"]);
    await connectDB();

    const body = await request.json();
    const pin = String(body.pin || "").trim();
    if (!/^\d{4,6}$/.test(pin)) {
      return apiError("Transaction PIN must be 4 to 6 digits", 400);
    }

    const existing = await PinRecord.findOne({ userId: session.userId });
    if (existing) {
      return apiError("Transaction PIN already exists. Contact Branch Admin to reset if needed.", 409);
    }

    let branchId = session.branchId;
    if (!branchId) {
      const [agent, customer] = await Promise.all([
        Agent.findOne({ userId: session.userId }).select("branchId").lean(),
        Customer.findOne({ userId: session.userId }).select("branchId").lean(),
      ]);
      branchId = agent?.branchId ? String(agent.branchId) : customer?.branchId ? String(customer.branchId) : undefined;
    }

    const pinHash = await hashPassword(pin);
    await PinRecord.create({
      businessId: generateBusinessId("PIN"),
      userId: session.userId,
      userName: session.name,
      userRole: session.role,
      branchId: branchId || session.userId,
      pinHash,
      failedAttempts: 0,
      lastChangedAt: new Date(),
      status: "ACTIVE",
      createdBy: session.userId,
    });

    await logAudit({
      actorId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      branchId,
      action: "TRANSACTION_PIN_CREATE",
      module: "PIN_MANAGEMENT",
      details: "User created first-time transaction PIN",
    });

    return apiSuccess({ hasPin: true, status: "ACTIVE" }, "Transaction PIN created successfully", 201);
  } catch (error) {
    return handleApiError(error);
  }
}

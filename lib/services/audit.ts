import { AuditLog, Notification } from "@/models";
import { generateBusinessId } from "@/lib/utils";
import type mongoose from "mongoose";

/**
 * Append an immutable audit log entry.
 */
export async function logAudit(params: {
  actorId?: mongoose.Types.ObjectId | string;
  actorName: string;
  actorRole: string;
  branchId?: mongoose.Types.ObjectId | string;
  action: string;
  module: string;
  entityId?: string;
  details: string;
  ipAddress?: string;
  status?: "SUCCESS" | "FAILED" | "DENIED";
}) {
  try {
    await AuditLog.create({
      businessId: generateBusinessId("AUD"),
      actorId: params.actorId || undefined,
      actorName: params.actorName,
      actorRole: params.actorRole,
      branchId: params.branchId || undefined,
      action: params.action,
      module: params.module,
      entityId: params.entityId,
      details: params.details,
      ipAddress: params.ipAddress,
      status: params.status || "SUCCESS",
    });
  } catch (err) {
    console.error("AuditLog write failed:", err);
  }
}

/**
 * Create an in-app notification for a user.
 */
export async function createNotification(params: {
  userId: mongoose.Types.ObjectId | string;
  branchId?: mongoose.Types.ObjectId | string;
  title: string;
  message: string;
  type?: "INFO" | "SUCCESS" | "WARNING" | "ERROR";
  link?: string;
}) {
  try {
    await Notification.create({
      businessId: generateBusinessId("NTF"),
      userId: params.userId,
      branchId: params.branchId || undefined,
      title: params.title,
      message: params.message,
      type: params.type || "INFO",
      link: params.link,
    });
  } catch (err) {
    console.error("Notification write failed:", err);
  }
}

import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IApproval extends Document {
  businessId: string;
  approvalType:
    | "ADMIN_APPROVAL"
    | "EMPLOYEE_APPROVAL"
    | "AGENT_APPROVAL"
    | "MEMBERSHIP_APPROVAL"
    | "KYC_APPROVAL"
    | "LOAN_APPROVAL"
    | "FD_APPROVAL"
    | "RD_APPROVAL"
    | "DAILY_DEPOSIT_APPROVAL"
    | "MATURITY_APPROVAL"
    | "WALLET_RECHARGE"
    | "WITHDRAWAL_APPROVAL"
    | "TRANSFER_APPROVAL"
    | "REASSIGNMENT_APPROVAL";
  entityType: string;
  entityId: mongoose.Types.ObjectId;
  entityLabel: string;
  branchId?: mongoose.Types.ObjectId;
  amountMinor?: number;
  requestedBy: mongoose.Types.ObjectId;
  requestedByName: string;
  reviewedBy?: mongoose.Types.ObjectId;
  approvedBy?: mongoose.Types.ObjectId;
  remarks?: string;
  history: Array<{
    action: string;
    actorId: mongoose.Types.ObjectId;
    actorName: string;
    remarks?: string;
    timestamp: Date;
  }>;
  status: "PENDING" | "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "CANCELLED";
}

const ApprovalSchema = new Schema<IApproval>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    approvalType: { type: String, required: true, index: true },
    entityType: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId, required: true, index: true },
    entityLabel: { type: String, required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    amountMinor: { type: Number },
    requestedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    requestedByName: { type: String, required: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    remarks: { type: String },
    history: [
      {
        action: String,
        actorId: { type: Schema.Types.ObjectId, ref: "User" },
        actorName: String,
        remarks: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
    status: {
      type: String,
      enum: ["PENDING", "UNDER_REVIEW", "APPROVED", "REJECTED", "CANCELLED"],
      default: "PENDING",
      index: true,
    },
  },
  { timestamps: true, collection: "approvals" }
);

export const Approval: Model<IApproval> =
  mongoose.models.Approval || mongoose.model<IApproval>("Approval", ApprovalSchema);

export interface IKycDocument extends Document {
  businessId: string;
  customerId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  documentType: "PAN" | "AADHAAR" | "PASSPORT" | "ADDRESS_PROOF" | "PHOTO";
  documentNumberMasked: string;
  s3Key: string;
  mimeType: string;
  sizeBytes: number;
  remarks?: string;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdBy?: mongoose.Types.ObjectId;
}

const KycDocumentSchema = new Schema<IKycDocument>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    documentType: { type: String, enum: ["PAN", "AADHAAR", "PASSPORT", "ADDRESS_PROOF", "PHOTO"], required: true },
    documentNumberMasked: { type: String, required: true },
    s3Key: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    remarks: { type: String },
    verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
    verifiedAt: { type: Date },
    status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "PENDING", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "kycDocuments" }
);

export const KycDocument: Model<IKycDocument> =
  mongoose.models.KycDocument || mongoose.model<IKycDocument>("KycDocument", KycDocumentSchema);

export interface IComplaint extends Document {
  businessId: string;
  customerId?: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  assignedEmployeeId?: mongoose.Types.ObjectId;
  subject: string;
  category: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  description: string;
  resolution?: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const ComplaintSchema = new Schema<IComplaint>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    assignedEmployeeId: { type: Schema.Types.ObjectId, ref: "Employee" },
    subject: { type: String, required: true },
    category: { type: String, required: true },
    priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH", "URGENT"], default: "MEDIUM" },
    description: { type: String, required: true },
    resolution: { type: String },
    status: { type: String, enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"], default: "OPEN", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "complaints" }
);

export const Complaint: Model<IComplaint> =
  mongoose.models.Complaint || mongoose.model<IComplaint>("Complaint", ComplaintSchema);

export interface INotification extends Document {
  businessId: string;
  userId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  title: string;
  message: string;
  type: "INFO" | "SUCCESS" | "WARNING" | "ERROR";
  isRead: boolean;
  link?: string;
  status: "ACTIVE" | "ARCHIVED";
}

const NotificationSchema = new Schema<INotification>(
  {
    businessId: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, enum: ["INFO", "SUCCESS", "WARNING", "ERROR"], default: "INFO" },
    isRead: { type: Boolean, default: false, index: true },
    link: { type: String },
    status: { type: String, enum: ["ACTIVE", "ARCHIVED"], default: "ACTIVE" },
  },
  { timestamps: true, collection: "notifications" }
);

export const Notification: Model<INotification> =
  mongoose.models.Notification || mongoose.model<INotification>("Notification", NotificationSchema);

export interface IAuditLog extends Document {
  businessId: string;
  actorId?: mongoose.Types.ObjectId;
  actorName: string;
  actorRole: string;
  branchId?: mongoose.Types.ObjectId;
  action: string;
  module: string;
  entityId?: string;
  details: string;
  ipAddress?: string;
  status: "SUCCESS" | "FAILED" | "DENIED";
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    businessId: { type: String, required: true, unique: true },
    actorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    action: { type: String, required: true, index: true },
    module: { type: String, required: true, index: true },
    entityId: { type: String },
    details: { type: String, required: true },
    ipAddress: { type: String },
    status: { type: String, enum: ["SUCCESS", "FAILED", "DENIED"], default: "SUCCESS", index: true },
  },
  { timestamps: true, collection: "auditLogs" }
);

AuditLogSchema.index({ createdAt: -1 });

export const AuditLog: Model<IAuditLog> =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);

export interface IPinRecord extends Document {
  businessId: string;
  userId: mongoose.Types.ObjectId;
  userName: string;
  userRole: string;
  branchId: mongoose.Types.ObjectId;
  pinHash: string;
  failedAttempts: number;
  lastChangedAt: Date;
  status: "ACTIVE" | "LOCKED" | "RESET_REQUIRED";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
}

const PinRecordSchema = new Schema<IPinRecord>(
  {
    businessId: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    userName: { type: String, required: true },
    userRole: { type: String, required: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    pinHash: { type: String, required: true },
    failedAttempts: { type: Number, default: 0 },
    lastChangedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["ACTIVE", "LOCKED", "RESET_REQUIRED"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "pinRecords" }
);

export const PinRecord: Model<IPinRecord> =
  mongoose.models.PinRecord || mongoose.model<IPinRecord>("PinRecord", PinRecordSchema);

export interface ISystemSetting extends Document {
  businessId: string;
  scope: "GLOBAL" | "BRANCH";
  branchId?: mongoose.Types.ObjectId;
  organizationName: string;
  currency: string;
  timezone: string;
  dateFormat: string;
  language: string;
  logoS3Key?: string;
  maintenanceMode: boolean;
  sessionTimeoutMinutes: number;
  requireTwoFactorForAdmins: boolean;
  emailNotificationsEnabled: boolean;
  smsOtpEnabled: boolean;
  fcmPushReady: boolean;
  status: "ACTIVE";
  updatedBy?: mongoose.Types.ObjectId;
}

const SystemSettingSchema = new Schema<ISystemSetting>(
  {
    businessId: { type: String, required: true, unique: true },
    scope: { type: String, enum: ["GLOBAL", "BRANCH"], default: "GLOBAL", index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    organizationName: { type: String, default: "BankingPro Financial Management" },
    currency: { type: String, default: "INR" },
    timezone: { type: String, default: "Asia/Kolkata" },
    dateFormat: { type: String, default: "DD MMM YYYY" },
    language: { type: String, default: "en-IN" },
    logoS3Key: { type: String },
    maintenanceMode: { type: Boolean, default: false },
    sessionTimeoutMinutes: { type: Number, default: 60 },
    requireTwoFactorForAdmins: { type: Boolean, default: false },
    emailNotificationsEnabled: { type: Boolean, default: true },
    smsOtpEnabled: { type: Boolean, default: true },
    fcmPushReady: { type: Boolean, default: true },
    status: { type: String, enum: ["ACTIVE"], default: "ACTIVE" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "systemSettings" }
);

export const SystemSetting: Model<ISystemSetting> =
  mongoose.models.SystemSetting || mongoose.model<ISystemSetting>("SystemSetting", SystemSettingSchema);

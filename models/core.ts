import mongoose, { Schema, type Document, type Model } from "mongoose";

export type UserRole = "SUPER_ADMIN" | "BRANCH_ADMIN" | "EMPLOYEE" | "AGENT" | "CUSTOMER";
export type AccountStatus = "ACTIVE" | "INACTIVE" | "BLOCKED" | "PENDING";

export interface IUser extends Document {
  businessId: string;
  name: string;
  email: string;
  username?: string;
  phone?: string;
  passwordHash: string;
  role: UserRole;
  branchId?: mongoose.Types.ObjectId;
  status: AccountStatus;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  twoFactorSecret?: string;
  otpCodeHash?: string;
  otpExpiresAt?: Date;
  resetTokenHash?: string;
  resetTokenExpiresAt?: Date;
  failedLoginAttempts: number;
  lockedUntil?: Date;
  lastLoginAt?: Date;
  lastLoginIp?: string;
  avatarKey?: string;
  permissions: string[];
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    username: { type: String, sparse: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ["SUPER_ADMIN", "BRANCH_ADMIN", "EMPLOYEE", "AGENT", "CUSTOMER"],
      required: true,
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    status: {
      type: String,
      enum: ["ACTIVE", "INACTIVE", "BLOCKED", "PENDING"],
      default: "ACTIVE",
      index: true,
    },
    emailVerified: { type: Boolean, default: false },
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String },
    otpCodeHash: { type: String },
    otpExpiresAt: { type: Date },
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    lastLoginAt: { type: Date },
    lastLoginIp: { type: String },
    avatarKey: { type: String },
    permissions: [{ type: String }],
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "users" }
);

UserSchema.index({ branchId: 1, role: 1, status: 1 });

export const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>("User", UserSchema);

/* ---------------- SESSIONS ---------------- */
export interface ISession extends Document {
  businessId: string;
  userId: mongoose.Types.ObjectId;
  branchId?: mongoose.Types.ObjectId;
  refreshTokenHash: string;
  userAgent?: string;
  ipAddress?: string;
  expiresAt: Date;
  revokedAt?: Date;
  status: "ACTIVE" | "REVOKED" | "EXPIRED";
  createdAt: Date;
  updatedAt: Date;
}

const SessionSchema = new Schema<ISession>(
  {
    businessId: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    refreshTokenHash: { type: String, required: true, index: true },
    userAgent: { type: String },
    ipAddress: { type: String },
    expiresAt: { type: Date, required: true, index: true },
    revokedAt: { type: Date },
    status: { type: String, enum: ["ACTIVE", "REVOKED", "EXPIRED"], default: "ACTIVE", index: true },
  },
  { timestamps: true, collection: "sessions" }
);

export const Session: Model<ISession> =
  mongoose.models.Session || mongoose.model<ISession>("Session", SessionSchema);

/* ---------------- BRANCHES ---------------- */
export interface IBranch extends Document {
  businessId: string;
  code: string;
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  managerAdminId?: mongoose.Types.ObjectId;
  status: "ACTIVE" | "INACTIVE" | "BLOCKED";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema = new Schema<IBranch>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true },
    city: { type: String, required: true, index: true },
    state: { type: String, required: true, index: true },
    pincode: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true, lowercase: true },
    managerAdminId: { type: Schema.Types.ObjectId, ref: "Admin" },
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "BLOCKED"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "branches" }
);

export const Branch: Model<IBranch> =
  mongoose.models.Branch || mongoose.model<IBranch>("Branch", BranchSchema);

/* ---------------- ADMINS ---------------- */
export interface IAdmin extends Document {
  businessId: string;
  userId: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  designation: string;
  canManageSubAdmins: boolean;
  lastLoginAt?: Date;
  status: AccountStatus;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AdminSchema = new Schema<IAdmin>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true },
    designation: { type: String, default: "Branch Admin" },
    canManageSubAdmins: { type: Boolean, default: false },
    lastLoginAt: { type: Date },
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "BLOCKED", "PENDING"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "admins" }
);

export const Admin: Model<IAdmin> = mongoose.models.Admin || mongoose.model<IAdmin>("Admin", AdminSchema);

/* ---------------- EMPLOYEES ---------------- */
export interface IEmployee extends Document {
  businessId: string;
  userId?: mongoose.Types.ObjectId;
  employeeScope: "SUPER_ADMIN" | "BRANCH_ADMIN";
  branchId?: mongoose.Types.ObjectId;
  adminId?: mongoose.Types.ObjectId;
  roleId?: mongoose.Types.ObjectId;
  roleName: string;
  name: string;
  email: string;
  phone: string;
  department?: string;
  salaryMinor: number;
  permissions: string[];
  joinedAt: Date;
  status: AccountStatus;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const EmployeeSchema = new Schema<IEmployee>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    employeeScope: {
      type: String,
      enum: ["SUPER_ADMIN", "BRANCH_ADMIN"],
      default: "BRANCH_ADMIN",
      index: true,
    },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    adminId: { type: Schema.Types.ObjectId, ref: "Admin" },
    roleId: { type: Schema.Types.ObjectId, ref: "Role" },
    roleName: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true },
    department: { type: String, default: "Operations" },
    salaryMinor: { type: Number, default: 0 },
    permissions: [{ type: String }],
    joinedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "BLOCKED", "PENDING"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "employees" }
);

EmployeeSchema.index({ branchId: 1, status: 1 });

export const Employee: Model<IEmployee> =
  mongoose.models.Employee || mongoose.model<IEmployee>("Employee", EmployeeSchema);

/* ---------------- AGENTS ---------------- */
export interface IAgent extends Document {
  businessId: string;
  userId?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  assignedEmployeeId?: mongoose.Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  avatarS3Key?: string;
  levelName: "Bronze" | "Silver" | "Gold" | "Platinum";
  commissionRatePercent: number;
  monthlyMemberTarget: number;
  monthlyCollectionTargetMinor: number;
  totalCollectionMinor: number;
  joinedAt: Date;
  status: AccountStatus;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const AgentSchema = new Schema<IAgent>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    assignedEmployeeId: { type: Schema.Types.ObjectId, ref: "Employee" },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true },
    avatarS3Key: { type: String },
    levelName: { type: String, enum: ["Bronze", "Silver", "Gold", "Platinum"], default: "Bronze", index: true },
    commissionRatePercent: { type: Number, default: 1.0 },
    monthlyMemberTarget: { type: Number, default: 20 },
    monthlyCollectionTargetMinor: { type: Number, default: 10000000 },
    totalCollectionMinor: { type: Number, default: 0 },
    joinedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "BLOCKED", "PENDING"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "agents" }
);

AgentSchema.index({ branchId: 1, levelName: 1, status: 1 });

if (mongoose.models.Agent && !mongoose.models.Agent.schema.path("avatarS3Key")) {
  delete mongoose.models.Agent;
}

export const Agent: Model<IAgent> = mongoose.models.Agent || mongoose.model<IAgent>("Agent", AgentSchema);

/* ---------------- CUSTOMERS / MEMBERS ---------------- */
export interface ICustomer extends Document {
  businessId: string;
  userId?: mongoose.Types.ObjectId;
  branchId: mongoose.Types.ObjectId;
  agentId?: mongoose.Types.ObjectId;
  name: string;
  email?: string;
  phone: string;
  avatarS3Key?: string;
  address: string;
  city: string;
  state: string;
  membershipStatus: "ACTIVE" | "PENDING" | "EXPIRED" | "NONE";
  membershipFeeMinor: number;
  kycStatus: "PENDING" | "VERIFIED" | "REJECTED";
  panNumber?: string;
  aadhaarLast4?: string;
  nomineeName?: string;
  nomineeRelation?: string;
  joinedAt: Date;
  status: AccountStatus;
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerSchema = new Schema<ICustomer>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User" },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    agentId: { type: Schema.Types.ObjectId, ref: "Agent", index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, lowercase: true, trim: true },
    phone: { type: String, required: true, index: true },
    avatarS3Key: { type: String },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    membershipStatus: {
      type: String,
      enum: ["ACTIVE", "PENDING", "EXPIRED", "NONE"],
      default: "PENDING",
      index: true,
    },
    membershipFeeMinor: { type: Number, default: 0 },
    kycStatus: { type: String, enum: ["PENDING", "VERIFIED", "REJECTED"], default: "PENDING", index: true },
    panNumber: { type: String, uppercase: true, trim: true },
    aadhaarLast4: { type: String },
    nomineeName: { type: String },
    nomineeRelation: { type: String },
    joinedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "BLOCKED", "PENDING"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "customers" }
);

CustomerSchema.index({ branchId: 1, status: 1, createdAt: -1 });

if (mongoose.models.Customer && !mongoose.models.Customer.schema.path("avatarS3Key")) {
  delete mongoose.models.Customer;
}

export const Customer: Model<ICustomer> =
  mongoose.models.Customer || mongoose.model<ICustomer>("Customer", CustomerSchema);

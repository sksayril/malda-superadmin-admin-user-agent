import mongoose, { Schema, type Document, type Model } from "mongoose";

export interface IRole extends Document {
  businessId: string;
  name: string;
  description: string;
  branchId?: mongoose.Types.ObjectId;
  scope: "OWN_RECORDS" | "ASSIGNED_RECORDS" | "OWN_BRANCH" | "ALL_BRANCHES";
  isSystem: boolean;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const RoleSchema = new Schema<IRole>(
  {
    businessId: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", index: true },
    scope: {
      type: String,
      enum: ["OWN_RECORDS", "ASSIGNED_RECORDS", "OWN_BRANCH", "ALL_BRANCHES"],
      default: "OWN_BRANCH",
    },
    isSystem: { type: Boolean, default: false },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE", index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "roles" }
);

export const Role: Model<IRole> = mongoose.models.Role || mongoose.model<IRole>("Role", RoleSchema);

export interface IPermission extends Document {
  businessId: string;
  code: string;
  name: string;
  module: string;
  description: string;
  status: "ACTIVE" | "INACTIVE";
}

const PermissionSchema = new Schema<IPermission>(
  {
    businessId: { type: String, required: true, unique: true },
    code: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    module: { type: String, required: true, index: true },
    description: { type: String, default: "" },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
  },
  { timestamps: true, collection: "permissions" }
);

export const Permission: Model<IPermission> =
  mongoose.models.Permission || mongoose.model<IPermission>("Permission", PermissionSchema);

export interface IRolePermission extends Document {
  businessId: string;
  roleId: mongoose.Types.ObjectId;
  permissionCode: string;
  branchId?: mongoose.Types.ObjectId;
  status: "ACTIVE" | "INACTIVE";
  createdBy?: mongoose.Types.ObjectId;
}

const RolePermissionSchema = new Schema<IRolePermission>(
  {
    businessId: { type: String, required: true, unique: true },
    roleId: { type: Schema.Types.ObjectId, ref: "Role", required: true, index: true },
    permissionCode: { type: String, required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, collection: "rolePermissions" }
);

RolePermissionSchema.index({ roleId: 1, permissionCode: 1 }, { unique: true });

export const RolePermission: Model<IRolePermission> =
  mongoose.models.RolePermission || mongoose.model<IRolePermission>("RolePermission", RolePermissionSchema);

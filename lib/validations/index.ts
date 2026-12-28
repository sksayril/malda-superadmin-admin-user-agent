import { z } from "zod";

export const loginSchema = z.object({
  identifier: z.string().min(3, "Email or username is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  rememberMe: z.boolean().optional(),
  otpCode: z.string().optional(),
});

export const signupSchema = z.object({
  name: z.string().min(2, "Name is required"),
  email: z.string().email("Valid email is required"),
  phone: z.string().min(8, "Valid phone number is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email("Valid email is required"),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10, "Reset token is required"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const verifyOtpSchema = z.object({
  email: z.string().email("Valid email is required"),
  otp: z.string().length(6, "OTP must be 6 digits"),
  purpose: z.enum(["LOGIN", "EMAIL_VERIFY", "TWO_FACTOR"]).default("LOGIN"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6),
  newPassword: z.string().min(8),
});

export const branchSchema = z.object({
  name: z.string().trim().min(2, "Branch name is required"),
  code: z.string().trim().min(2).max(20).optional().or(z.literal("")),
  address: z.string().trim().min(3, "Address is required"),
  city: z.string().trim().min(2, "City is required"),
  state: z.string().trim().min(2, "State is required"),
  pincode: z.string().trim().min(4, "Pincode must be at least 4 characters").max(12),
  phone: z.string().trim().min(7, "Phone number must be at least 7 digits"),
  email: z.string().trim().email("Valid email is required"),
  status: z.enum(["ACTIVE", "INACTIVE", "BLOCKED"]).optional(),
});

export const adminCreateSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(8),
  branchId: z.string().min(1, "Branch is required"),
  designation: z.string().optional(),
  canManageSubAdmins: z.boolean().optional(),
});

export const employeeCreateSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(8).optional().or(z.literal("")),
  branchId: z.string().optional(),
  roleId: z.string().optional(),
  roleName: z.string().min(2),
  department: z.string().optional(),
  salaryMinor: z.number().nonnegative().optional(),
});

export const agentCreateSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  branchId: z.string().optional(),
  levelName: z.enum(["Bronze", "Silver", "Gold", "Platinum"]).default("Bronze"),
  commissionRatePercent: z.number().min(0).max(25).default(1),
  monthlyMemberTarget: z.number().int().nonnegative().default(20),
  monthlyCollectionTarget: z.number().nonnegative().default(100000),
  assignedEmployeeId: z.string().optional(),
});

export const customerCreateSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().optional().or(z.literal("")),
  phone: z.string().min(8),
  address: z.string().min(3),
  city: z.string().min(2),
  state: z.string().min(2),
  branchId: z.string().optional(),
  agentId: z.string().optional(),
  membershipPlanId: z.string().optional(),
  nomineeName: z.string().optional(),
  nomineeRelation: z.string().optional(),
  panNumber: z.string().optional(),
  aadhaarLast4: z.string().max(4).optional(),
});

export const loanApplicationSchema = z.object({
  customerId: z.string().min(1),
  schemeId: z.string().optional(),
  loanType: z.enum(["Personal", "Business", "Home", "Gold", "Education", "Vehicle", "Two Wheeler"]),
  principalAmount: z.number().positive(),
  interestRatePercent: z.number().min(1).max(48),
  tenureMonths: z.number().int().min(1).max(360),
  processingFee: z.number().nonnegative().default(0),
  purpose: z.string().optional(),
});

export const fdCreateSchema = z.object({
  customerId: z.string().min(1),
  schemeId: z.string().optional(),
  planName: z.string().min(2),
  depositAmount: z.number().positive(),
  interestRatePercent: z.number().min(1).max(25),
  tenureMonths: z.number().int().min(1).max(240),
});

export const rdCreateSchema = z.object({
  customerId: z.string().min(1),
  schemeId: z.string().optional(),
  planName: z.string().min(2),
  frequency: z.enum(["MONTHLY", "DAILY", "WEEKLY"]).optional(),
  monthlyInstallment: z.number().positive(),
  interestRatePercent: z.number().min(1).max(25),
  tenureMonths: z.number().int().min(1).max(240),
});

export const walletOperationSchema = z.object({
  walletId: z.string().min(1),
  operation: z.enum(["CREDIT", "DEBIT", "RECHARGE_REQUEST", "TRANSFER", "WITHDRAWAL_REQUEST"]),
  amount: z.number().positive(),
  targetWalletId: z.string().optional(),
  description: z.string().min(2),
  idempotencyKey: z.string().min(6).optional(),
});

export const journalEntrySchema = z.object({
  entryType: z.enum(["JOURNAL", "PAYMENT", "RECEIPT", "CONTRA"]),
  branchId: z.string().optional(),
  narration: z.string().min(3),
  lines: z
    .array(
      z.object({
        accountId: z.string().min(1),
        debit: z.number().nonnegative().default(0),
        credit: z.number().nonnegative().default(0),
        description: z.string().optional(),
      })
    )
    .min(2),
});

export const approvalActionSchema = z.object({
  action: z.enum(["APPROVE", "REJECT", "UNDER_REVIEW", "CANCEL"]),
  remarks: z.string().optional(),
});

export const complaintCreateSchema = z.object({
  customerId: z.string().optional(),
  subject: z.string().min(3),
  category: z.enum(["ACCOUNT", "LOAN", "FD_RD", "WALLET", "KYC", "AGENT", "OTHER"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  description: z.string().min(5),
});

export const pinActionSchema = z.object({
  targetUserId: z.string().min(1),
  action: z.enum(["CREATE", "RESET", "LOCK", "UNLOCK"]),
  pin: z.string().regex(/^\d{4,6}$/, "PIN must be 4 to 6 digits").optional(),
});

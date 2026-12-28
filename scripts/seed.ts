import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import {
  Account,
  Admin,
  Agent,
  AgentLevel,
  Approval,
  Branch,
  Complaint,
  Customer,
  Employee,
  FdScheme,
  FixedDeposit,
  KycDocument,
  Loan,
  LoanScheme,
  MembershipPlan,
  PinRecord,
  RdScheme,
  RecurringDeposit,
  Role,
  SystemSetting,
  User,
  Wallet,
} from "../models";
import { ensureDefaultChartOfAccounts, recordFinancialTransaction } from "../lib/accounting/ledger";
import { calculateEMI, calculateFDMaturity, calculateRDMaturity, generateBusinessId, toMinorUnits } from "../lib/utils";

async function seed() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is required");

  await mongoose.connect(uri);
  console.log("Connected to MongoDB for BankingPro demo seed...");

  await ensureDefaultChartOfAccounts();

  // 1. Demo Super Admin (only for demo/dev)
  const saEmail = "superadmin@bankingpro.com";
  let saUser = await User.findOne({ email: saEmail });
  if (!saUser) {
    saUser = await User.create({
      businessId: "SA-0001",
      name: "Super Admin",
      email: saEmail,
      passwordHash: await bcrypt.hash("SuperAdmin@123", 12),
      role: "SUPER_ADMIN",
      status: "ACTIVE",
      emailVerified: true,
    });
  }

  // 2. Branches
  const branchSpecs = [
    {
      businessId: "BRN-0001",
      code: "BR-001",
      name: "Bangalore Main Branch",
      address: "100 MG Road",
      city: "Bangalore",
      state: "Karnataka",
      pincode: "560001",
      phone: "+91 80 4111 0001",
      email: "bangalore@bankingpro.com",
    },
    {
      businessId: "BRN-0002",
      code: "BR-002",
      name: "Jayanagar Branch",
      address: "4th Block Jayanagar",
      city: "Bangalore",
      state: "Karnataka",
      pincode: "560011",
      phone: "+91 80 4111 0002",
      email: "jayanagar@bankingpro.com",
    },
    {
      businessId: "BRN-0003",
      code: "BR-003",
      name: "Wilson Garden Branch",
      address: "12th Cross Wilson Garden",
      city: "Bangalore",
      state: "Karnataka",
      pincode: "560027",
      phone: "+91 80 4111 0003",
      email: "wilson@bankingpro.com",
    },
  ];

  const branches = [];
  for (const spec of branchSpecs) {
    const b = await Branch.findOneAndUpdate(
      { code: spec.code },
      { $setOnInsert: { ...spec, status: "ACTIVE", createdBy: saUser._id } },
      { upsert: true, new: true }
    );
    branches.push(b);
  }

  // 3. Branch Admins
  const adminSpecs = [
    { name: "Arif Ahmed", email: "arif@bankingpro.com", phone: "+91 98765 43210", branch: branches[0] },
    { name: "SK Rahman", email: "sk@bankingpro.com", phone: "+91 91234 56780", branch: branches[1] },
  ];

  for (let i = 0; i < adminSpecs.length; i++) {
    const spec = adminSpecs[i];
    let u = await User.findOne({ email: spec.email });
    if (!u) {
      u = await User.create({
        businessId: `USR-ADM-${i + 1}`,
        name: spec.name,
        email: spec.email,
        passwordHash: await bcrypt.hash("BranchAdmin@123", 12),
        role: "BRANCH_ADMIN",
        branchId: spec.branch._id,
        status: "ACTIVE",
        emailVerified: true,
        createdBy: saUser._id,
      });
    }
    const adm = await Admin.findOneAndUpdate(
      { email: spec.email },
      {
        $setOnInsert: {
          businessId: `ADM-000${i + 1}`,
          userId: u._id,
          branchId: spec.branch._id,
          name: spec.name,
          email: spec.email,
          phone: spec.phone,
          designation: "Branch Admin",
          canManageSubAdmins: true,
          status: "ACTIVE",
          createdBy: saUser._id,
        },
      },
      { upsert: true, new: true }
    );
    await Branch.updateOne({ _id: spec.branch._id }, { $set: { managerAdminId: adm._id } });
    await Wallet.findOneAndUpdate(
      { ownerType: "ADMIN", ownerId: adm._id },
      {
        $setOnInsert: {
          businessId: generateBusinessId("WLT"),
          ownerType: "ADMIN",
          ownerId: adm._id,
          ownerName: adm.name,
          branchId: spec.branch._id,
          balanceMinor: toMinorUnits(250000),
          availableBalanceMinor: toMinorUnits(250000),
          status: "ACTIVE",
        },
      },
      { upsert: true }
    );
  }

  // 4. Agent Levels & Membership Plans & Product Schemes
  const levels = [
    { businessId: "LVL-01", name: "Bronze", minMembers: 20, minCollectionMinor: 5000000, commissionRatePercent: 0.75 },
    { businessId: "LVL-02", name: "Silver", minMembers: 30, minCollectionMinor: 15000000, commissionRatePercent: 1.0 },
    { businessId: "LVL-03", name: "Gold", minMembers: 50, minCollectionMinor: 30000000, commissionRatePercent: 1.25 },
    { businessId: "LVL-04", name: "Platinum", minMembers: 100, minCollectionMinor: 50000000, commissionRatePercent: 1.5 },
  ] as const;

  for (const lvl of levels) {
    await AgentLevel.findOneAndUpdate({ businessId: lvl.businessId }, { $setOnInsert: lvl }, { upsert: true });
  }

  await MembershipPlan.findOneAndUpdate(
    { businessId: "MPL-0001" },
    {
      $setOnInsert: {
        businessId: "MPL-0001",
        name: "Standard Member",
        feeMinor: toMinorUnits(500),
        validityMonths: 12,
        benefits: ["Savings Ledger", "FD & RD Access"],
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  await LoanScheme.findOneAndUpdate(
    { businessId: "LSC-0001" },
    {
      $setOnInsert: {
        businessId: "LSC-0001",
        name: "Personal Flexi Loan",
        loanType: "Personal",
        minAmountMinor: toMinorUnits(10000),
        maxAmountMinor: toMinorUnits(1000000),
        interestRatePercent: 12,
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  await FdScheme.findOneAndUpdate(
    { businessId: "FSC-0001" },
    {
      $setOnInsert: {
        businessId: "FSC-0001",
        name: "Regular FD",
        minDepositMinor: toMinorUnits(5000),
        maxDepositMinor: toMinorUnits(5000000),
        interestRatePercent: 7.5,
        tenureMonths: 12,
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  await RdScheme.findOneAndUpdate(
    { businessId: "RSC-0001" },
    {
      $setOnInsert: {
        businessId: "RSC-0001",
        name: "Standard RD",
        minInstallmentMinor: toMinorUnits(500),
        interestRatePercent: 7.5,
        tenureMonths: 24,
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  // 5. Employees, Agents, Customers
  let empUser = await User.findOne({ email: "rafiq@bankingpro.com" });
  if (!empUser) {
    empUser = await User.create({
      businessId: "EMP-1001",
      name: "Md Rafiq Alam",
      email: "rafiq@bankingpro.com",
      username: "emp-1001",
      passwordHash: await bcrypt.hash("Employee@123", 12),
      role: "EMPLOYEE",
      branchId: branches[0]._id,
      permissions: ["MOD_CUSTOMERS", "MOD_LOANS", "MOD_FD", "MOD_RD", "MOD_TRANSACTIONS", "MOD_KYC"],
      status: "ACTIVE",
      emailVerified: true,
    });
  }

  await Employee.findOneAndUpdate(
    { businessId: "EMP-1001" },
    {
      $set: {
        userId: empUser._id,
        employeeScope: "BRANCH_ADMIN",
        permissions: ["MOD_CUSTOMERS", "MOD_LOANS", "MOD_FD", "MOD_RD", "MOD_TRANSACTIONS", "MOD_KYC"],
      },
      $setOnInsert: {
        businessId: "EMP-1001",
        branchId: branches[0]._id,
        roleName: "Accountant",
        name: "Md Rafiq Alam",
        email: "rafiq@bankingpro.com",
        phone: "+91 98765 11111",
        department: "Accounts",
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  let saEmpUser = await User.findOne({ email: "sa-staff@bankingpro.com" });
  if (!saEmpUser) {
    saEmpUser = await User.create({
      businessId: "EMP-1002",
      name: "Nusrat Tania",
      email: "sa-staff@bankingpro.com",
      username: "emp-1002",
      passwordHash: await bcrypt.hash("Employee@123", 12),
      role: "EMPLOYEE",
      permissions: ["MOD_BRANCHES", "MOD_ADMINS", "MOD_LOANS", "MOD_ACCOUNTING", "MOD_APPROVALS", "MOD_REPORTS"],
      status: "ACTIVE",
      emailVerified: true,
    });
  }

  await Employee.findOneAndUpdate(
    { businessId: "EMP-1002" },
    {
      $setOnInsert: {
        businessId: "EMP-1002",
        userId: saEmpUser._id,
        employeeScope: "SUPER_ADMIN",
        roleName: "Operations Executive",
        name: "Nusrat Tania",
        email: "sa-staff@bankingpro.com",
        phone: "+91 98765 22222",
        department: "Head Office",
        permissions: ["MOD_BRANCHES", "MOD_ADMINS", "MOD_LOANS", "MOD_ACCOUNTING", "MOD_APPROVALS", "MOD_REPORTS"],
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  await Role.findOneAndUpdate(
    { businessId: "ROL-0001" },
    {
      $setOnInsert: {
        businessId: "ROL-0001",
        name: "Branch Loan Officer",
        description: "Reviews member applications and loan requests",
        branchId: branches[0]._id,
        scope: "OWN_BRANCH",
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  let agentUser = await User.findOne({ email: "asif@bankingpro.com" });
  if (!agentUser) {
    agentUser = await User.create({
      businessId: "USR-AGT-1001",
      name: "Asif Khan",
      email: "asif@bankingpro.com",
      passwordHash: await bcrypt.hash("Agent@123", 12),
      role: "AGENT",
      branchId: branches[0]._id,
      status: "ACTIVE",
      emailVerified: true,
    });
  }

  const agent1 = await Agent.findOneAndUpdate(
    { businessId: "AGT-1001" },
    {
      $setOnInsert: {
        businessId: "AGT-1001",
        userId: agentUser._id,
        branchId: branches[0]._id,
        name: "Asif Khan",
        email: "asif@bankingpro.com",
        phone: "+91 98111 22233",
        levelName: "Platinum",
        commissionRatePercent: 1.5,
        monthlyMemberTarget: 100,
        monthlyCollectionTargetMinor: toMinorUnits(500000),
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  await Wallet.findOneAndUpdate(
    { ownerType: "AGENT", ownerId: agent1._id },
    {
      $setOnInsert: {
        businessId: generateBusinessId("WLT"),
        ownerType: "AGENT",
        ownerId: agent1._id,
        ownerName: agent1.name,
        branchId: branches[0]._id,
        balanceMinor: toMinorUnits(125000),
        availableBalanceMinor: toMinorUnits(125000),
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  let custUser = await User.findOne({ email: "karim@example.com" });
  if (!custUser) {
    custUser = await User.create({
      businessId: "USR-MEM-100245",
      name: "Md. Karim Ali",
      email: "karim@example.com",
      passwordHash: await bcrypt.hash("Customer@123", 12),
      role: "CUSTOMER",
      branchId: branches[0]._id,
      status: "ACTIVE",
      emailVerified: true,
    });
  }

  const cust1 = await Customer.findOneAndUpdate(
    { businessId: "MEM-100245" },
    {
      $setOnInsert: {
        businessId: "MEM-100245",
        userId: custUser._id,
        branchId: branches[0]._id,
        agentId: agent1._id,
        name: "Md. Karim Ali",
        email: "karim@example.com",
        phone: "+91 99001 11223",
        address: "14 Residency Road",
        city: "Bangalore",
        state: "Karnataka",
        membershipStatus: "ACTIVE",
        kycStatus: "VERIFIED",
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  await Account.findOneAndUpdate(
    { customerId: cust1._id },
    {
      $setOnInsert: {
        businessId: "ACC-100245",
        customerId: cust1._id,
        branchId: branches[0]._id,
        balanceMinor: toMinorUnits(25000),
        availableBalanceMinor: toMinorUnits(25000),
        status: "ACTIVE",
      },
    },
    { upsert: true }
  );

  // 6. Sample Loan, FD, RD & Ledger Transaction if empty
  const existingLoans = await Loan.countDocuments();
  if (existingLoans === 0) {
    const emi = calculateEMI(100000, 12, 12);
    const loan = await Loan.create({
      businessId: "LN-2026001",
      customerId: cust1._id,
      branchId: branches[0]._id,
      agentId: agent1._id,
      loanType: "Personal",
      principalMinor: toMinorUnits(100000),
      interestRatePercent: 12,
      tenureMonths: 12,
      emiMinor: toMinorUnits(emi),
      outstandingMinor: toMinorUnits(100000),
      status: "ACTIVE",
      disbursedAt: new Date(),
    });

    await recordFinancialTransaction({
      type: "LOAN_DISBURSEMENT",
      senderName: "Bangalore Main Branch",
      receiverName: cust1.name,
      amountRupees: 100000,
      branchId: branches[0]._id,
      customerId: cust1._id,
      description: `Demo disbursement for ${loan.businessId}`,
      debitAccountCode: "1201",
      creditAccountCode: "1001",
    });

    const fdMat = calculateFDMaturity(500000, 7.5, 12);
    const mDate = new Date();
    mDate.setMonth(mDate.getMonth() + 12);
    await FixedDeposit.create({
      businessId: "FD-2026001",
      customerId: cust1._id,
      branchId: branches[0]._id,
      planName: "Regular FD",
      depositAmountMinor: toMinorUnits(500000),
      interestRatePercent: 7.5,
      tenureMonths: 12,
      maturityAmountMinor: toMinorUnits(fdMat),
      maturityDate: mDate,
      status: "ACTIVE",
    });

    const rdMat = calculateRDMaturity(5000, 7.5, 24);
    const nextDue = new Date();
    nextDue.setMonth(nextDue.getMonth() + 1);
    const rdEnd = new Date();
    rdEnd.setMonth(rdEnd.getMonth() + 24);
    await RecurringDeposit.create({
      businessId: "RD-2026001",
      customerId: cust1._id,
      branchId: branches[0]._id,
      planName: "Standard RD",
      monthlyInstallmentMinor: toMinorUnits(5000),
      interestRatePercent: 7.5,
      tenureMonths: 24,
      paidInstallments: 6,
      totalDepositedMinor: toMinorUnits(30000),
      maturityAmountMinor: toMinorUnits(rdMat),
      nextDueDate: nextDue,
      maturityDate: rdEnd,
      status: "ACTIVE",
    });

    await Approval.create({
      businessId: "APR-0001",
      approvalType: "LOAN_APPROVAL",
      entityType: "Loan",
      entityId: loan._id,
      entityLabel: `${cust1.name} - Personal Loan`,
      branchId: branches[0]._id,
      amountMinor: toMinorUnits(50000),
      requestedBy: saUser._id,
      requestedByName: "Arif Ahmed",
      status: "PENDING",
    });

    await KycDocument.create({
      businessId: "KYC-0001",
      customerId: cust1._id,
      branchId: branches[0]._id,
      documentType: "PAN",
      documentNumberMasked: "ABCDE****F",
      s3Key: "bankingpro/global/sample-kyc.pdf",
      mimeType: "application/pdf",
      sizeBytes: 24576,
      status: "APPROVED",
    });

    await Complaint.create({
      businessId: "CMP-0001",
      customerId: cust1._id,
      branchId: branches[0]._id,
      subject: "Passbook statement update request",
      category: "ACCOUNT",
      priority: "LOW",
      description: "Requesting updated passbook print for Q4.",
      status: "OPEN",
    });

    await PinRecord.create({
      businessId: "PIN-0001",
      userId: saUser._id,
      userName: saUser.name,
      userRole: saUser.role,
      branchId: branches[0]._id,
      pinHash: await bcrypt.hash("1234", 10),
      status: "ACTIVE",
    });
  }

  await SystemSetting.findOneAndUpdate(
    { scope: "GLOBAL" },
    {
      $setOnInsert: {
        businessId: "SET-GLOBAL",
        scope: "GLOBAL",
        organizationName: "BankingPro Financial Management",
        currency: "INR",
        timezone: "Asia/Kolkata",
      },
    },
    { upsert: true }
  );

  console.log("✓ BankingPro demo seed completed!");
  console.log("  Super Admin : superadmin@bankingpro.com / SuperAdmin@123");
  console.log("  Branch Admin: arif@bankingpro.com / BranchAdmin@123");
  console.log("  Agent       : asif@bankingpro.com / Agent@123");
  console.log("  Customer    : karim@example.com / Customer@123");
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { Account, Agent, Approval, Customer, DailyDeposit, FdScheme, FixedDeposit, KycDocument, Loan, LoanRepayment, RdScheme, RecurringDeposit, User, Wallet } from "@/models";
import { hashPassword } from "@/lib/auth";
import { requireAuth } from "@/lib/permissions";
import { apiError, apiSuccess, handleApiError } from "@/lib/api-response";
import { calculateEMI, calculateFDMaturity, calculateRDMaturity, generateBusinessId, toMinorUnits } from "@/lib/utils";
import { recordFinancialTransaction } from "@/lib/accounting/ledger";
import { creditAgentCommission } from "@/lib/services/commission";

export async function POST(request: NextRequest) {
  try {
    const session = await requireAuth(["AGENT", "SUPER_ADMIN"]);
    await connectDB();

    const agent = await Agent.findOne({
      $or: [{ userId: session.userId }, { email: session.email }],
    });
    if (!agent) return apiError("Agent profile not found", 404);

    const body = await request.json();
    const action = String(body.action || "");

    if (action === "ADD_CUSTOMER") {
      const email = String(body.email || "").trim().toLowerCase();
      const phone = String(body.phone || "").trim();
      const name = String(body.name || "").trim();
      const password = String(body.password || "");
      const panNumber = String(body.panNumber || "").trim().toUpperCase();
      const aadhaarNumber = String(body.aadhaarNumber || "").replace(/\s+/g, "");
      const panS3Key = String(body.panS3Key || "");
      const aadhaarS3Key = String(body.aadhaarS3Key || "");
      const profilePhotoS3Key = String(body.profilePhotoS3Key || "");

      if (!name || !email || !phone || password.length < 8) {
        return apiError("Name, email, phone and password (min 8 chars) are required", 400);
      }
      if (panNumber.length < 5 || aadhaarNumber.length < 8 || !panS3Key || !aadhaarS3Key) {
        return apiError("PAN & Aadhaar numbers and photos are required", 400);
      }

      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return apiError("A user with this email already exists", 409);
      }

      const count = await Customer.countDocuments();
      const memBusinessId = generateBusinessId("MEM", 100245 + count);

      const user = await User.create({
        businessId: memBusinessId,
        name,
        email,
        phone,
        passwordHash: await hashPassword(password),
        role: "CUSTOMER",
        branchId: agent.branchId,
        avatarKey: profilePhotoS3Key || undefined,
        status: "PENDING",
        emailVerified: false,
        createdBy: session.userId,
      });

      const customer = await Customer.create({
        businessId: memBusinessId,
        userId: user._id,
        branchId: agent.branchId,
        agentId: agent._id,
        name,
        email,
        phone,
        avatarS3Key: profilePhotoS3Key || undefined,
        address: String(body.address || "Address"),
        city: String(body.city || "City"),
        state: String(body.state || "State"),
        nomineeName: String(body.nomineeName || ""),
        nomineeRelation: String(body.nomineeRelation || ""),
        panNumber,
        aadhaarLast4: aadhaarNumber.slice(-4),
        membershipStatus: "PENDING",
        kycStatus: "PENDING",
        status: "PENDING",
        createdBy: session.userId,
      });

      await Promise.all([
        Account.create({
          businessId: generateBusinessId("ACC"),
          customerId: customer._id,
          branchId: agent.branchId,
          balanceMinor: 0,
          availableBalanceMinor: 0,
          status: "ACTIVE",
        }),
        Wallet.create({
          businessId: generateBusinessId("WLT"),
          ownerType: "CUSTOMER",
          ownerId: customer._id,
          ownerName: customer.name,
          branchId: agent.branchId,
          balanceMinor: 0,
          availableBalanceMinor: 0,
          status: "ACTIVE",
        }),
        KycDocument.create({
          businessId: generateBusinessId("KYC"),
          customerId: customer._id,
          branchId: agent.branchId,
          documentType: "PAN",
          documentNumberMasked: `${panNumber.slice(0, 4)}****${panNumber.slice(-1)}`,
          s3Key: panS3Key,
          mimeType: String(body.panMimeType || "image/jpeg"),
          sizeBytes: Number(body.panSizeBytes || 1024),
          status: "PENDING",
          createdBy: session.userId,
        }),
        KycDocument.create({
          businessId: generateBusinessId("KYC"),
          customerId: customer._id,
          branchId: agent.branchId,
          documentType: "AADHAAR",
          documentNumberMasked: `XXXX-XXXX-${aadhaarNumber.slice(-4)}`,
          s3Key: aadhaarS3Key,
          mimeType: String(body.aadhaarMimeType || "image/jpeg"),
          sizeBytes: Number(body.aadhaarSizeBytes || 1024),
          status: "PENDING",
          createdBy: session.userId,
        }),
        Approval.create({
          businessId: generateBusinessId("APR"),
          approvalType: "KYC_APPROVAL",
          entityType: "Customer",
          entityId: customer._id,
          entityLabel: `${customer.name} (${customer.businessId}) • Agent: ${agent.businessId}`,
          branchId: agent.branchId,
          requestedBy: session.userId,
          requestedByName: agent.name,
          remarks: "Agent registered customer with PAN & Aadhaar KYC",
          history: [
            {
              action: "SUBMITTED_BY_AGENT",
              actorId: session.userId,
              actorName: agent.name,
              timestamp: new Date(),
            },
          ],
        }),
      ]);

      return apiSuccess(
        customer,
        "Customer registered & sent to your Branch Admin for approval",
        201
      );
    }

    if (action === "CREATE_FD") {
      const customer = await Customer.findById(body.customerId);
      if (!customer) return apiError("Customer not found", 404);

      const scheme = body.schemeId ? await FdScheme.findById(body.schemeId) : null;
      const depositAmount = Number(body.depositAmount || 10000);
      if (scheme) {
        const minAmt = scheme.minDepositMinor / 100;
        const maxAmt = scheme.maxDepositMinor / 100;
        if (depositAmount < minAmt || depositAmount > maxAmt) {
          return apiError(`Deposit amount for ${scheme.name} must be between ₹${minAmt} and ₹${maxAmt}`, 400);
        }
      }
      const rate = scheme ? scheme.interestRatePercent : Number(body.interestRatePercent || 7.5);
      const tenure = scheme ? scheme.tenureMonths : Number(body.tenureMonths || 12);
      const planName = scheme ? scheme.name : String(body.planName || "Regular FD");
      const maturity = calculateFDMaturity(depositAmount, rate, tenure);
      const mDate = new Date();
      mDate.setMonth(mDate.getMonth() + tenure);
      const count = await FixedDeposit.countDocuments();

      const fd = await FixedDeposit.create({
        businessId: generateBusinessId("FD", 2026001 + count),
        customerId: customer._id,
        branchId: agent.branchId,
        agentId: agent._id,
        schemeId: scheme?._id,
        planName,
        depositAmountMinor: toMinorUnits(depositAmount),
        interestRatePercent: rate,
        tenureMonths: tenure,
        maturityAmountMinor: toMinorUnits(maturity),
        maturityDate: mDate,
        status: "PENDING",
        createdBy: session.userId,
      });

      await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "FD_APPROVAL",
        entityType: "FixedDeposit",
        entityId: fd._id,
        entityLabel: `${fd.businessId} - ${customer.name} (${planName})`,
        branchId: agent.branchId,
        amountMinor: fd.depositAmountMinor,
        requestedBy: session.userId,
        requestedByName: agent.name,
        history: [{ action: "SUBMITTED", actorId: session.userId, actorName: agent.name, timestamp: new Date() }],
      });

      return apiSuccess(fd, "FD application submitted for Admin approval", 201);
    }

    if (action === "CREATE_RD") {
      const customer = await Customer.findById(body.customerId);
      if (!customer) return apiError("Customer not found", 404);

      const scheme = body.schemeId ? await RdScheme.findById(body.schemeId) : null;
      const monthly = Number(body.monthlyInstallment || 5000);
      if (scheme) {
        const minAmt = scheme.minInstallmentMinor / 100;
        const maxAmt = (scheme.maxInstallmentMinor || 10000000) / 100;
        if (monthly < minAmt || monthly > maxAmt) {
          return apiError(`Installment for ${scheme.name} must be between ₹${minAmt} and ₹${maxAmt}`, 400);
        }
      }
      const rate = scheme ? scheme.interestRatePercent : Number(body.interestRatePercent || 7.5);
      const tenure = scheme ? scheme.tenureMonths : Number(body.tenureMonths || 24);
      const frequency = scheme ? scheme.frequency : (body.frequency || "MONTHLY");
      const planName = scheme ? scheme.name : String(body.planName || "Standard RD");
      const maturity = calculateRDMaturity(monthly, rate, tenure);
      const nextDue = new Date();
      if (frequency === "DAILY") nextDue.setDate(nextDue.getDate() + 1);
      else if (frequency === "WEEKLY") nextDue.setDate(nextDue.getDate() + 7);
      else nextDue.setMonth(nextDue.getMonth() + 1);

      const mDate = new Date();
      if (frequency === "DAILY") mDate.setDate(mDate.getDate() + tenure);
      else if (frequency === "WEEKLY") mDate.setDate(mDate.getDate() + tenure * 7);
      else mDate.setMonth(mDate.getMonth() + tenure);
      const count = await RecurringDeposit.countDocuments();

      const rd = await RecurringDeposit.create({
        businessId: generateBusinessId("RD", 2026001 + count),
        customerId: customer._id,
        branchId: agent.branchId,
        agentId: agent._id,
        schemeId: scheme?._id,
        planName,
        frequency,
        monthlyInstallmentMinor: toMinorUnits(monthly),
        interestRatePercent: rate,
        tenureMonths: tenure,
        paidInstallments: 1,
        totalDepositedMinor: toMinorUnits(monthly),
        maturityAmountMinor: toMinorUnits(maturity),
        nextDueDate: nextDue,
        maturityDate: mDate,
        status: "PENDING",
        createdBy: session.userId,
      });

      await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "RD_APPROVAL",
        entityType: "RecurringDeposit",
        entityId: rd._id,
        entityLabel: `${rd.businessId} - ${customer.name} (${planName})`,
        branchId: agent.branchId,
        amountMinor: rd.monthlyInstallmentMinor,
        requestedBy: session.userId,
        requestedByName: agent.name,
        history: [{ action: "SUBMITTED", actorId: session.userId, actorName: agent.name, timestamp: new Date() }],
      });

      return apiSuccess(rd, "RD application submitted for Admin approval", 201);
    }

    if (action === "COLLECT_RD_INSTALLMENT") {
      const rd = await RecurringDeposit.findById(body.rdId);
      if (!rd) return apiError("RD account not found", 404);
      if (rd.status !== "ACTIVE") return apiError("RD must be APPROVED/ACTIVE before collecting installment", 400);

      const paymentMode = body.paymentMode === "UPI" ? "UPI" : "CASH";
      const customer = await Customer.findById(rd.customerId);
      const collectMinor = rd.monthlyInstallmentMinor;
      const amountRupees = collectMinor / 100;

      const agentWallet = await Wallet.findOne({ ownerType: "AGENT", ownerId: agent._id });
      if (!agentWallet || agentWallet.availableBalanceMinor < collectMinor) {
        return apiError(
          `Insufficient Agent Wallet balance to settle ₹${amountRupees}. Please add funds to your wallet first.`,
          400
        );
      }

      await Wallet.updateOne(
        { _id: agentWallet._id },
        { $inc: { balanceMinor: -collectMinor, availableBalanceMinor: -collectMinor } }
      );

      await recordFinancialTransaction({
        type: "RD_INSTALLMENT",
        senderName: customer?.name || "Member",
        receiverName: `${agent.name} (${paymentMode} Collection)`,
        amountRupees,
        branchId: rd.branchId,
        customerId: rd.customerId,
        agentId: agent._id,
        walletId: agentWallet._id,
        description: `Agent ${paymentMode} RD installment #${rd.paidInstallments + 1} for ${rd.businessId}`,
        createdBy: session.userId,
        debitAccountCode: "2301",
        creditAccountCode: "2201",
      });

      rd.paidInstallments += 1;
      rd.totalDepositedMinor += collectMinor;
      const nextDue = new Date(rd.nextDueDate || Date.now());
      if (rd.frequency === "DAILY") nextDue.setDate(nextDue.getDate() + 1);
      else if (rd.frequency === "WEEKLY") nextDue.setDate(nextDue.getDate() + 7);
      else nextDue.setMonth(nextDue.getMonth() + 1);
      rd.nextDueDate = nextDue;
      if (rd.paidInstallments >= rd.tenureMonths) rd.status = "MATURING";
      await rd.save();

      await creditAgentCommission({
        agentId: agent._id,
        branchId: rd.branchId,
        module: "RD",
        baseAmountMinor: collectMinor,
        referenceLabel: `${rd.businessId} (${paymentMode})`,
        actorId: session.userId,
      });

      return apiSuccess(
        rd,
        `Collected ₹${amountRupees} (${paymentMode}) for ${rd.businessId}. Wallet reduced by ₹${amountRupees}.`
      );
    }

    if (action === "APPLY_LOAN") {
      const customer = await Customer.findById(body.customerId);
      if (!customer) return apiError("Customer not found", 404);
      const principal = Number(body.principalAmount || 50000);
      const rate = Number(body.interestRatePercent || 12);
      const tenure = Number(body.tenureMonths || 12);
      const emi = calculateEMI(principal, rate, tenure);
      const count = await Loan.countDocuments();

      const loan = await Loan.create({
        businessId: generateBusinessId("LN", 2026001 + count),
        customerId: customer._id,
        branchId: agent.branchId,
        agentId: agent._id,
        loanType: String(body.loanType || "Personal"),
        principalMinor: toMinorUnits(principal),
        interestRatePercent: rate,
        tenureMonths: tenure,
        emiMinor: toMinorUnits(emi),
        outstandingMinor: toMinorUnits(principal),
        status: "PENDING",
        createdBy: session.userId,
      });

      await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "LOAN_APPROVAL",
        entityType: "Loan",
        entityId: loan._id,
        entityLabel: `${loan.businessId} - ${customer.name}`,
        branchId: agent.branchId,
        amountMinor: loan.principalMinor,
        requestedBy: session.userId,
        requestedByName: agent.name,
        history: [{ action: "SUBMITTED", actorId: session.userId, actorName: agent.name, timestamp: new Date() }],
      });

      return apiSuccess(loan, "Loan application submitted for approval", 201);
    }

    if (action === "APPLY_DAILY_LOAN") {
      const customer = await Customer.findById(body.customerId);
      if (!customer) return apiError("Customer not found", 404);

      const principal = Number(body.principalAmount || 10000);
      const tenureDays = Math.max(1, Math.floor(Number(body.tenureDays || 100)));
      const dailyEmiRupees = Number(body.dailyEmiAmount || Math.ceil(principal / tenureDays));
      const interestRate = Number(body.interestRatePercent || 12);
      const count = await Loan.countDocuments();

      const loan = await Loan.create({
        businessId: generateBusinessId("DLN", 2026001 + count),
        customerId: customer._id,
        branchId: agent.branchId,
        agentId: agent._id,
        loanType: "Daily Loan",
        repaymentFrequency: "DAILY",
        principalMinor: toMinorUnits(principal),
        interestRatePercent: interestRate,
        tenureMonths: Math.max(1, Math.ceil(tenureDays / 30)),
        tenureDays,
        emiMinor: toMinorUnits(dailyEmiRupees),
        dailyEmiMinor: toMinorUnits(dailyEmiRupees),
        paidInstallments: 0,
        outstandingMinor: toMinorUnits(dailyEmiRupees * tenureDays),
        status: "PENDING",
        createdBy: session.userId,
      });

      await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "LOAN_APPROVAL",
        entityType: "Loan",
        entityId: loan._id,
        entityLabel: `Daily Loan ${loan.businessId} - ${customer.name} (₹${dailyEmiRupees}/day × ${tenureDays}d)`,
        branchId: agent.branchId,
        amountMinor: loan.principalMinor,
        requestedBy: session.userId,
        requestedByName: agent.name,
        remarks: `Daily Loan ₹${principal} • ₹${dailyEmiRupees}/day for ${tenureDays} days`,
        history: [{ action: "SUBMITTED", actorId: session.userId, actorName: agent.name, timestamp: new Date() }],
      });

      return apiSuccess(loan, "Daily Loan submitted to Branch Admin for approval", 201);
    }

    if (action === "COLLECT_DAILY_EMI") {
      const loan = await Loan.findById(body.loanId);
      if (!loan) return apiError("Loan not found", 404);
      if (loan.status !== "ACTIVE") return apiError("Loan must be APPROVED/ACTIVE before collecting EMI", 400);

      const paymentMode = body.paymentMode === "UPI" ? "UPI" : "CASH";
      const customer = await Customer.findById(loan.customerId);
      const emiMinor = loan.dailyEmiMinor || loan.emiMinor;
      const collectMinor = Math.min(emiMinor, loan.outstandingMinor);
      const amountRupees = collectMinor / 100;

      // Agent collection deducts the collected amount from Agent's wallet balance
      const agentWallet = await Wallet.findOne({ ownerType: "AGENT", ownerId: agent._id });
      if (!agentWallet || agentWallet.availableBalanceMinor < collectMinor) {
        return apiError(
          `Insufficient Agent Wallet balance to settle ₹${amountRupees}. Please add funds to your wallet first.`,
          400
        );
      }

      await Wallet.updateOne(
        { _id: agentWallet._id },
        { $inc: { balanceMinor: -collectMinor, availableBalanceMinor: -collectMinor } }
      );

      const txn = await recordFinancialTransaction({
        type: "LOAN_REPAYMENT",
        senderName: customer?.name || "Member",
        receiverName: `${agent.name} (${paymentMode} Collection)`,
        amountRupees,
        branchId: loan.branchId,
        customerId: loan.customerId,
        agentId: agent._id,
        walletId: agentWallet._id,
        description: `Agent ${paymentMode} EMI #${(loan.paidInstallments || 0) + 1} for ${loan.businessId}`,
        createdBy: session.userId,
        debitAccountCode: "2301",
        creditAccountCode: "1201",
      });

      await LoanRepayment.create({
        businessId: generateBusinessId("EMI"),
        loanId: loan._id,
        customerId: loan.customerId,
        branchId: loan.branchId,
        installmentNumber: (loan.paidInstallments || 0) + 1,
        amountMinor: collectMinor,
        principalComponentMinor: collectMinor,
        interestComponentMinor: 0,
        transactionId: txn._id,
        status: "PAID",
        createdBy: session.userId,
      });

      loan.paidInstallments = (loan.paidInstallments || 0) + 1;
      loan.totalRepaidMinor = (loan.totalRepaidMinor || 0) + collectMinor;
      loan.outstandingMinor = Math.max(0, loan.outstandingMinor - collectMinor);
      if (loan.outstandingMinor === 0) {
        loan.status = "CLOSED";
      } else {
        const nextDue = new Date();
        nextDue.setDate(nextDue.getDate() + 1);
        loan.nextDueDate = nextDue;
      }
      await loan.save();

      await creditAgentCommission({
        agentId: agent._id,
        branchId: loan.branchId,
        module: "DAILY_LOAN",
        baseAmountMinor: collectMinor,
        referenceLabel: `${loan.businessId} (${paymentMode})`,
        actorId: session.userId,
      });

      return apiSuccess(
        loan,
        `Collected ₹${amountRupees} (${paymentMode}) for ${loan.businessId}. Wallet reduced by ₹${amountRupees}.`
      );
    }

    if (action === "CREATE_DAILY_DEPOSIT") {
      const customer = await Customer.findById(body.customerId);
      if (!customer) return apiError("Customer not found", 404);

      const dailyAmount = Math.max(10, Number(body.dailyAmount || 100));
      const tenureDays = Math.max(7, Math.floor(Number(body.tenureDays || 180)));
      const interestRatePercent = Math.max(0, Number(body.interestRatePercent ?? 6.5));
      const planName = String(body.planName || "Daily Savings Deposit").trim();

      const totalPrincipal = dailyAmount * tenureDays;
      const estInterest = totalPrincipal * (interestRatePercent / 100) * (tenureDays / 365) * 0.5;
      const maturityRupees = Math.round(totalPrincipal + estInterest);
      const maturityDate = new Date();
      maturityDate.setDate(maturityDate.getDate() + tenureDays);

      const count = await DailyDeposit.countDocuments();
      const dd = await DailyDeposit.create({
        businessId: generateBusinessId("DDP", 2026001 + count),
        customerId: customer._id,
        branchId: agent.branchId,
        agentId: agent._id,
        planName,
        dailyAmountMinor: toMinorUnits(dailyAmount),
        interestRatePercent,
        tenureDays,
        collectedDays: 0,
        totalDepositedMinor: 0,
        maturityAmountMinor: toMinorUnits(maturityRupees),
        nextDueDate: new Date(),
        maturityDate,
        status: "PENDING",
        createdBy: session.userId,
      });

      await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "DAILY_DEPOSIT_APPROVAL",
        entityType: "DailyDeposit",
        entityId: dd._id,
        entityLabel: `Daily Deposit ${dd.businessId} - ${customer.name} (₹${dailyAmount}/day × ${tenureDays}d)`,
        branchId: agent.branchId,
        amountMinor: dd.dailyAmountMinor,
        requestedBy: session.userId,
        requestedByName: agent.name,
        remarks: `Daily Deposit ₹${dailyAmount}/day for ${tenureDays} days`,
        history: [{ action: "SUBMITTED", actorId: session.userId, actorName: agent.name, timestamp: new Date() }],
      });

      return apiSuccess(dd, "Daily Deposit submitted to Branch Admin for approval", 201);
    }

    if (action === "COLLECT_DAILY_DEPOSIT") {
      const dd = await DailyDeposit.findById(body.dailyDepositId);
      if (!dd) return apiError("Daily Deposit account not found", 404);
      if (dd.status !== "ACTIVE") {
        return apiError("Daily Deposit must be APPROVED/ACTIVE by Branch Admin before collecting", 400);
      }

      const paymentMode = body.paymentMode === "UPI" ? "UPI" : "CASH";
      const customer = await Customer.findById(dd.customerId);
      const collectMinor = dd.dailyAmountMinor;
      const amountRupees = collectMinor / 100;

      const agentWallet = await Wallet.findOne({ ownerType: "AGENT", ownerId: agent._id });
      if (!agentWallet || agentWallet.availableBalanceMinor < collectMinor) {
        return apiError(
          `Insufficient Agent Wallet balance to settle ₹${amountRupees}. Please add funds to your wallet first.`,
          400
        );
      }

      await Promise.all([
        Wallet.updateOne(
          { _id: agentWallet._id },
          { $inc: { balanceMinor: -collectMinor, availableBalanceMinor: -collectMinor } }
        ),
        Account.updateOne(
          { customerId: dd.customerId },
          { $inc: { balanceMinor: collectMinor, availableBalanceMinor: collectMinor } }
        ),
        Wallet.updateOne(
          { ownerType: "CUSTOMER", ownerId: dd.customerId },
          { $inc: { balanceMinor: collectMinor, availableBalanceMinor: collectMinor } }
        ),
      ]);

      await recordFinancialTransaction({
        type: "DEPOSIT",
        senderName: customer?.name || "Member",
        receiverName: `Daily Collection Fund (${agent.name} • ${paymentMode})`,
        amountRupees,
        branchId: dd.branchId,
        customerId: dd.customerId,
        agentId: agent._id,
        walletId: agentWallet._id,
        description: `Daily Deposit #${dd.collectedDays + 1} (${paymentMode}) for ${dd.businessId}`,
        createdBy: session.userId,
        debitAccountCode: "2301",
        creditAccountCode: "2201",
      });

      dd.collectedDays += 1;
      dd.totalDepositedMinor += collectMinor;
      const nextDue = new Date();
      nextDue.setDate(nextDue.getDate() + 1);
      dd.nextDueDate = nextDue;
      if (dd.collectedDays >= dd.tenureDays) dd.status = "MATURING";
      await dd.save();

      await creditAgentCommission({
        agentId: agent._id,
        branchId: dd.branchId,
        module: "DAILY_LOAN",
        baseAmountMinor: collectMinor,
        referenceLabel: `Daily Deposit ${dd.businessId} (${paymentMode})`,
        actorId: session.userId,
      });

      return apiSuccess(
        dd,
        `Collected ₹${amountRupees} (${paymentMode}) into Daily Collection Fund for ${dd.businessId}.`
      );
    }

    if (action === "WALLET_ADD_FUND" || action === "WALLET_TOPUP") {
      const amountRupees = Number(body.amount || 0);
      if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
        return apiError("Amount must be greater than 0", 400);
      }
      const amountMinor = toMinorUnits(amountRupees);
      const wallet = await Wallet.findOneAndUpdate(
        { ownerType: "AGENT", ownerId: agent._id },
        {
          $inc: { balanceMinor: amountMinor, availableBalanceMinor: amountMinor },
          $setOnInsert: {
            businessId: generateBusinessId("WLT"),
            ownerType: "AGENT",
            ownerId: agent._id,
            ownerName: agent.name,
            branchId: agent.branchId,
            pendingBalanceMinor: 0,
            status: "ACTIVE",
          },
        },
        { upsert: true, new: true }
      );

      await recordFinancialTransaction({
        type: "WALLET_RECHARGE",
        senderName: agent.name,
        receiverName: `${agent.name} Wallet`,
        amountRupees,
        branchId: agent.branchId,
        agentId: agent._id,
        walletId: wallet._id,
        description: String(body.description || "Agent wallet fund deposit"),
        createdBy: session.userId,
        debitAccountCode: "1001",
        creditAccountCode: "2301",
      });

      return apiSuccess(wallet, `₹${amountRupees} added to your agent wallet`, 201);
    }

    if (action === "WALLET_WITHDRAW") {
      const wallet = await Wallet.findOne({ ownerType: "AGENT", ownerId: agent._id });
      if (!wallet) return apiError("Agent wallet not found", 404);
      const amountMinor = toMinorUnits(Number(body.amount || 1000));
      const approval = await Approval.create({
        businessId: generateBusinessId("APR"),
        approvalType: "WITHDRAWAL_APPROVAL",
        entityType: "Wallet",
        entityId: wallet._id,
        entityLabel: `${agent.name} (${agent.businessId})`,
        branchId: agent.branchId,
        amountMinor,
        requestedBy: session.userId,
        requestedByName: agent.name,
        remarks: String(body.description || action),
        history: [{ action: "SUBMITTED", actorId: session.userId, actorName: agent.name, timestamp: new Date() }],
      });
      return apiSuccess(approval, "Withdrawal request submitted for branch approval", 201);
    }

    return apiError("Unsupported agent action", 400);
  } catch (error) {
    return handleApiError(error);
  }
}

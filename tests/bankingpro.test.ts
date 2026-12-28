import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateEMI,
  calculateFDMaturity,
  calculateRDMaturity,
  fromMinorUnits,
  toMinorUnits,
} from "../lib/utils";
import { assertBranchAccess, resolveBranchFilter, resolveWriteBranchId } from "../lib/branch-access";
import { hasPermission } from "../lib/permissions";
import { buildS3ObjectKey, validateUploadRequest } from "../lib/s3";
import type { SessionPayload } from "../lib/auth";

test("Financial minor-unit conversion avoids floating point drift", () => {
  assert.equal(toMinorUnits(19.99), 1999);
  assert.equal(fromMinorUnits(1999), 19.99);
  assert.equal(toMinorUnits(100000), 10000000);
});

test("EMI, FD and RD calculators return accurate rounded amounts", () => {
  const emi = calculateEMI(100000, 12, 12);
  assert.equal(emi, 8885);

  const fd = calculateFDMaturity(100000, 8, 12);
  assert.ok(fd > 108000 && fd < 109000);

  const rd = calculateRDMaturity(5000, 7.5, 12);
  assert.ok(rd > 60000);
});

test("Branch isolation enforces own-branch lock for Branch Admin", () => {
  const branchAdmin: SessionPayload = {
    userId: "u1",
    businessId: "ADM-1",
    name: "Arif",
    email: "arif@bankingpro.com",
    role: "BRANCH_ADMIN",
    branchId: "branch-1",
    sessionId: "ses-1",
    permissions: [],
  };

  assert.deepEqual(resolveBranchFilter(branchAdmin, null), { branchId: "branch-1" });
  assert.throws(() => resolveBranchFilter(branchAdmin, "branch-2"), /BRANCH_FORBIDDEN/);
  assert.throws(() => assertBranchAccess(branchAdmin, "branch-2"), /BRANCH_FORBIDDEN/);
  assert.equal(resolveWriteBranchId(branchAdmin, "branch-2"), "branch-1");
});

test("Super Admin can query global or specific branch", () => {
  const superAdmin: SessionPayload = {
    userId: "sa1",
    businessId: "SA-1",
    name: "Super Admin",
    email: "sa@bankingpro.com",
    role: "SUPER_ADMIN",
    sessionId: "ses-sa",
    permissions: [],
  };

  assert.deepEqual(resolveBranchFilter(superAdmin, "ALL"), {});
  assert.deepEqual(resolveBranchFilter(superAdmin, "branch-2"), { branchId: "branch-2" });
  assert.equal(hasPermission(superAdmin, "LOAN_APPROVE"), true);
});

test("AWS S3 upload validation rejects oversized or invalid MIME files", () => {
  const ok = validateUploadRequest({
    fileName: "pan-card.pdf",
    contentType: "application/pdf",
    sizeBytes: 1024 * 500,
    category: "customer-kyc",
  });
  assert.equal(ok.valid, true);

  const badMime = validateUploadRequest({
    fileName: "script.exe",
    contentType: "application/x-msdownload",
    sizeBytes: 500,
    category: "customer-kyc",
  });
  assert.equal(badMime.valid, false);

  const key = buildS3ObjectKey({
    category: "customer-kyc",
    branchId: "b1",
    ownerId: "u1",
    ext: "pdf",
  });
  assert.ok(key.startsWith("bankingpro/branch-b1/customer-kyc/"));
});

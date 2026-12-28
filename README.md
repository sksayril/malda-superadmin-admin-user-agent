# BankingPro – Complete Financial Management System

**BankingPro** is a full-stack, multi-branch financial management platform built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, **MongoDB (Mongoose)**, and **AWS S3**.

It provides two role-isolated web panels sharing a unified backend, double-entry ledger, and RBAC permission engine:

1. **Super Admin Panel** (`/super-admin/*`) — Global multi-branch oversight, branch management, admin management, double-entry accounting, centralized approvals, compliance/KYC, and global audit logs.
2. **Branch Admin Panel** (`/admin/*`) — Branch-scoped operations (strictly locked to the authenticated admin's assigned branch, with no Branch Management module).

> **Compliance Notice**: BankingPro is a financial management software platform. Actual deposit-taking, lending, payment processing, and stored-value operations must only be activated through appropriately authorized financial institutions and regulated payment partners.

---

## Tech Stack

- **Frontend**: Next.js 16 App Router, React 19, TypeScript, Tailwind CSS v4, Lucide Icons, TanStack Table, Recharts
- **Backend**: Next.js Route Handlers (`app/api/*`), Mongoose ODM, Zod validation
- **Database**: MongoDB (Atlas compatible, 36 collections, indexed business IDs & branch-scoped queries)
- **Storage**: AWS SDK v3 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) with private S3 bucket presigned upload/download URLs
- **Auth & Security**: `jose` JWT in HTTP-only cookies, `bcryptjs` password & PIN hashing, MongoDB-backed session rotation/revocation, login lockout, Maker-Checker separation of duties, immutable transactions with reversal entries

---

## Environment Variables

Copy `.env.example` to `.env` and configure:

```env
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/<db>
JWT_SECRET=your-secret
JWT_REFRESH_SECRET=your-refresh-secret
AWS_ACCESS_KEY_ID=your-key
AWS_SECRET_ACCESS_KEY=your-secret
AWS_REGION=us-east-1
AWS_S3_BUCKET=your-private-bucket
```

---

## Setup & Commands

```bash
# 1. Install dependencies
npm install

# 2. Bootstrap an initial Super Admin (interactive CLI)
npm run create-super-admin

# 3. Seed clearly marked demo data (branches, admins, agents, members, loans, FD, RD, ledger)
npm run seed

# 4. Run unit & security tests
npm test

# 5. Start development server
npm run dev

# 6. Production build & lint
npm run lint
npm run build
npm start
```

---

## Key Architecture Highlights

- **Double-Entry Ledger (`lib/accounting/ledger.ts`)**: Every posted transaction and journal entry enforces `Total Debit === Total Credit` using integer minor units (paise). Posted transactions are immutable; corrections use compensating reversal entries.
- **Server-Side Branch Isolation (`lib/branch-access.ts`)**: Non-Super-Admin requests resolve `branchId` exclusively from the authenticated session, preventing cross-branch tampering.
- **Next.js 16 Edge Proxy (`proxy.ts`)**: Protects `/super-admin/*` and `/admin/*` routes at the edge.

import bcrypt from "bcryptjs";
import crypto from "crypto";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { connectDB } from "@/lib/mongodb";
import { Session, User, type UserRole } from "@/models";
import { generateBusinessId } from "@/lib/utils";

export const ACCESS_COOKIE = "bp_access_token";
export const REFRESH_COOKIE = "bp_refresh_token";

export interface SessionPayload {
  userId: string;
  businessId: string;
  name: string;
  email: string;
  role: UserRole;
  branchId?: string;
  sessionId: string;
  permissions: string[];
}

function getAccessSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "bankingpro-dev-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

function getRefreshSecret(): Uint8Array {
  const secret = process.env.JWT_REFRESH_SECRET || "bankingpro-dev-refresh-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateNumericOtp(): string {
  return String(crypto.randomInt(100000, 999999));
}

export async function signAccessToken(payload: SessionPayload, rememberMe = false): Promise<string> {
  const plainPayload = {
    userId: String(payload.userId),
    businessId: String(payload.businessId),
    name: String(payload.name),
    email: String(payload.email),
    role: String(payload.role),
    ...(payload.branchId ? { branchId: String(payload.branchId) } : {}),
    sessionId: String(payload.sessionId),
    permissions: Array.isArray(payload.permissions) ? payload.permissions.map(String) : [],
  };
  return new SignJWT(plainPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(rememberMe ? "7d" : "2h")
    .sign(getAccessSecret());
}

export async function signRefreshToken(payload: { userId: string; sessionId: string }): Promise<string> {
  return new SignJWT({
    userId: String(payload.userId),
    sessionId: String(payload.sessionId),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getRefreshSecret());
}

export async function verifyAccessToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAccessSecret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function verifyRefreshToken(token: string): Promise<{ userId: string; sessionId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getRefreshSecret());
    return payload as unknown as { userId: string; sessionId: string };
  } catch {
    return null;
  }
}

export async function setAuthCookies(accessToken: string, refreshToken: string, rememberMe = false) {
  const cookieStore = await cookies();
  const isProd = process.env.NODE_ENV === "production";

  cookieStore.set(ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: rememberMe ? 60 * 60 * 24 * 7 : 60 * 60 * 2,
  });

  cookieStore.set(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearAuthCookies() {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_COOKIE);
  cookieStore.delete(REFRESH_COOKIE);
}

/**
 * Create a DB-backed session and return signed tokens.
 */
export async function createUserSession(params: {
  userId: string;
  businessId: string;
  name: string;
  email: string;
  role: UserRole;
  branchId?: string;
  permissions: string[];
  rememberMe?: boolean;
  userAgent?: string;
  ipAddress?: string;
}) {
  await connectDB();
  const sessionId = generateBusinessId("SES");
  const refreshToken = await signRefreshToken({ userId: params.userId, sessionId });

  await Session.create({
    businessId: sessionId,
    userId: params.userId,
    branchId: params.branchId || undefined,
    refreshTokenHash: hashToken(refreshToken),
    userAgent: params.userAgent,
    ipAddress: params.ipAddress,
    expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
    status: "ACTIVE",
  });

  const accessToken = await signAccessToken(
    {
      userId: params.userId,
      businessId: params.businessId,
      name: params.name,
      email: params.email,
      role: params.role,
      branchId: params.branchId,
      sessionId,
      permissions: params.permissions,
    },
    params.rememberMe
  );

  return { accessToken, refreshToken, sessionId };
}

/**
 * Resolve the current authenticated session from HTTP-only cookie and verify against MongoDB.
 */
export async function getCurrentSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ACCESS_COOKIE)?.value;
  if (!token) return null;

  const payload = await verifyAccessToken(token);
  if (!payload) return null;

  await connectDB();
  const [user, session] = await Promise.all([
    User.findById(payload.userId).select("status role branchId permissions name email businessId").lean(),
    Session.findOne({ businessId: payload.sessionId, status: "ACTIVE" }).select("expiresAt").lean(),
  ]);

  if (!user || user.status !== "ACTIVE") return null;
  if (!session || new Date(session.expiresAt) < new Date()) return null;

  return {
    userId: String(user._id),
    businessId: user.businessId,
    name: user.name,
    email: user.email,
    role: user.role,
    branchId: user.branchId ? String(user.branchId) : undefined,
    sessionId: payload.sessionId,
    permissions: user.permissions || [],
  };
}

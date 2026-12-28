import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const ACCESS_COOKIE = "bp_access_token";

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "bankingpro-dev-secret-change-in-prod";
  return new TextEncoder().encode(secret);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isSuperAdminRoute = pathname.startsWith("/super-admin");
  const isAdminRoute = pathname.startsWith("/admin");
  const isEmployeeRoute = pathname.startsWith("/employee");
  const isAgentRoute = pathname.startsWith("/agent");
  const isCustomerRoute = pathname.startsWith("/customer");
  const isAuthRoute = pathname.startsWith("/auth/login") || pathname.startsWith("/auth/signup");

  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  let role: string | null = null;

  if (token) {
    try {
      const { payload } = await jwtVerify(token, getSecret());
      role = typeof payload.role === "string" ? payload.role : null;
    } catch {
      role = null;
    }
  }

  if (isSuperAdminRoute) {
    if (!role) return NextResponse.redirect(new URL("/auth/login?role=SUPER_ADMIN", request.url));
    if (role !== "SUPER_ADMIN") return NextResponse.redirect(new URL("/auth/unauthorized", request.url));
  }

  if (isAdminRoute) {
    if (!role) return NextResponse.redirect(new URL("/auth/login?role=BRANCH_ADMIN", request.url));
    if (role !== "BRANCH_ADMIN" && role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/auth/unauthorized", request.url));
    }
  }

  if (isAgentRoute) {
    if (!role) return NextResponse.redirect(new URL("/auth/login?role=AGENT", request.url));
    if (role !== "AGENT" && role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/auth/unauthorized", request.url));
    }
  }

  if (isEmployeeRoute) {
    if (!role) return NextResponse.redirect(new URL("/auth/login?role=EMPLOYEE", request.url));
    if (role !== "EMPLOYEE" && role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/auth/unauthorized", request.url));
    }
  }

  if (isCustomerRoute) {
    if (!role) return NextResponse.redirect(new URL("/auth/login?role=CUSTOMER", request.url));
    if (role !== "CUSTOMER" && role !== "SUPER_ADMIN") {
      return NextResponse.redirect(new URL("/auth/unauthorized", request.url));
    }
  }

  if (isAuthRoute && role) {
    if (role === "SUPER_ADMIN") return NextResponse.redirect(new URL("/super-admin/dashboard", request.url));
    if (role === "BRANCH_ADMIN") return NextResponse.redirect(new URL("/admin/dashboard", request.url));
    if (role === "EMPLOYEE") return NextResponse.redirect(new URL("/employee/dashboard", request.url));
    if (role === "AGENT") return NextResponse.redirect(new URL("/agent/dashboard", request.url));
    if (role === "CUSTOMER") return NextResponse.redirect(new URL("/customer/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/super-admin/:path*",
    "/admin/:path*",
    "/employee/:path*",
    "/agent/:path*",
    "/customer/:path*",
    "/auth/login",
    "/auth/signup",
  ],
};

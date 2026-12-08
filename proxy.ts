import { NextResponse } from "next/server";

import { auth } from "@/auth";
import { sanitizeCallbackUrl } from "@/lib/auth/callback-url";

const publicPaths = new Set([
  "/sign-in",
  "/sign-up",
  "/api/health",
]);

function isPublicPath(pathname: string) {
  if (publicPaths.has(pathname)) {
    return true;
  }
  if (pathname.startsWith("/api/auth")) {
    return true;
  }
  return false;
}

const authEntryPaths = new Set(["/sign-in", "/sign-up"]);

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const isLoggedIn = Boolean(req.auth?.user?.id);

  if (pathname.startsWith("/_next") || pathname.startsWith("/favicon")) {
    return NextResponse.next();
  }

  if (!isLoggedIn && !isPublicPath(pathname) && !pathname.startsWith("/api/")) {
    const signInUrl = new URL("/sign-in", req.nextUrl.origin);
    const returnPath = `${pathname}${search}`;
    signInUrl.searchParams.set("callbackUrl", returnPath);
    return NextResponse.redirect(signInUrl);
  }

  if (isLoggedIn && authEntryPaths.has(pathname)) {
    const redirectTo = sanitizeCallbackUrl(
      req.nextUrl.searchParams.get("callbackUrl"),
      req.nextUrl.origin,
    );
    return NextResponse.redirect(new URL(redirectTo, req.nextUrl.origin));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};

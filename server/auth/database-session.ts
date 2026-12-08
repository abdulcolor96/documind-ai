import "server-only";

import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";

import {
  authSessionCookieName,
  shouldUseSecureAuthCookies,
} from "@/lib/auth/session-cookie";
import { assertAuthEnv } from "@/lib/env/server";
import { prisma } from "@/lib/prisma";

export {
  authSessionCookieName,
  shouldUseSecureAuthCookies,
} from "@/lib/auth/session-cookie";

const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

export async function clearAuthSessionCookie() {
  try {
    const cookieStore = await cookies();
    const secure = shouldUseSecureAuthCookies();
    const name = authSessionCookieName(secure);
    cookieStore.set(name, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure,
      expires: new Date(0),
    });
    const alternate = authSessionCookieName(!secure);
    if (alternate !== name) {
      cookieStore.set(alternate, "", {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: !secure,
        expires: new Date(0),
      });
    }
  } catch {
    // Outside an HTTP request (unit tests / scripts): DB sessions are already revoked.
  }
}

export async function readAuthSessionTokenFromCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const secure = shouldUseSecureAuthCookies();
  return (
    cookieStore.get(authSessionCookieName(secure))?.value ||
    cookieStore.get(authSessionCookieName(!secure))?.value ||
    null
  );
}

/**
 * Create an Auth.js-compatible database session and set the session cookie.
 * Used for credentials login and demo workspace entry — preserves the existing
 * Prisma adapter + database session architecture without JWT sessions.
 */
export async function createDatabaseSession(userId: string): Promise<void> {
  assertAuthEnv();

  const sessionToken = randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);

  await prisma.session.create({
    data: {
      sessionToken,
      userId,
      expires,
    },
  });

  try {
    const cookieStore = await cookies();
    const secure = shouldUseSecureAuthCookies();

    cookieStore.set(authSessionCookieName(secure), sessionToken, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure,
      expires,
    });
  } catch {
    // Outside an HTTP request (unit tests / scripts): DB session still created.
  }
}

/**
 * For the shared demo user: reuse a still-valid visitor session cookie when
 * present, otherwise mint a new one. Prevents unbounded Session growth from
 * repeated "Try Demo" clicks by the same browser.
 */
export async function createOrReuseDemoSession(demoUserId: string): Promise<void> {
  assertAuthEnv();

  const existingToken = await readAuthSessionTokenFromCookie();
  if (existingToken) {
    const existing = await prisma.session.findUnique({
      where: { sessionToken: existingToken },
      select: { id: true, userId: true, expires: true },
    });
    if (
      existing &&
      existing.userId === demoUserId &&
      existing.expires.getTime() > Date.now()
    ) {
      const expires = new Date(Date.now() + SESSION_MAX_AGE_SECONDS * 1000);
      await prisma.session.update({
        where: { id: existing.id },
        data: { expires },
      });
      const cookieStore = await cookies();
      const secure = shouldUseSecureAuthCookies();
      cookieStore.set(authSessionCookieName(secure), existingToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure,
        expires,
      });
      return;
    }
  }

  await prisma.session.deleteMany({
    where: {
      userId: demoUserId,
      expires: { lt: new Date() },
    },
  });

  await createDatabaseSession(demoUserId);
}

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { resetServerEnvCacheForTests } from "@/lib/env/server";
import { prisma } from "@/lib/prisma";
import {
  loginWithPassword,
  registerWithPassword,
} from "@/server/auth/credentials";
import { assertUserIdWritable } from "@/server/auth/demo-guard";
import { createCollection } from "@/server/collections/service";
import { ensureDemoWorkspaceSeeded } from "@/server/demo/seed";
import { demoObjectExists } from "@/lib/demo/write-demo-object";
import {
  assertAuthRateLimit,
  resetRateLimitForTests,
} from "@/server/rate-limit";

const suffix = () => `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

describe("auth security hardening", () => {
  const createdUserIds: string[] = [];

  afterEach(async () => {
    resetRateLimitForTests();
    resetServerEnvCacheForTests();
    delete process.env.AUTH_LOGIN_LIMIT_PER_MINUTE;

    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: [...createdUserIds] } },
      });
      createdUserIds.length = 0;
    }
  });

  beforeEach(() => {
    resetRateLimitForTests();
    resetServerEnvCacheForTests();
  });

  it("registers with email/password and creates a session immediately", async () => {
    const email = `reg-${suffix()}@example.com`;
    const result = await registerWithPassword({
      name: "New User",
      email,
      password: "secure-pass-1",
      confirmPassword: "secure-pass-1",
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected ok");
    expect(result.redirectTo).toBe("/dashboard");

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        passwordHash: true,
        emailVerified: true,
        isDemo: true,
      },
    });
    expect(user).not.toBeNull();
    if (!user) throw new Error("expected user");
    createdUserIds.push(user.id);

    expect(user.passwordHash).toBeTruthy();
    expect(user.passwordHash).not.toContain("secure-pass-1");
    expect(user.emailVerified).not.toBeNull();
    expect(user.isDemo).toBe(false);

    const sessions = await prisma.session.count({ where: { userId: user.id } });
    expect(sessions).toBe(1);
  });

  it("rejects incorrect passwords on login", async () => {
    const email = `login-${suffix()}@example.com`;
    const { hashPassword } = await import("@/lib/auth/password");
    const user = await prisma.user.create({
      data: {
        email,
        name: "Login User",
        passwordHash: await hashPassword("correct-password-1"),
        emailVerified: new Date(),
      },
    });
    createdUserIds.push(user.id);

    const bad = await loginWithPassword({
      email,
      password: "wrong-password-1",
    });
    expect(bad.ok).toBe(false);
    expect(bad.message).toMatch(/invalid email or password/i);

    const good = await loginWithPassword({
      email,
      password: "correct-password-1",
    });
    expect(good.ok).toBe(true);
  });

  it("rejects duplicate email registration with a clear error", async () => {
    const email = `dup-${suffix()}@example.com`;
    const { hashPassword } = await import("@/lib/auth/password");
    const user = await prisma.user.create({
      data: {
        email,
        name: "Existing",
        passwordHash: await hashPassword("secure-pass-1"),
        emailVerified: new Date(),
      },
    });
    createdUserIds.push(user.id);

    const result = await registerWithPassword({
      name: "Attacker",
      email,
      password: "secure-pass-1",
      confirmPassword: "secure-pass-1",
    });

    expect(result.ok).toBe(false);
    expect(result.message?.toLowerCase()).toContain("already exists");
  });

  it("keeps GitHub OAuth env wiring available for Auth.js", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const { getServerEnv } = await import("@/lib/env/server");

    // Optional GitHub vars are omitted from the parsed object when unset in CI.
    // Assert wiring via source + that env parsing still succeeds.
    expect(() => getServerEnv()).not.toThrow();

    const envSource = readFileSync(
      resolve(process.cwd(), "lib/env/server.ts"),
      "utf8",
    );
    expect(envSource).toMatch(/AUTH_GITHUB_ID:/);
    expect(envSource).toMatch(/AUTH_GITHUB_SECRET:/);
    expect(envSource).toMatch(/AUTH_SECRET:/);

    const authSource = readFileSync(
      resolve(process.cwd(), "auth.ts"),
      "utf8",
    );
    expect(authSource).toMatch(/providers:\s*\[[\s\S]*GitHub\(/);
    expect(authSource).toMatch(/process\.env\.AUTH_GITHUB_ID/);
    expect(authSource).toMatch(/process\.env\.AUTH_GITHUB_SECRET/);
    expect(authSource).toMatch(/session:\s*\{[\s\S]*strategy:\s*"database"/);
  });

  it("enforces auth login rate limits", async () => {
    process.env.AUTH_LOGIN_LIMIT_PER_MINUTE = "2";
    resetServerEnvCacheForTests();
    resetRateLimitForTests();

    await assertAuthRateLimit({
      kind: "auth_login",
      ip: "1.2.3.4",
      email: "a@example.com",
    });
    await assertAuthRateLimit({
      kind: "auth_login",
      ip: "1.2.3.4",
      email: "a@example.com",
    });
    await expect(
      assertAuthRateLimit({
        kind: "auth_login",
        ip: "1.2.3.4",
        email: "a@example.com",
      }),
    ).rejects.toMatchObject({ code: "RATE_LIMITED", status: 429 });
  });

  it("blocks demo users at the service layer", async () => {
    const seeded = await ensureDemoWorkspaceSeeded();
    await expect(assertUserIdWritable(seeded.userId)).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
    await expect(
      createCollection(seeded.userId, { name: `Nope ${suffix()}` }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("seeds demo storage objects and keeps a single demo user under concurrency", async () => {
    const [a, b] = await Promise.all([
      ensureDemoWorkspaceSeeded(),
      ensureDemoWorkspaceSeeded(),
    ]);
    expect(a.userId).toBe(b.userId);

    const demoCount = await prisma.user.count({ where: { isDemo: true } });
    expect(demoCount).toBe(1);

    const docs = await prisma.document.findMany({
      where: { userId: a.userId },
      select: { storageKey: true, status: true },
    });
    expect(docs.length).toBeGreaterThanOrEqual(2);
    expect(docs.every((doc) => doc.status === "ready")).toBe(true);

    for (const doc of docs) {
      expect(await demoObjectExists(doc.storageKey)).toBe(true);
    }
  });

  it("keeps independent demo sessions when one is deleted", async () => {
    const seeded = await ensureDemoWorkspaceSeeded();
    const tokenA = `demo-a-${suffix()}`;
    const tokenB = `demo-b-${suffix()}`;
    await prisma.session.createMany({
      data: [
        {
          sessionToken: tokenA,
          userId: seeded.userId,
          expires: new Date(Date.now() + 86_400_000),
        },
        {
          sessionToken: tokenB,
          userId: seeded.userId,
          expires: new Date(Date.now() + 86_400_000),
        },
      ],
    });

    await prisma.session.delete({ where: { sessionToken: tokenA } });
    const remaining = await prisma.session.findUnique({
      where: { sessionToken: tokenB },
    });
    expect(remaining).not.toBeNull();
  });
});

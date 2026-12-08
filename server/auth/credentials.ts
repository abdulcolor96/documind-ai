import "server-only";

import {
  hashPassword,
  verifyAgainstDummyPassword,
  verifyPassword,
} from "@/lib/auth/password";
import { loginSchema, passwordSchema, registerSchema } from "@/lib/auth/validation";
import { conflict } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { z } from "zod";
import { createDatabaseSession } from "@/server/auth/database-session";
import { assertUserIdWritable } from "@/server/auth/demo-guard";

export type AuthActionResult =
  | { ok: true; message?: string; redirectTo?: string }
  | { ok: false; message: string; fieldErrors?: Record<string, string[]> };

function fieldErrorsFromZod(error: {
  flatten: () => {
    fieldErrors: Record<string, string[] | undefined>;
  };
}): Record<string, string[]> {
  const flat = error.flatten().fieldErrors;
  const out: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(flat)) {
    if (value && value.length > 0) {
      out[key] = value;
    }
  }
  return out;
}

export async function registerWithPassword(
  input: unknown,
): Promise<AuthActionResult> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      isDemo: true,
    },
  });

  if (existing) {
    if (existing.isDemo) {
      return {
        ok: false,
        message: "That email is reserved for the shared demo workspace.",
      };
    }
    return {
      ok: false,
      message: "An account with this email already exists. Sign in instead.",
    };
  }

  const passwordHash = await hashPassword(password);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      // No email verification workflow — mark verified for Auth.js compatibility.
      emailVerified: new Date(),
    },
  });

  await createDatabaseSession(user.id);

  return {
    ok: true,
    message: "Account created. You are signed in.",
    redirectTo: "/dashboard",
  };
}

export async function loginWithPassword(
  input: unknown,
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Invalid email or password.",
      fieldErrors: fieldErrorsFromZod(parsed.error),
    };
  }

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      passwordHash: true,
      isDemo: true,
    },
  });

  if (!user?.passwordHash || user.isDemo) {
    await verifyAgainstDummyPassword(password);
    return { ok: false, message: "Invalid email or password." };
  }

  const valid = await verifyPassword(user.passwordHash, password);
  if (!valid) {
    return { ok: false, message: "Invalid email or password." };
  }

  await createDatabaseSession(user.id);

  return { ok: true, redirectTo: "/dashboard" };
}

const setPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

/**
 * Link a password to an authenticated non-demo user.
 * Callers must pass the session user id from `requireWritableUser()` —
 * never a client-supplied id.
 */
export async function setPasswordForAuthenticatedUser(input: {
  userId: string;
  password: string;
  confirmPassword: string;
}): Promise<AuthActionResult> {
  await assertUserIdWritable(input.userId);

  const passwordParsed = setPasswordSchema.safeParse({
    password: input.password,
    confirmPassword: input.confirmPassword,
  });

  if (!passwordParsed.success) {
    return {
      ok: false,
      message: "Please fix the highlighted fields.",
      fieldErrors: fieldErrorsFromZod(passwordParsed.error),
    };
  }

  const existing = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { passwordHash: true, isDemo: true },
  });

  if (!existing || existing.isDemo) {
    throw conflict("Unable to update password for this account.");
  }

  if (existing.passwordHash) {
    return {
      ok: false,
      message: "A password is already set for this account.",
    };
  }

  const passwordHash = await hashPassword(passwordParsed.data.password);
  await prisma.user.update({
    where: { id: input.userId },
    data: { passwordHash },
  });

  return { ok: true, message: "Password added to your account." };
}

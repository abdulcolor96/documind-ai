"use server";

import { redirect, unstable_rethrow } from "next/navigation";

import { signIn, signOut } from "@/auth";
import { sanitizeCallbackUrl } from "@/lib/auth/callback-url";
import { assertAuthEnv, getServerEnv } from "@/lib/env/server";
import { publicEnv } from "@/lib/env/public";
import { AppError } from "@/lib/errors";
import {
  loginWithPassword,
  registerWithPassword,
  setPasswordForAuthenticatedUser,
  type AuthActionResult,
} from "@/server/auth/credentials";
import { enterDemoWorkspace } from "@/server/auth/demo";
import { getClientIpFromHeaders } from "@/server/auth/request-ip";
import { requireWritableUser } from "@/server/auth/session";
import { assertAuthRateLimit } from "@/server/rate-limit";

export type { AuthActionResult };

function asAuthFailure(error: unknown): AuthActionResult {
  unstable_rethrow(error);
  if (error instanceof AppError && error.code === "RATE_LIMITED") {
    return { ok: false, message: error.message };
  }
  throw error;
}

export async function signOutAction() {
  await signOut({ redirectTo: "/sign-in" });
}

export async function githubSignInAction(callbackUrl?: string | null) {
  assertAuthEnv(getServerEnv());
  const redirectTo = sanitizeCallbackUrl(
    callbackUrl ?? null,
    publicEnv.NEXT_PUBLIC_APP_URL,
  );
  await signIn("github", { redirectTo });
}

export async function registerAction(
  _prev: AuthActionResult | null,
  formData: FormData,
): Promise<AuthActionResult> {
  try {
    const email =
      typeof formData.get("email") === "string"
        ? String(formData.get("email"))
        : null;
    await assertAuthRateLimit({
      kind: "auth_register",
      ip: await getClientIpFromHeaders(),
      email,
    });

    const result = await registerWithPassword({
      name: formData.get("name"),
      email: formData.get("email"),
      password: formData.get("password"),
      confirmPassword: formData.get("confirmPassword"),
    });

    if (result.ok && result.redirectTo) {
      redirect(result.redirectTo);
    }

    return result;
  } catch (error) {
    return asAuthFailure(error);
  }
}

export async function loginAction(
  _prev: AuthActionResult | null,
  formData: FormData,
): Promise<AuthActionResult> {
  try {
    const email =
      typeof formData.get("email") === "string"
        ? String(formData.get("email"))
        : null;
    await assertAuthRateLimit({
      kind: "auth_login",
      ip: await getClientIpFromHeaders(),
      email,
    });

    const callbackUrl = formData.get("callbackUrl");
    const result = await loginWithPassword({
      email: formData.get("email"),
      password: formData.get("password"),
    });

    if (result.ok) {
      const redirectTo = sanitizeCallbackUrl(
        typeof callbackUrl === "string" ? callbackUrl : null,
        publicEnv.NEXT_PUBLIC_APP_URL,
      );
      redirect(redirectTo);
    }

    return result;
  } catch (error) {
    return asAuthFailure(error);
  }
}

export async function enterDemoAction() {
  await assertAuthRateLimit({
    kind: "auth_demo",
    ip: await getClientIpFromHeaders(),
  });
  const { redirectTo } = await enterDemoWorkspace();
  redirect(redirectTo);
}

/** Link a password using the authenticated session identity only. */
export async function setPasswordAction(
  _prev: AuthActionResult | null,
  formData: FormData,
): Promise<AuthActionResult> {
  try {
    const user = await requireWritableUser();
    return await setPasswordForAuthenticatedUser({
      userId: user.id,
      password: String(formData.get("password") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    });
  } catch (error) {
    return asAuthFailure(error);
  }
}

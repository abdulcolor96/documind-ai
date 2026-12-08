import "server-only";

import { auth } from "@/auth";
import { unauthorized } from "@/lib/errors";
import { assertDemoWritable } from "@/server/auth/demo-guard";

export type SessionUser = {
  id: string;
  email?: string | null;
  name?: string | null;
  image?: string | null;
  isDemo: boolean;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await auth();
  const user = session?.user;

  if (!user?.id) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    image: user.image,
    isDemo: Boolean(user.isDemo),
  };
}

/** Require an authenticated user. Never trust a client-supplied user id. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw unauthorized();
  }
  return user;
}

/** Authenticated non-demo user required for workspace mutations. */
export async function requireWritableUser(): Promise<SessionUser> {
  const user = await requireUser();
  assertDemoWritable(user);
  return user;
}

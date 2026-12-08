import "server-only";

import { forbidden } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import type { SessionUser } from "@/server/auth/session";

/** Block mutations that would change shared demo workspace data. */
export function assertDemoWritable(user: SessionUser): void {
  if (user.isDemo) {
    throw forbidden(
      "The demo workspace is read-only. Sign up for a personal account to create or edit content.",
    );
  }
}

/**
 * Service-layer guard: load isDemo by userId so direct service calls cannot
 * bypass route-level checks.
 */
export async function assertUserIdWritable(userId: string): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { isDemo: true },
  });

  if (!user) {
    throw forbidden("Unable to authorize this action.");
  }

  if (user.isDemo) {
    throw forbidden(
      "The demo workspace is read-only. Sign up for a personal account to create or edit content.",
    );
  }
}

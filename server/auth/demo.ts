import "server-only";

import { DEMO_USER_EMAIL } from "@/lib/auth/demo-constants";
import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { createOrReuseDemoSession } from "@/server/auth/database-session";
import { ensureDemoWorkspaceSeeded } from "@/server/demo/seed";

/**
 * Enter the shared demo workspace: ensure seed data exists, then create or
 * reuse an Auth.js database session for this visitor on the shared demo user.
 */
export async function enterDemoWorkspace(): Promise<{ redirectTo: string }> {
  await ensureDemoWorkspaceSeeded();

  const demoUser = await prisma.user.findFirst({
    where: { isDemo: true, email: DEMO_USER_EMAIL },
    select: { id: true },
  });

  if (!demoUser) {
    throw new AppError(
      "INTERNAL_ERROR",
      "Demo workspace is unavailable. Run the demo seed and try again.",
      503,
    );
  }

  await createOrReuseDemoSession(demoUser.id);

  return { redirectTo: "/dashboard" };
}

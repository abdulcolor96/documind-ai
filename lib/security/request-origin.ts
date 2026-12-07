import "server-only";

import { publicEnv } from "@/lib/env/public";
import { AppError } from "@/lib/errors";

/**
 * Reject cross-origin browser mutations. SameSite cookies already mitigate
 * classic CSRF; this adds an explicit Origin/Referer check for defense in depth.
 */
export function assertSameOriginMutation(request: Request) {
  const allowed = new URL(publicEnv.NEXT_PUBLIC_APP_URL).origin;
  const origin = request.headers.get("origin");
  if (origin) {
    if (origin !== allowed) {
      throw new AppError("UNAUTHORIZED", "Cross-origin request blocked.", 403);
    }
    return;
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      if (new URL(referer).origin !== allowed) {
        throw new AppError("UNAUTHORIZED", "Cross-origin request blocked.", 403);
      }
      return;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError("UNAUTHORIZED", "Cross-origin request blocked.", 403);
    }
  }

  // Non-browser clients (tests, curl) may omit both. Allow in non-production.
  if (process.env.NODE_ENV === "production") {
    throw new AppError(
      "UNAUTHORIZED",
      "Missing Origin header on mutating request.",
      403,
    );
  }
}

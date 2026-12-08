import "server-only";

import { headers } from "next/headers";

/** Best-effort client IP for auth rate limits (proxy headers). */
export async function getClientIpFromHeaders(): Promise<string | null> {
  const headerStore = await headers();
  const forwarded = headerStore.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || null;
  }
  return headerStore.get("x-real-ip");
}

export function clientIpFromRequest(request?: Request | null): string | null {
  if (!request) return null;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip");
}

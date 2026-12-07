/**
 * Validate a post-sign-in return path. Only same-origin relative paths
 * (including query strings) are accepted.
 */
export function sanitizeCallbackUrl(
  raw: string | null | undefined,
  origin: string,
): string {
  const fallback = "/dashboard";
  if (!raw || typeof raw !== "string") {
    return fallback;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return fallback;
  }

  // Reject control characters and backslash tricks early.
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) {
    return fallback;
  }

  // Protocol-relative URLs are never allowed.
  if (trimmed.startsWith("//")) {
    return fallback;
  }

  let candidate: URL;
  try {
    const allowed = new URL(origin);
    candidate = trimmed.startsWith("/")
      ? new URL(trimmed, allowed.origin)
      : new URL(trimmed);

    if (candidate.origin !== allowed.origin) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  // Normalize to path + search only. Reject ambiguous pathnames that would
  // re-parse as a different origin when passed to `new URL(path, origin)`.
  const path = candidate.pathname;
  if (
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    path.includes("://")
  ) {
    return fallback;
  }

  return `${path}${candidate.search}`;
}

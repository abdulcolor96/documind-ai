/**
 * Auth.js session cookie naming helpers shared by Auth.js config and
 * custom credentials/demo session writers. Keep free of next/headers
 * so auth.ts can load in proxy/middleware safely.
 */

/**
 * Match Auth.js cookie secure-prefix policy: prefer AUTH_URL, then
 * NEXT_PUBLIC_APP_URL, then production NODE_ENV.
 */
export function shouldUseSecureAuthCookies() {
  const authUrl =
    process.env.AUTH_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";
  if (authUrl.startsWith("https://")) {
    return true;
  }
  if (authUrl.startsWith("http://")) {
    return false;
  }
  return process.env.NODE_ENV === "production";
}

export function authSessionCookieName(secure = shouldUseSecureAuthCookies()) {
  return `${secure ? "__Secure-" : ""}authjs.session-token`;
}

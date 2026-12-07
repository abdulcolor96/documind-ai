import "server-only";

/**
 * Safe operational logging. Never log secrets, document contents, or full
 * provider payloads.
 */
export function logServerError(
  scope: string,
  error: unknown,
  extras?: Record<string, string | number | boolean | null | undefined>,
) {
  const base =
    error instanceof Error
      ? {
          name: error.name,
          message: redactSecrets(error.message),
        }
      : { name: "UnknownError", message: "Non-Error thrown" };

  console.error(
    JSON.stringify({
      level: "error",
      scope,
      ...base,
      ...extras,
      at: new Date().toISOString(),
    }),
  );
}

function redactSecrets(message: string) {
  return message
    .replace(/sk-[a-zA-Z0-9_-]+/g, "[redacted]")
    .replace(/Bearer\s+[a-zA-Z0-9._-]+/gi, "Bearer [redacted]");
}

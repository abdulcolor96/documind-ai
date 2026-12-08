import "server-only";

import { getServerEnv } from "@/lib/env/server";
import { rateLimited } from "@/lib/errors";
import { clientIpFromRequest } from "@/server/auth/request-ip";

type Bucket = {
  timestamps: number[];
};

type LimitKind = "chat" | "upload" | "auth_login" | "auth_register" | "auth_demo";

const memoryBuckets = new Map<string, Bucket>();

/**
 * Documented defaults (per sliding 1-minute window).
 * Overridable via env. Limits are in-process only (per application instance).
 */
export const AUTH_RATE_LIMIT_DEFAULTS = {
  AUTH_LOGIN_LIMIT_PER_MINUTE: 10,
  AUTH_REGISTER_LIMIT_PER_MINUTE: 5,
  AUTH_DEMO_LIMIT_PER_MINUTE: 5,
} as const;

function prune(timestamps: number[], windowMs: number, now: number) {
  return timestamps.filter((stamp) => now - stamp < windowMs);
}

function limitForKind(kind: LimitKind): number {
  const env = getServerEnv();
  switch (kind) {
    case "chat":
      return env.CHAT_RATE_LIMIT_PER_MINUTE;
    case "upload":
      return env.UPLOAD_RATE_LIMIT_PER_MINUTE;
    case "auth_login":
      return env.AUTH_LOGIN_LIMIT_PER_MINUTE;
    case "auth_register":
      return env.AUTH_REGISTER_LIMIT_PER_MINUTE;
    case "auth_demo":
      return env.AUTH_DEMO_LIMIT_PER_MINUTE;
  }
}

function assertMemoryLimit(key: string, limit: number, label: string) {
  const now = Date.now();
  const windowMs = 60_000;
  const bucket = memoryBuckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = prune(bucket.timestamps, windowMs, now);

  if (bucket.timestamps.length >= limit) {
    throw rateLimited(
      `${label} rate limit reached. Please wait and try again.`,
    );
  }

  bucket.timestamps.push(now);
  memoryBuckets.set(key, bucket);
}

function assertKeyedLimit(input: {
  kind: LimitKind;
  keys: string[];
  limit: number;
  label: string;
}) {
  for (const key of input.keys) {
    assertMemoryLimit(`${input.kind}:${key}`, input.limit, input.label);
  }
}

async function assertUserIpLimit(input: {
  kind: LimitKind;
  userId: string;
  ip?: string | null;
  limit: number;
  label: string;
}) {
  const keys = [`user:${input.userId}`];
  if (input.ip) {
    keys.push(`ip:${input.ip}`);
  }
  assertKeyedLimit({
    kind: input.kind,
    keys,
    limit: input.limit,
    label: input.label,
  });
}

export async function assertChatRateLimit(
  userId: string,
  request?: Request | null,
) {
  const env = getServerEnv();
  await assertUserIpLimit({
    kind: "chat",
    userId,
    ip: clientIpFromRequest(request),
    limit: env.CHAT_RATE_LIMIT_PER_MINUTE,
    label: "Chat",
  });
}

export async function assertUploadRateLimit(
  userId: string,
  request?: Request | null,
) {
  const env = getServerEnv();
  await assertUserIpLimit({
    kind: "upload",
    userId,
    ip: clientIpFromRequest(request),
    limit: env.UPLOAD_RATE_LIMIT_PER_MINUTE,
    label: "Upload",
  });
}

function normalizeEmailKey(email: string) {
  return email.trim().toLowerCase();
}

/**
 * Auth endpoints: always IP-scoped; email-scoped when an email is known.
 * In-memory only — per application instance, not distributed protection.
 */
export async function assertAuthRateLimit(input: {
  kind: "auth_login" | "auth_register" | "auth_demo";
  ip?: string | null;
  email?: string | null;
}) {
  const limit = limitForKind(input.kind);
  const keys: string[] = [];
  if (input.ip) {
    keys.push(`ip:${input.ip}`);
  } else {
    keys.push("ip:unknown");
  }
  if (input.email) {
    keys.push(`email:${normalizeEmailKey(input.email)}`);
  }

  const labels: Record<typeof input.kind, string> = {
    auth_login: "Sign-in",
    auth_register: "Registration",
    auth_demo: "Demo workspace",
  };

  assertKeyedLimit({
    kind: input.kind,
    keys,
    limit,
    label: labels[input.kind],
  });
}

/** Test helper to clear in-memory buckets. */
export function resetRateLimitForTests() {
  memoryBuckets.clear();
}

/** @deprecated Use resetRateLimitForTests */
export function resetChatRateLimitForTests() {
  resetRateLimitForTests();
}

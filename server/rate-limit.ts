import "server-only";

import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

import { getServerEnv } from "@/lib/env/server";
import { rateLimited } from "@/lib/errors";

type Bucket = {
  timestamps: number[];
};

type LimitKind = "chat" | "upload";

const memoryBuckets = new Map<string, Bucket>();
let upstashChat: Ratelimit | null | undefined;
let upstashUpload: Ratelimit | null | undefined;

function prune(timestamps: number[], windowMs: number, now: number) {
  return timestamps.filter((stamp) => now - stamp < windowMs);
}

function getUpstashCredentials() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (!url || !token) {
    return null;
  }
  return { url, token };
}

function getUpstashLimiter(kind: LimitKind): Ratelimit | null {
  const credentials = getUpstashCredentials();
  if (!credentials) {
    return null;
  }

  if (kind === "chat") {
    if (upstashChat === undefined) {
      const env = getServerEnv();
      upstashChat = new Ratelimit({
        redis: new Redis(credentials),
        limiter: Ratelimit.slidingWindow(env.CHAT_RATE_LIMIT_PER_MINUTE, "1 m"),
        prefix: "documind:chat",
        analytics: false,
      });
    }
    return upstashChat;
  }

  if (upstashUpload === undefined) {
    const env = getServerEnv();
    upstashUpload = new Ratelimit({
      redis: new Redis(credentials),
      limiter: Ratelimit.slidingWindow(env.UPLOAD_RATE_LIMIT_PER_MINUTE, "1 m"),
      prefix: "documind:upload",
      analytics: false,
    });
  }
  return upstashUpload;
}

function assertMemoryLimit(key: string, limit: number, label: string) {
  const now = Date.now();
  const windowMs = 60_000;
  const bucket = memoryBuckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = prune(bucket.timestamps, windowMs, now);

  if (bucket.timestamps.length >= limit) {
    throw rateLimited(
      `${label} rate limit reached (${limit} requests per minute). Please wait and try again.`,
    );
  }

  bucket.timestamps.push(now);
  memoryBuckets.set(key, bucket);
}

async function assertLimit(input: {
  kind: LimitKind;
  userId: string;
  ip?: string | null;
  limit: number;
  label: string;
}) {
  const identity = `user:${input.userId}`;
  const limiter = getUpstashLimiter(input.kind);

  if (limiter) {
    const primary = await limiter.limit(identity);
    if (!primary.success) {
      throw rateLimited(
        `${input.label} rate limit reached (${input.limit} requests per minute). Please wait and try again.`,
      );
    }

    if (input.ip) {
      const secondary = await limiter.limit(`ip:${input.ip}`);
      if (!secondary.success) {
        throw rateLimited(
          `${input.label} rate limit reached for this network. Please wait and try again.`,
        );
      }
    }
    return;
  }

  // Local / single-instance fallback when Upstash is not configured.
  assertMemoryLimit(`${input.kind}:${identity}`, input.limit, input.label);
  if (input.ip) {
    assertMemoryLimit(
      `${input.kind}:ip:${input.ip}`,
      Math.max(input.limit * 3, input.limit),
      input.label,
    );
  }
}

function clientIpFromRequest(request?: Request | null) {
  if (!request) return null;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || null;
  }
  return request.headers.get("x-real-ip");
}

export async function assertChatRateLimit(
  userId: string,
  request?: Request | null,
) {
  const env = getServerEnv();
  await assertLimit({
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
  await assertLimit({
    kind: "upload",
    userId,
    ip: clientIpFromRequest(request),
    limit: env.UPLOAD_RATE_LIMIT_PER_MINUTE,
    label: "Upload",
  });
}

/** Test helper to clear in-memory buckets and cached Upstash clients. */
export function resetRateLimitForTests() {
  memoryBuckets.clear();
  upstashChat = undefined;
  upstashUpload = undefined;
}

/** @deprecated Use resetRateLimitForTests */
export function resetChatRateLimitForTests() {
  resetRateLimitForTests();
}

export function isUsingSharedRateLimitStore() {
  return getUpstashCredentials() != null;
}

import { afterEach, describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors";
import { resetServerEnvCacheForTests } from "@/lib/env/server";
import {
  assertChatRateLimit,
  assertUploadRateLimit,
  resetRateLimitForTests,
} from "@/server/rate-limit";

function configureLimits(chat: string, upload: string) {
  process.env.CHAT_RATE_LIMIT_PER_MINUTE = chat;
  process.env.UPLOAD_RATE_LIMIT_PER_MINUTE = upload;
  resetServerEnvCacheForTests();
  resetRateLimitForTests();
}

describe("rate limiting (in-memory fallback)", () => {
  afterEach(() => {
    resetRateLimitForTests();
    resetServerEnvCacheForTests();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.CHAT_RATE_LIMIT_PER_MINUTE;
    delete process.env.UPLOAD_RATE_LIMIT_PER_MINUTE;
  });

  it("allows chat requests under the configured limit", async () => {
    configureLimits("3", "10");

    await assertChatRateLimit("user-a");
    await assertChatRateLimit("user-a");
    await assertChatRateLimit("user-a");
  });

  it("blocks chat after the per-user limit", async () => {
    configureLimits("2", "10");

    await assertChatRateLimit("user-b");
    await assertChatRateLimit("user-b");
    await expect(assertChatRateLimit("user-b")).rejects.toMatchObject({
      code: "RATE_LIMITED",
      status: 429,
    } satisfies Partial<AppError>);
  });

  it("isolates chat limits per user", async () => {
    configureLimits("1", "10");

    await assertChatRateLimit("user-c");
    await expect(assertChatRateLimit("user-c")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    await assertChatRateLimit("user-d");
  });

  it("enforces upload limits separately from chat", async () => {
    configureLimits("5", "1");

    await assertUploadRateLimit("user-e");
    await expect(assertUploadRateLimit("user-e")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    await assertChatRateLimit("user-e");
  });
});

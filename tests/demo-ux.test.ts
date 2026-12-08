import { describe, expect, it } from "vitest";

import {
  DEMO_BANNER_TEXT,
  DEMO_LIVE_CHAT_DISABLED_REASON,
  DEMO_SAMPLE_CONVERSATION_TITLE,
  DEMO_USER_EMAIL,
} from "@/lib/auth/demo-constants";
import { AppError } from "@/lib/errors";
import { assertDemoWritable } from "@/server/auth/demo-guard";

describe("demo UX copy", () => {
  it("keeps the shared demo banner message stable", () => {
    expect(DEMO_BANNER_TEXT).toBe(
      "You're exploring the DocuMind AI Demo Workspace. This is a shared, read-only environment.",
    );
  });

  it("explains why live chat is unavailable without implying live AI", () => {
    expect(DEMO_LIVE_CHAT_DISABLED_REASON).toMatch(/live ai chat is unavailable/i);
    expect(DEMO_LIVE_CHAT_DISABLED_REASON).toMatch(/not embedded/i);
    expect(DEMO_LIVE_CHAT_DISABLED_REASON).toMatch(/example conversation/i);
  });

  it("labels the seeded sample conversation as a sample", () => {
    expect(DEMO_SAMPLE_CONVERSATION_TITLE.startsWith("Sample:")).toBe(true);
  });

  it("uses the stable demo identity email", () => {
    expect(DEMO_USER_EMAIL).toBe("demo@documind.local");
  });
});

describe("demo read-only authorization boundary", () => {
  it("still blocks mutations for demo users at the service guard", () => {
    try {
      assertDemoWritable({ id: "demo-user", isDemo: true });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("FORBIDDEN");
      expect((error as AppError).status).toBe(403);
      expect((error as AppError).message).toMatch(/read-only/i);
    }
  });

  it("allows mutations for normal users", () => {
    expect(() =>
      assertDemoWritable({ id: "normal-user", isDemo: false }),
    ).not.toThrow();
  });
});

import { describe, expect, it } from "vitest";

import { sanitizeCallbackUrl } from "@/lib/auth/callback-url";

const origin = "http://localhost:3000";

describe("sanitizeCallbackUrl", () => {
  it("preserves relative paths with query parameters", () => {
    expect(sanitizeCallbackUrl("/chat?c=abc123&new=1", origin)).toBe(
      "/chat?c=abc123&new=1",
    );
    expect(sanitizeCallbackUrl("/documents?status=in_progress", origin)).toBe(
      "/documents?status=in_progress",
    );
  });

  it("rejects open redirects and protocol-relative URLs", () => {
    expect(sanitizeCallbackUrl("//evil.example/phish", origin)).toBe(
      "/dashboard",
    );
    expect(sanitizeCallbackUrl("https://evil.example/phish", origin)).toBe(
      "/dashboard",
    );
    expect(sanitizeCallbackUrl("/\\evil.example", origin)).toBe("/dashboard");
  });

  it("allows absolute same-origin URLs", () => {
    expect(
      sanitizeCallbackUrl("http://localhost:3000/chat?c=xyz", origin),
    ).toBe("/chat?c=xyz");
  });

  it("rejects pathname forms that re-parse as another origin", () => {
    expect(
      sanitizeCallbackUrl("http://localhost:3000//evil.example/phish", origin),
    ).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/\\evil.example", origin)).toBe("/dashboard");
    expect(sanitizeCallbackUrl("/chat\n/evil", origin)).toBe("/dashboard");
  });

  it("falls back for empty or invalid values", () => {
    expect(sanitizeCallbackUrl(null, origin)).toBe("/dashboard");
    expect(sanitizeCallbackUrl("   ", origin)).toBe("/dashboard");
    expect(sanitizeCallbackUrl("not a url", origin)).toBe("/dashboard");
  });
});

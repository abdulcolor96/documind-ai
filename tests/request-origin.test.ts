import { afterEach, describe, expect, it, vi } from "vitest";

import { AppError } from "@/lib/errors";

describe("assertSameOriginMutation", () => {
  afterEach(() => {
    vi.resetModules();
    vi.unstubAllEnvs();
  });

  it("allows matching Origin headers", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    const { assertSameOriginMutation } = await import(
      "@/lib/security/request-origin"
    );

    expect(() =>
      assertSameOriginMutation(
        new Request("http://localhost:3000/api/chat", {
          method: "POST",
          headers: { origin: "http://localhost:3000" },
        }),
      ),
    ).not.toThrow();
  });

  it("rejects cross-origin mutations", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    const { assertSameOriginMutation } = await import(
      "@/lib/security/request-origin"
    );

    expect(() =>
      assertSameOriginMutation(
        new Request("http://localhost:3000/api/chat", {
          method: "POST",
          headers: { origin: "https://evil.example" },
        }),
      ),
    ).toThrow(
      expect.objectContaining({
        code: "UNAUTHORIZED",
        status: 403,
      } satisfies Partial<AppError>),
    );
  });
});

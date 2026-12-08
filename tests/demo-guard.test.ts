import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors";
import { assertDemoWritable } from "@/server/auth/demo-guard";

describe("assertDemoWritable", () => {
  it("allows normal users", () => {
    expect(() =>
      assertDemoWritable({
        id: "u1",
        isDemo: false,
      }),
    ).not.toThrow();
  });

  it("blocks demo users with FORBIDDEN", () => {
    try {
      assertDemoWritable({ id: "demo", isDemo: true });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe("FORBIDDEN");
      expect((error as AppError).status).toBe(403);
    }
  });
});

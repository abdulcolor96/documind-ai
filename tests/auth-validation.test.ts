import { describe, expect, it } from "vitest";

import { loginSchema, registerSchema } from "@/lib/auth/validation";

describe("auth validation", () => {
  it("accepts a valid registration payload", () => {
    const parsed = registerSchema.safeParse({
      name: "Ada Lovelace",
      email: "Ada@Example.com",
      password: "secure-pass-1",
      confirmPassword: "secure-pass-1",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("ada@example.com");
    }
  });

  it("rejects mismatched passwords", () => {
    const parsed = registerSchema.safeParse({
      name: "Ada",
      email: "ada@example.com",
      password: "secure-pass-1",
      confirmPassword: "secure-pass-2",
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects short passwords on registration", () => {
    const parsed = registerSchema.safeParse({
      name: "Ada",
      email: "ada@example.com",
      password: "short",
      confirmPassword: "short",
    });
    expect(parsed.success).toBe(false);
  });

  it("normalizes login email", () => {
    const parsed = loginSchema.safeParse({
      email: "Ada@Example.com",
      password: "anything",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("ada@example.com");
    }
  });
});

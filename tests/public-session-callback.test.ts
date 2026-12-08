import { describe, expect, it } from "vitest";

import { toPublicSession } from "@/lib/security/session-dto";

describe("public session construction", () => {
  it("never includes sessionToken fields", () => {
    const session = toPublicSession({
      expires: "2030-01-01T00:00:00.000Z",
      user: {
        id: "u1",
        name: "Ada",
        email: "ada@example.com",
        image: null,
        isDemo: false,
      },
    });

    expect(session).not.toBeNull();
    expect(JSON.stringify(session)).not.toMatch(/sessionToken/i);
    expect(JSON.stringify(session)).not.toMatch(/password/i);
  });

  it("returns null rather than a partial secret-bearing object", () => {
    expect(
      toPublicSession({
        expires: null,
        user: { id: "u1" },
      }),
    ).toBeNull();
  });
});

import { describe, expect, it } from "vitest";

import { toPublicSession } from "@/lib/security/session-dto";

describe("toPublicSession", () => {
  it("returns only public fields including isDemo", () => {
    const session = toPublicSession({
      expires: "2030-01-01T00:00:00.000Z",
      user: {
        id: "user_1",
        name: "Ada",
        email: "ada@example.com",
        image: "https://avatars.githubusercontent.com/u/1",
        isDemo: true,
      },
    });

    expect(session).toEqual({
      expires: "2030-01-01T00:00:00.000Z",
      user: {
        id: "user_1",
        name: "Ada",
        email: "ada@example.com",
        image: "https://avatars.githubusercontent.com/u/1",
        isDemo: true,
      },
    });
    expect(JSON.stringify(session)).not.toMatch(/sessionToken/i);
    expect(JSON.stringify(session)).not.toMatch(/password/i);
  });

  it("defaults isDemo to false", () => {
    const session = toPublicSession({
      expires: "2030-01-01T00:00:00.000Z",
      user: { id: "user_2", name: "Bea" },
    });
    expect(session?.user.isDemo).toBe(false);
  });

  it("drops incomplete sessions", () => {
    expect(
      toPublicSession({
        expires: "2030-01-01T00:00:00.000Z",
        user: { name: "No Id" },
      }),
    ).toBeNull();
  });
});

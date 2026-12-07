import { describe, expect, it } from "vitest";

import { toPublicSession } from "@/lib/security/session-dto";

describe("toPublicSession", () => {
  it("returns only public fields", () => {
    const session = toPublicSession({
      expires: "2030-01-01T00:00:00.000Z",
      user: {
        id: "user_1",
        name: "Ada",
        email: "ada@example.com",
        image: "https://avatars.githubusercontent.com/u/1",
      },
    });

    expect(session).toEqual({
      expires: "2030-01-01T00:00:00.000Z",
      user: {
        id: "user_1",
        name: "Ada",
        email: "ada@example.com",
        image: "https://avatars.githubusercontent.com/u/1",
      },
    });
    expect(JSON.stringify(session)).not.toMatch(/sessionToken/i);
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

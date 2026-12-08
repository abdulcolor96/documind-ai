import { describe, expect, it } from "vitest";

import {
  authSessionCookieName,
  shouldUseSecureAuthCookies,
} from "@/lib/auth/session-cookie";

function setEnv(key: string, value: string | undefined) {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) {
    delete env[key];
  } else {
    env[key] = value;
  }
}

describe("auth session cookie naming", () => {
  it("uses AUTH_URL https for secure cookies", () => {
    const previous = {
      AUTH_URL: process.env.AUTH_URL,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      NODE_ENV: process.env.NODE_ENV,
    };
    setEnv("AUTH_URL", "https://documind.example");
    setEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
    setEnv("NODE_ENV", "development");

    expect(shouldUseSecureAuthCookies()).toBe(true);
    expect(authSessionCookieName()).toBe("__Secure-authjs.session-token");

    setEnv("AUTH_URL", previous.AUTH_URL);
    setEnv("NEXT_PUBLIC_APP_URL", previous.NEXT_PUBLIC_APP_URL);
    setEnv("NODE_ENV", previous.NODE_ENV);
  });

  it("uses plain cookie name for http AUTH_URL", () => {
    const previous = {
      AUTH_URL: process.env.AUTH_URL,
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
      NODE_ENV: process.env.NODE_ENV,
    };
    setEnv("AUTH_URL", "http://localhost:3000");
    setEnv("NODE_ENV", "production");

    expect(shouldUseSecureAuthCookies()).toBe(false);
    expect(authSessionCookieName()).toBe("authjs.session-token");

    setEnv("AUTH_URL", previous.AUTH_URL);
    setEnv("NEXT_PUBLIC_APP_URL", previous.NEXT_PUBLIC_APP_URL);
    setEnv("NODE_ENV", previous.NODE_ENV);
  });
});

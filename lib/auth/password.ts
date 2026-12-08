import "server-only";

import { hash, verify } from "@node-rs/argon2";

const ARGON2_OPTIONS = {
  memoryCost: 19456,
  timeCost: 2,
  outputLen: 32,
  parallelism: 1,
} as const;

/**
 * Precomputed Argon2id hash for the fixed string `documind-timing-dummy-v1`
 * using ARGON2_OPTIONS. Used only to equalize login timing for unknown users.
 * This is not a real account password.
 */
export const DUMMY_PASSWORD_HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$v7k5g/JL1h8FovyZOHQ0/w$n8VMVdYvCo0Dz2vhd4VDevsvYVtKUvQU9ZR9A3X1UH8";

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON2_OPTIONS);
}

export async function verifyPassword(
  passwordHash: string,
  password: string,
): Promise<boolean> {
  try {
    return await verify(passwordHash, password, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}

/** Run Argon2 verify against the dummy hash to keep login timing similar. */
export async function verifyAgainstDummyPassword(password: string): Promise<void> {
  await verifyPassword(DUMMY_PASSWORD_HASH, password);
}

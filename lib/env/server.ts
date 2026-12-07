import "server-only";

import { z } from "zod";

const emptyToUndefined = (value: unknown) =>
  value === "" || value === undefined || value === null ? undefined : value;

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  // Database (phase 2)
  DATABASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),

  // Auth.js — GitHub OAuth (phase 2)
  AUTH_SECRET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  AUTH_GITHUB_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  AUTH_GITHUB_SECRET: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),

  // AI providers (phases 3–4)
  AI_PROVIDER_BASE_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().optional(),
  ),
  AI_PROVIDER_API_KEY: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),
  AI_CHAT_MODEL: z.string().default("gpt-4o-mini"),
  AI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  AI_EMBEDDING_DIMENSIONS: z.coerce.number().int().positive().default(1536),

  // Storage
  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_PATH: z.string().default(".uploads"),
  S3_BUCKET: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  S3_REGION: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  S3_ENDPOINT: z.preprocess(emptyToUndefined, z.string().url().optional()),
  S3_ACCESS_KEY_ID: z.preprocess(emptyToUndefined, z.string().min(1).optional()),
  S3_SECRET_ACCESS_KEY: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),

  // Limits (approved defaults)
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(10 * 1024 * 1024),
  MAX_DOCUMENTS_PER_USER: z.coerce.number().int().positive().default(50),
  MAX_STORAGE_BYTES_PER_USER: z.coerce
    .number()
    .int()
    .positive()
    .default(250 * 1024 * 1024),
  CHUNK_SIZE_TOKENS: z.coerce.number().int().positive().default(800),
  CHUNK_OVERLAP_TOKENS: z.coerce.number().int().nonnegative().default(120),
  RETRIEVAL_TOP_K: z.coerce.number().int().positive().default(8),
  RETRIEVAL_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.3),
  CHAT_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(20),
  UPLOAD_RATE_LIMIT_PER_MINUTE: z.coerce.number().int().positive().default(10),

  // Optional shared rate-limit store (Upstash Redis). When unset, an
  // in-process fallback is used for local development only.
  UPSTASH_REDIS_REST_URL: z.preprocess(
    emptyToUndefined,
    z.string().url().optional(),
  ),
  UPSTASH_REDIS_REST_TOKEN: z.preprocess(
    emptyToUndefined,
    z.string().min(1).optional(),
  ),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cached: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cached) {
    return cached;
  }

  const parsed = serverEnvSchema.safeParse(process.env);

  if (!parsed.success) {
    throw new Error(
      `Invalid server environment variables:\n${parsed.error.issues
        .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
        .join("\n")}`,
    );
  }

  cached = parsed.data;
  return cached;
}

/** Test helper — clear cached env so process.env overrides take effect. */
export function resetServerEnvCacheForTests() {
  cached = null;
}

/** Assert phase-2+ secrets are present before those features run. */
export function assertAuthEnv(env: ServerEnv = getServerEnv()) {
  const missing = [
    !env.AUTH_SECRET && "AUTH_SECRET",
    !env.AUTH_GITHUB_ID && "AUTH_GITHUB_ID",
    !env.AUTH_GITHUB_SECRET && "AUTH_GITHUB_SECRET",
  ].filter(Boolean);

  if (missing.length > 0) {
    throw new Error(
      `Missing auth environment variables required for sign-in: ${missing.join(", ")}`,
    );
  }
}

/** Assert embedding provider config before ingestion embedding steps. */
export function assertEmbeddingEnv(env: ServerEnv = getServerEnv()) {
  if (!env.AI_PROVIDER_API_KEY) {
    throw new Error(
      "AI_PROVIDER_API_KEY is required to generate document embeddings.",
    );
  }
}

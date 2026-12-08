import "server-only";

import { getServerEnv } from "@/lib/env/server";
import { createLocalStorageAdapter } from "@/server/storage/local";
import { createS3StorageAdapter } from "@/server/storage/s3";
import type { StorageAdapter } from "@/server/storage/types";

export type { StorageAdapter } from "@/server/storage/types";
export { createStorageKey, sha256 } from "@/server/storage/local";

let cached: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (cached) {
    return cached;
  }

  const env = getServerEnv();

  if (env.STORAGE_DRIVER === "s3") {
    if (
      !env.S3_BUCKET ||
      !env.S3_REGION ||
      !env.S3_ACCESS_KEY_ID ||
      !env.S3_SECRET_ACCESS_KEY
    ) {
      throw new Error(
        "S3 storage requires S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.",
      );
    }

    cached = createS3StorageAdapter({
      bucket: env.S3_BUCKET,
      region: env.S3_REGION,
      endpoint: env.S3_ENDPOINT,
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    });
    return cached;
  }

  if (env.NODE_ENV === "production") {
    throw new Error(
      "STORAGE_DRIVER=local is not allowed in production. Configure S3-compatible object storage (STORAGE_DRIVER=s3).",
    );
  }

  cached = createLocalStorageAdapter(env.STORAGE_LOCAL_PATH);
  return cached;
}

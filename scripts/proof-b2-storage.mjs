/**
 * Backblaze B2 storage connectivity proof.
 *
 * Exercises the same StorageAdapter contract and S3Client configuration as
 * `createS3StorageAdapter` in server/storage/s3.ts (endpoint, region,
 * forcePathStyle, Put/Get/Delete/Head). Does not import server-only modules.
 *
 * Safety:
 * - Unique key under storage-proof/ only (never users/…)
 * - Does not touch document rows or existing objects
 * - Never logs credential values
 *
 * Required environment variables:
 *   STORAGE_DRIVER=s3
 *   S3_BUCKET
 *   S3_REGION          (B2 region from endpoint, e.g. us-east-005)
 *   S3_ENDPOINT        (https://s3.<region>.backblazeb2.com)
 *   S3_ACCESS_KEY_ID
 *   S3_SECRET_ACCESS_KEY
 *
 * Command:
 *   node scripts/proof-b2-storage.mjs
 */
import "dotenv/config";
import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Mirrors server/storage/s3.ts → createS3StorageAdapter.
 * @returns {import("../server/storage/types").StorageAdapter}
 */
function createS3StorageAdapter(config) {
  const client = new S3Client({
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: Boolean(config.endpoint),
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });

  return {
    async putObject({ key, body, contentType }) {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    },

    async getObject(key) {
      const result = await client.send(
        new GetObjectCommand({
          Bucket: config.bucket,
          Key: key,
        }),
      );
      const bytes = await result.Body?.transformToByteArray();
      if (!bytes) {
        throw new Error("Empty object body.");
      }
      return Buffer.from(bytes);
    },

    async deleteObject(key) {
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucket,
          Key: key,
        }),
      );
    },

    async exists(key) {
      try {
        await client.send(
          new HeadObjectCommand({
            Bucket: config.bucket,
            Key: key,
          }),
        );
        return true;
      } catch {
        return false;
      }
    },
  };
}

function assertProofKey(key) {
  if (!key.startsWith("storage-proof/")) {
    throw new Error("Refusing to operate on a non-proof storage key.");
  }
  if (key.includes("..") || key.includes("\\") || pathIsAbsolute(key)) {
    throw new Error("Invalid proof storage key.");
  }
}

function pathIsAbsolute(key) {
  return key.startsWith("/") || /^[a-zA-Z]:[\\/]/.test(key);
}

async function main() {
  const driver = process.env.STORAGE_DRIVER?.trim() || "local";
  if (driver !== "s3") {
    throw new Error(
      `STORAGE_DRIVER must be "s3" for this proof (got ${JSON.stringify(driver)}).`,
    );
  }

  const storage = createS3StorageAdapter({
    bucket: requireEnv("S3_BUCKET"),
    region: requireEnv("S3_REGION"),
    endpoint: requireEnv("S3_ENDPOINT"),
    accessKeyId: requireEnv("S3_ACCESS_KEY_ID"),
    secretAccessKey: requireEnv("S3_SECRET_ACCESS_KEY"),
  });

  const key = `storage-proof/${randomUUID()}.txt`;
  assertProofKey(key);

  const payload = `documind-b2-proof ${new Date().toISOString()} ${randomUUID()}`;
  const body = Buffer.from(payload, "utf8");

  console.log("storage_proof_start=true");
  console.log("storage_driver=s3");
  console.log("s3_bucket_configured=true");
  console.log("s3_region_configured=true");
  console.log("s3_endpoint_configured=true");
  console.log(`proof_key=${key}`);

  await storage.putObject({
    key,
    body,
    contentType: "text/plain; charset=utf-8",
  });
  console.log("upload_ok=true");

  const downloaded = await storage.getObject(key);
  if (downloaded.toString("utf8") !== payload) {
    throw new Error("Downloaded contents did not match uploaded payload.");
  }
  console.log("read_ok=true");

  await storage.deleteObject(key);
  console.log("delete_ok=true");

  if (await storage.exists(key)) {
    throw new Error("Object still exists after delete.");
  }
  console.log("missing_after_delete=true");
  console.log("storage_ok=true");
}

main().catch((error) => {
  console.error("storage_ok=false");
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

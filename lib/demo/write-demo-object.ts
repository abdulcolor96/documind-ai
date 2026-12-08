import { access, mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Write demo sample bytes without importing server-only storage modules,
 * so `npm run db:seed-demo` works from plain Node/tsx.
 */
export async function ensureDemoObjectStored(
  storageKey: string,
  body: Buffer,
): Promise<void> {
  const driver = process.env.STORAGE_DRIVER?.trim() || "local";

  if (driver === "s3") {
    const { S3Client, HeadObjectCommand, PutObjectCommand } = await import(
      "@aws-sdk/client-s3"
    );
    const bucket = process.env.S3_BUCKET?.trim();
    const region = process.env.S3_REGION?.trim();
    const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
    if (!bucket || !region || !accessKeyId || !secretAccessKey) {
      throw new Error(
        "S3 demo seed requires S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY.",
      );
    }

    const client = new S3Client({
      region,
      endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
      forcePathStyle: Boolean(process.env.S3_ENDPOINT?.trim()),
      credentials: { accessKeyId, secretAccessKey },
    });

    try {
      await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: storageKey }),
      );
      return;
    } catch {
      // missing — put below
    }

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: body,
        ContentType: "text/plain",
      }),
    );
    return;
  }

  const root = process.env.STORAGE_LOCAL_PATH?.trim() || ".uploads";
  const base = path.join(/*turbopackIgnore: true*/ process.cwd(), root);
  const fullPath = path.join(/*turbopackIgnore: true*/ base, storageKey);
  try {
    await access(fullPath);
    return;
  } catch {
    // missing
  }
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, body);
}

export async function demoObjectExists(storageKey: string): Promise<boolean> {
  const driver = process.env.STORAGE_DRIVER?.trim() || "local";
  if (driver === "s3") {
    try {
      const { S3Client, HeadObjectCommand } = await import("@aws-sdk/client-s3");
      const bucket = process.env.S3_BUCKET?.trim();
      const region = process.env.S3_REGION?.trim();
      const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
      const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
      if (!bucket || !region || !accessKeyId || !secretAccessKey) {
        return false;
      }
      const client = new S3Client({
        region,
        endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
        forcePathStyle: Boolean(process.env.S3_ENDPOINT?.trim()),
        credentials: { accessKeyId, secretAccessKey },
      });
      await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: storageKey }),
      );
      return true;
    } catch {
      return false;
    }
  }

  const root = process.env.STORAGE_LOCAL_PATH?.trim() || ".uploads";
  const base = path.join(/*turbopackIgnore: true*/ process.cwd(), root);
  try {
    await access(path.join(/*turbopackIgnore: true*/ base, storageKey));
    return true;
  } catch {
    return false;
  }
}

import "server-only";

import { after } from "next/server";

import { getServerEnv } from "@/lib/env/server";
import { notFound, quotaExceeded, validationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assertUserIdWritable } from "@/server/auth/demo-guard";
import { assertAllowedUpload } from "@/server/documents/validation";
import { processDocumentIngestion } from "@/server/ingestion/pipeline";
import { createStorageKey, getStorage, sha256 } from "@/server/storage";

function serializeDocument(document: {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  status: string;
  collectionId: string | null;
  pageCount: number | null;
  chunkCount: number | null;
  failureCode: string | null;
  failureMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
  processedAt: Date | null;
}) {
  return {
    id: document.id,
    title: document.title,
    originalFilename: document.originalFilename,
    mimeType: document.mimeType,
    byteSize: document.byteSize,
    status: document.status,
    collectionId: document.collectionId,
    pageCount: document.pageCount,
    chunkCount: document.chunkCount,
    failureCode: document.failureCode,
    failureMessage: document.failureMessage,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    processedAt: document.processedAt?.toISOString() ?? null,
  };
}

async function assertQuotas(userId: string, incomingBytes: number) {
  const env = getServerEnv();
  const [count, aggregates] = await Promise.all([
    prisma.document.count({ where: { userId } }),
    prisma.document.aggregate({
      where: { userId },
      _sum: { byteSize: true },
    }),
  ]);

  if (count >= env.MAX_DOCUMENTS_PER_USER) {
    throw quotaExceeded(
      `Document limit reached (${env.MAX_DOCUMENTS_PER_USER} files per user).`,
    );
  }

  const used = aggregates._sum.byteSize ?? 0;
  if (used + incomingBytes > env.MAX_STORAGE_BYTES_PER_USER) {
    throw quotaExceeded(
      "Storage quota exceeded. Delete documents or upload a smaller file.",
    );
  }
}

export async function uploadDocument(input: {
  userId: string;
  file: File;
  collectionId?: string | null;
}) {
  await assertUserIdWritable(input.userId);
  const env = getServerEnv();
  const buffer = Buffer.from(await input.file.arrayBuffer());

  const validated = assertAllowedUpload({
    filename: input.file.name,
    byteSize: buffer.byteLength,
    maxUploadBytes: env.MAX_UPLOAD_BYTES,
    buffer,
    clientMime: input.file.type,
  });

  await assertQuotas(input.userId, buffer.byteLength);

  if (input.collectionId) {
    const collection = await prisma.collection.findFirst({
      where: { id: input.collectionId, userId: input.userId },
      select: { id: true },
    });
    if (!collection) {
      throw notFound("Collection not found.");
    }
  }

  const storageKey = createStorageKey(input.userId, validated.extension);
  const storage = getStorage();
  await storage.putObject({
    key: storageKey,
    body: buffer,
    contentType: validated.mimeType,
  });

  let document;
  try {
    document = await prisma.document.create({
      data: {
        userId: input.userId,
        collectionId: input.collectionId ?? null,
        title: validated.originalFilename,
        originalFilename: validated.originalFilename,
        mimeType: validated.mimeType,
        byteSize: buffer.byteLength,
        storageKey,
        checksumSha256: sha256(buffer),
        status: "processing",
      },
    });
  } catch (error) {
    await storage.deleteObject(storageKey).catch(() => undefined);
    throw error;
  }

  // after() continues work after the response — not a durable job queue.
  after(() =>
    processDocumentIngestion({
      documentId: document.id,
      userId: input.userId,
    }),
  );

  return serializeDocument(document);
}

export async function retryDocumentProcessing(userId: string, documentId: string) {
  await assertUserIdWritable(userId);
  // Atomic claim: only one concurrent retry can move failed → processing.
  const claimed = await prisma.document.updateMany({
    where: { id: documentId, userId, status: "failed" },
    data: {
      status: "processing",
      failureCode: null,
      failureMessage: null,
    },
  });

  if (claimed.count === 0) {
    const existing = await prisma.document.findFirst({
      where: { id: documentId, userId },
      select: { id: true, status: true },
    });
    if (!existing) {
      throw notFound();
    }
    throw validationError("Only failed documents can be retried.");
  }

  after(() =>
    processDocumentIngestion({
      documentId,
      userId,
    }),
  );

  const refreshed = await prisma.document.findFirstOrThrow({
    where: { id: documentId, userId },
  });
  return serializeDocument(refreshed);
}

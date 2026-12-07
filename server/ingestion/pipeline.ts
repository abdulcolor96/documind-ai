import "server-only";

import path from "node:path";

import { AppError } from "@/lib/errors";
import { getServerEnv } from "@/lib/env/server";
import { prisma } from "@/lib/prisma";
import { createEmbeddingProvider } from "@/server/embeddings/provider";
import {
  markDocumentFailed,
  replaceDocumentChunks,
} from "@/server/embeddings/persist";
import { chunkSegments } from "@/server/ingestion/chunking";
import { extractDocumentText } from "@/server/ingestion/extract";
import { getExtension } from "@/server/documents/validation";
import { getStorage } from "@/server/storage";

const BATCH_SIZE = 32;

function failureFromError(error: unknown): {
  code: string;
  message: string;
} {
  if (error instanceof AppError) {
    return { code: error.code, message: error.message };
  }
  return {
    code: "INGESTION_FAILED",
    message: "Document processing failed unexpectedly.",
  };
}

/**
 * Runs extract → chunk → embed → persist for one owned document.
 * Safe to retry: existing chunks are deleted before insert.
 * Invoked via Next.js `after()` — not a durable job queue.
 */
export async function processDocumentIngestion(input: {
  documentId: string;
  userId: string;
}) {
  const env = getServerEnv();
  const storage = getStorage();

  const document = await prisma.document.findFirst({
    where: {
      id: input.documentId,
      userId: input.userId,
    },
  });

  if (!document) {
    return;
  }

  try {
    await prisma.document.updateMany({
      where: { id: document.id, userId: input.userId },
      data: {
        status: "processing",
        failureCode: null,
        failureMessage: null,
      },
    });

    const buffer = await storage.getObject(document.storageKey);
    const extension =
      getExtension(document.originalFilename) ??
      (path.extname(document.storageKey).toLowerCase() as
        | ".pdf"
        | ".docx"
        | ".txt"
        | null);

    if (!extension || ![".pdf", ".docx", ".txt"].includes(extension)) {
      throw new AppError(
        "INGESTION_FAILED",
        "Unsupported document type for extraction.",
        422,
      );
    }

    const extracted = await extractDocumentText(extension, buffer);
    const chunks = chunkSegments(extracted.segments, {
      chunkSizeTokens: env.CHUNK_SIZE_TOKENS,
      chunkOverlapTokens: env.CHUNK_OVERLAP_TOKENS,
    });

    if (chunks.length === 0) {
      throw new AppError(
        "INGESTION_FAILED",
        "No usable text chunks were produced.",
        422,
      );
    }

    const embedder = createEmbeddingProvider();
    const embeddings: number[][] = [];

    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);
      const vectors = await embedder.embedTexts(batch.map((chunk) => chunk.content));
      embeddings.push(...vectors);
    }

    await replaceDocumentChunks({
      documentId: document.id,
      userId: input.userId,
      chunks,
      embeddings,
      expectedDimensions: embedder.dimensions,
    });

    await prisma.document.updateMany({
      where: { id: document.id, userId: input.userId },
      data: {
        pageCount: extracted.pageCount,
      },
    });
  } catch (error) {
    const failure = failureFromError(error);
    await markDocumentFailed({
      documentId: input.documentId,
      userId: input.userId,
      failureCode: failure.code,
      failureMessage: failure.message,
    });
  }
}

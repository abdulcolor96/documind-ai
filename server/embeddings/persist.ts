import "server-only";

import { Prisma } from "@prisma/client";

import { prisma } from "@/lib/prisma";
import type { TextChunk } from "@/server/ingestion/chunking";

function toVectorLiteral(embedding: number[]) {
  // Numbers only — safe for vector literal construction.
  if (
    embedding.some((value) => typeof value !== "number" || !Number.isFinite(value))
  ) {
    throw new Error("Embedding contains non-finite values.");
  }
  return `[${embedding.join(",")}]`;
}

export async function replaceDocumentChunks(input: {
  documentId: string;
  userId: string;
  chunks: TextChunk[];
  embeddings: number[][];
  expectedDimensions: number;
}) {
  if (input.chunks.length !== input.embeddings.length) {
    throw new Error("Chunk and embedding counts must match.");
  }

  for (const embedding of input.embeddings) {
    if (embedding.length !== input.expectedDimensions) {
      throw new Error(
        `Expected embedding length ${input.expectedDimensions}, got ${embedding.length}.`,
      );
    }
  }

  await prisma.$transaction(async (tx) => {
    await tx.documentChunk.deleteMany({
      where: {
        documentId: input.documentId,
        userId: input.userId,
      },
    });

    for (let i = 0; i < input.chunks.length; i += 1) {
      const chunk = input.chunks[i]!;
      const embedding = input.embeddings[i]!;

      const created = await tx.documentChunk.create({
        data: {
          documentId: input.documentId,
          userId: input.userId,
          chunkIndex: chunk.chunkIndex,
          content: chunk.content,
          tokenCount: chunk.tokenCount,
          pageNumber: chunk.pageNumber,
          sectionTitle: chunk.sectionTitle,
          charStart: chunk.charStart,
          charEnd: chunk.charEnd,
        },
        select: { id: true },
      });

      const vector = toVectorLiteral(embedding);
      await tx.$executeRaw(
        Prisma.sql`
          UPDATE "DocumentChunk"
          SET "embedding" = ${vector}::vector
          WHERE "id" = ${created.id}
            AND "userId" = ${input.userId}
            AND "documentId" = ${input.documentId}
        `,
      );
    }

    await tx.document.updateMany({
      where: {
        id: input.documentId,
        userId: input.userId,
      },
      data: {
        status: "ready",
        chunkCount: input.chunks.length,
        failureCode: null,
        failureMessage: null,
        processedAt: new Date(),
      },
    });
  });
}

export async function markDocumentFailed(input: {
  documentId: string;
  userId: string;
  failureCode: string;
  failureMessage: string;
}) {
  await prisma.document.updateMany({
    where: {
      id: input.documentId,
      userId: input.userId,
    },
    data: {
      status: "failed",
      failureCode: input.failureCode,
      failureMessage: input.failureMessage.slice(0, 500),
      processedAt: new Date(),
    },
  });
}

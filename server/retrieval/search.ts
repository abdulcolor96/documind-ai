import "server-only";

import { Prisma } from "@prisma/client";

import { getServerEnv } from "@/lib/env/server";
import { prisma } from "@/lib/prisma";
import { countTokens } from "@/server/ingestion/chunking";
import { createEmbeddingProvider } from "@/server/embeddings/provider";

export type RetrievedChunk = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  content: string;
  pageNumber: number | null;
  sectionTitle: string | null;
  chunkIndex: number;
  score: number;
  rank: number;
  excerpt: string;
};

type RawHit = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  content: string;
  pageNumber: number | null;
  sectionTitle: string | null;
  chunkIndex: number;
  score: number;
};

function toVectorLiteral(embedding: number[]) {
  if (
    embedding.some((value) => typeof value !== "number" || !Number.isFinite(value))
  ) {
    throw new Error("Query embedding contains non-finite values.");
  }
  return `[${embedding.join(",")}]`;
}

function makeExcerpt(content: string, max = 220) {
  const normalized = content.replace(/\s+/g, " ").trim();
  if (normalized.length <= max) return normalized;
  return `${normalized.slice(0, max - 1)}…`;
}

/**
 * Embed the question and retrieve owned chunks in-scope.
 * Similarity is computed as `1 - cosine_distance` before applying the threshold.
 */
export async function retrieveRelevantChunks(input: {
  userId: string;
  documentIds: string[];
  question: string;
  contextTokenBudget?: number;
}): Promise<RetrievedChunk[]> {
  if (input.documentIds.length === 0) {
    return [];
  }

  const env = getServerEnv();
  const embedder = createEmbeddingProvider();
  const [queryEmbedding] = await embedder.embedTexts([input.question]);
  if (!queryEmbedding) {
    return [];
  }

  const vector = toVectorLiteral(queryEmbedding);
  const topK = env.RETRIEVAL_TOP_K;
  const minScore = env.RETRIEVAL_MIN_SCORE;

  const hits = await prisma.$queryRaw<RawHit[]>(Prisma.sql`
    SELECT
      c."id" AS "chunkId",
      c."documentId" AS "documentId",
      d."title" AS "documentTitle",
      c."content" AS "content",
      c."pageNumber" AS "pageNumber",
      c."sectionTitle" AS "sectionTitle",
      c."chunkIndex" AS "chunkIndex",
      (1 - (c."embedding" <=> ${vector}::vector))::double precision AS "score"
    FROM "DocumentChunk" c
    INNER JOIN "Document" d
      ON d."id" = c."documentId"
     AND d."userId" = c."userId"
    WHERE c."userId" = ${input.userId}
      AND c."documentId" IN (${Prisma.join(input.documentIds)})
      AND c."embedding" IS NOT NULL
      AND (1 - (c."embedding" <=> ${vector}::vector)) >= ${minScore}
    ORDER BY c."embedding" <=> ${vector}::vector ASC
    LIMIT ${topK}
  `);

  const budget = input.contextTokenBudget ?? 3000;
  const selected: RetrievedChunk[] = [];
  const seen = new Set<string>();
  let usedTokens = 0;

  for (const hit of hits) {
    if (seen.has(hit.chunkId)) continue;
    seen.add(hit.chunkId);

    const tokens = countTokens(hit.content);
    if (selected.length > 0 && usedTokens + tokens > budget) {
      continue;
    }

    selected.push({
      chunkId: hit.chunkId,
      documentId: hit.documentId,
      documentTitle: hit.documentTitle,
      content: hit.content,
      pageNumber: hit.pageNumber,
      sectionTitle: hit.sectionTitle,
      chunkIndex: hit.chunkIndex,
      score: Number(hit.score),
      rank: selected.length + 1,
      excerpt: makeExcerpt(hit.content),
    });
    usedTokens += tokens;
  }

  return selected;
}

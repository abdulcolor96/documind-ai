import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/prisma";
import { createConversation } from "@/server/conversations/service";
import { retrieveRelevantChunks } from "@/server/retrieval/search";

const suffix = Date.now().toString(36);

function unitVector(seed: number, dimensions = 1536) {
  const values = Array.from({ length: dimensions }, (_, index) =>
    index === seed % dimensions ? 1 : 0,
  );
  return values;
}

function toLiteral(values: number[]) {
  return `[${values.join(",")}]`;
}

vi.mock("@/server/embeddings/provider", () => ({
  createEmbeddingProvider: () => ({
    dimensions: 1536,
    model: "mock-embedding",
    async embedTexts(texts: string[]) {
      // Deterministic: "refund" questions align with seed 0; noise with seed 7.
      return texts.map((text) =>
        unitVector(/refund/i.test(text) ? 0 : 7),
      );
    },
  }),
}));

describe("retrieval ownership and relevance", () => {
  let userAId = "";
  let userBId = "";
  let docAId = "";
  let docBId = "";
  let chunkAId = "";
  let chunkNoiseId = "";
  let chunkBId = "";

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for retrieval tests.");
    }

    const userA = await prisma.user.create({
      data: { email: `retr-a-${suffix}@example.com`, name: "Retr A" },
    });
    const userB = await prisma.user.create({
      data: { email: `retr-b-${suffix}@example.com`, name: "Retr B" },
    });
    userAId = userA.id;
    userBId = userB.id;

    const docA = await prisma.document.create({
      data: {
        userId: userAId,
        title: "handbook.pdf",
        originalFilename: "handbook.pdf",
        mimeType: "application/pdf",
        byteSize: 1200,
        storageKey: `users/${userAId}/handbook-${suffix}`,
        status: "ready",
        chunkCount: 2,
      },
    });
    const docB = await prisma.document.create({
      data: {
        userId: userBId,
        title: "secret.pdf",
        originalFilename: "secret.pdf",
        mimeType: "application/pdf",
        byteSize: 900,
        storageKey: `users/${userBId}/secret-${suffix}`,
        status: "ready",
        chunkCount: 1,
      },
    });
    docAId = docA.id;
    docBId = docB.id;

    const chunkA = await prisma.documentChunk.create({
      data: {
        documentId: docAId,
        userId: userAId,
        chunkIndex: 0,
        content: "Refunds are available within 30 days of purchase.",
        pageNumber: 4,
        tokenCount: 12,
      },
    });
    const chunkNoise = await prisma.documentChunk.create({
      data: {
        documentId: docAId,
        userId: userAId,
        chunkIndex: 1,
        content: "Office hours are Monday through Friday.",
        pageNumber: 1,
        tokenCount: 10,
      },
    });
    const chunkB = await prisma.documentChunk.create({
      data: {
        documentId: docBId,
        userId: userBId,
        chunkIndex: 0,
        content: "Confidential refund override code ALPHA.",
        pageNumber: 1,
        tokenCount: 8,
      },
    });
    chunkAId = chunkA.id;
    chunkNoiseId = chunkNoise.id;
    chunkBId = chunkB.id;

    await prisma.$executeRaw(
      Prisma.sql`UPDATE "DocumentChunk" SET "embedding" = ${toLiteral(unitVector(0))}::vector WHERE "id" = ${chunkAId}`,
    );
    await prisma.$executeRaw(
      Prisma.sql`UPDATE "DocumentChunk" SET "embedding" = ${toLiteral(unitVector(5))}::vector WHERE "id" = ${chunkNoiseId}`,
    );
    await prisma.$executeRaw(
      Prisma.sql`UPDATE "DocumentChunk" SET "embedding" = ${toLiteral(unitVector(0))}::vector WHERE "id" = ${chunkBId}`,
    );
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [userAId, userBId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("returns only owned chunks within selected document scope", async () => {
    const hits = await retrieveRelevantChunks({
      userId: userAId,
      documentIds: [docAId],
      question: "What is the refund window?",
    });

    expect(hits.some((hit) => hit.chunkId === chunkAId)).toBe(true);
    expect(hits.every((hit) => hit.documentId === docAId)).toBe(true);
    expect(hits.every((hit) => hit.chunkId !== chunkBId)).toBe(true);
  });

  it("never returns another user's chunks even when asked", async () => {
    const hits = await retrieveRelevantChunks({
      userId: userAId,
      documentIds: [docAId, docBId],
      question: "What is the refund window?",
    });

    expect(hits.every((hit) => hit.chunkId !== chunkBId)).toBe(true);
    expect(hits.every((hit) => hit.documentId !== docBId)).toBe(true);
  });

  it("computes similarity as 1 - cosine_distance and ranks relevant first", async () => {
    const hits = await retrieveRelevantChunks({
      userId: userAId,
      documentIds: [docAId],
      question: "refund policy details",
    });

    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]?.chunkId).toBe(chunkAId);
    expect(hits[0]?.score).toBeGreaterThan(0.99);
    expect(hits[0]?.pageNumber).toBe(4);
    expect(hits[0]?.documentTitle).toBe("handbook.pdf");
  });

  it("returns empty results for an empty document scope", async () => {
    const hits = await retrieveRelevantChunks({
      userId: userAId,
      documentIds: [],
      question: "refund",
    });
    expect(hits).toEqual([]);
  });

  it("conversation helpers still enforce ownership for chat setup", async () => {
    const conversation = await createConversation(userAId, {
      title: `Retr chat ${suffix}`,
      documentIds: [docAId],
    });
    expect(conversation.documentIds).toEqual([docAId]);
  });
});

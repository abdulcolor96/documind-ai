import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { replaceDocumentChunks } from "@/server/embeddings/persist";
import { chunkSegments } from "@/server/ingestion/chunking";
import { createLocalStorageAdapter, createStorageKey, sha256 } from "@/server/storage/local";

const suffix = Date.now().toString(36);

describe("ingestion persistence and ownership", () => {
  let userAId = "";
  let userBId = "";
  let documentAId = "";
  const storage = createLocalStorageAdapter(`.uploads-test-${suffix}`);

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for ingestion tests.");
    }

    const userA = await prisma.user.create({
      data: { email: `ingest-a-${suffix}@example.com`, name: "Ingest A" },
    });
    const userB = await prisma.user.create({
      data: { email: `ingest-b-${suffix}@example.com`, name: "Ingest B" },
    });
    userAId = userA.id;
    userBId = userB.id;

    const body = Buffer.from(
      "Refunds are available within 30 days of purchase. Keep your receipt.",
      "utf8",
    );
    const storageKey = createStorageKey(userAId, "txt");
    await storage.putObject({
      key: storageKey,
      body,
      contentType: "text/plain",
    });

    const document = await prisma.document.create({
      data: {
        userId: userAId,
        title: "policy.txt",
        originalFilename: "policy.txt",
        mimeType: "text/plain",
        byteSize: body.byteLength,
        storageKey,
        checksumSha256: sha256(body),
        status: "processing",
      },
    });
    documentAId = document.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [userAId, userBId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("persists chunks with embeddings via parameterized SQL", async () => {
    const chunks = chunkSegments(
      [
        {
          text: "Refunds are available within 30 days of purchase. Keep your receipt.",
          pageNumber: 1,
        },
      ],
      { chunkSizeTokens: 800, chunkOverlapTokens: 120 },
    );

    const embeddings = chunks.map(() =>
      Array.from({ length: 1536 }, (_, i) => (i === 0 ? 0.1 : 0)),
    );

    await replaceDocumentChunks({
      documentId: documentAId,
      userId: userAId,
      chunks,
      embeddings,
      expectedDimensions: 1536,
    });

    const saved = await prisma.documentChunk.findMany({
      where: { documentId: documentAId, userId: userAId },
      orderBy: { chunkIndex: "asc" },
    });
    expect(saved.length).toBe(chunks.length);

    const withVectors = await prisma.$queryRaw<
      Array<{ id: string; dims: number }>
    >`
      SELECT id, vector_dims(embedding) AS dims
      FROM "DocumentChunk"
      WHERE "documentId" = ${documentAId} AND "userId" = ${userAId}
    `;
    expect(withVectors[0]?.dims).toBe(1536);

    const ready = await prisma.document.findFirstOrThrow({
      where: { id: documentAId, userId: userAId },
    });
    expect(ready.status).toBe("ready");
    expect(ready.chunkCount).toBe(chunks.length);
  });

  it("is idempotent on re-ingest for the same owner", async () => {
    const chunks = chunkSegments(
      [{ text: "Updated policy text about refunds within 30 days." }],
      { chunkSizeTokens: 800, chunkOverlapTokens: 120 },
    );
    const embeddings = chunks.map(() =>
      Array.from({ length: 1536 }, (_, i) => (i === 1 ? 0.2 : 0)),
    );

    await replaceDocumentChunks({
      documentId: documentAId,
      userId: userAId,
      chunks,
      embeddings,
      expectedDimensions: 1536,
    });

    const count = await prisma.documentChunk.count({
      where: { documentId: documentAId, userId: userAId },
    });
    expect(count).toBe(chunks.length);
  });

  it("does not let user B read user A chunks through ownership filters", async () => {
    const foreign = await prisma.documentChunk.findMany({
      where: { documentId: documentAId, userId: userBId },
    });
    expect(foreign).toHaveLength(0);

    const ownedOnly = await prisma.document.findFirst({
      where: { id: documentAId, userId: userBId },
    });
    expect(ownedOnly).toBeNull();
  });

  it("blocks path traversal in local storage keys", async () => {
    await expect(
      storage.putObject({
        key: "../escape.txt",
        body: Buffer.from("nope"),
        contentType: "text/plain",
      }),
    ).rejects.toThrow(/Invalid storage key|traversal/i);
  });
});

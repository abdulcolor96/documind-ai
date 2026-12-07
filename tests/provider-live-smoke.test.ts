/**
 * Live provider smoke — real AI_PROVIDER_API_KEY calls.
 * Opt-in only: set LIVE_AI_SMOKE=1 so default `npm test` stays green without credits.
 */
import { Prisma } from "@prisma/client";
import { generateText } from "ai";
import { afterAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { createChatModel } from "@/server/chat/provider";
import { createEmbeddingProvider } from "@/server/embeddings/provider";
import { processDocumentIngestion } from "@/server/ingestion/pipeline";
import { retrieveRelevantChunks } from "@/server/retrieval/search";
import { createStorageKey, getStorage } from "@/server/storage";

const enabled =
  process.env.LIVE_AI_SMOKE === "1" &&
  Boolean(process.env.AI_PROVIDER_API_KEY?.trim());
const suffix = Date.now().toString(36);

describe.runIf(enabled)("live AI provider + ingestion smoke", () => {
  let userId = "";
  let storageKey = "";

  afterAll(async () => {
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    if (storageKey) {
      try {
        await getStorage().deleteObject(storageKey);
      } catch {
        // best-effort cleanup
      }
    }
    await prisma.$disconnect();
  });

  it(
    "embeds, chats, ingests a document to ready, and retrieves a real chunk",
    async () => {
      const embedder = createEmbeddingProvider();
      const [vector] = await embedder.embedTexts([
        "Refunds are available within 30 days of purchase.",
      ]);
      expect(vector).toHaveLength(embedder.dimensions);
      expect(vector.every(Number.isFinite)).toBe(true);

      const { model, modelId } = createChatModel();
      expect(modelId).toBeTruthy();
      const chat = await generateText({
        model,
        prompt: "Reply with exactly the word PONG and nothing else.",
      });
      expect(chat.text.trim()).toMatch(/pong/i);

      const user = await prisma.user.create({
        data: {
          email: `phase4-live-${suffix}@example.com`,
          name: "Phase4 Live",
        },
      });
      userId = user.id;

      const body = Buffer.from(
        [
          "DocuMind Phase 4 live smoke document.",
          "Refunds are available within 30 days of purchase.",
          "Support email is support@example.com.",
        ].join("\n"),
        "utf8",
      );

      storageKey = createStorageKey(user.id, `live-${suffix}.txt`);
      await getStorage().putObject({
        key: storageKey,
        body,
        contentType: "text/plain",
      });

      const document = await prisma.document.create({
        data: {
          userId: user.id,
          title: `live-${suffix}.txt`,
          originalFilename: `live-${suffix}.txt`,
          mimeType: "text/plain",
          byteSize: body.byteLength,
          storageKey,
          status: "uploaded",
        },
      });

      await processDocumentIngestion({
        documentId: document.id,
        userId: user.id,
      });

      const ready = await prisma.document.findFirst({
        where: { id: document.id, userId: user.id },
      });
      expect(ready?.status).toBe("ready");
      expect(ready?.chunkCount ?? 0).toBeGreaterThan(0);

      const embedded = await prisma.$queryRaw<Array<{ count: bigint }>>(
        Prisma.sql`
          SELECT COUNT(*)::bigint AS count
          FROM "DocumentChunk"
          WHERE "documentId" = ${document.id}
            AND "userId" = ${user.id}
            AND "embedding" IS NOT NULL
        `,
      );
      expect(Number(embedded[0]?.count ?? 0)).toBeGreaterThan(0);

      const hits = await retrieveRelevantChunks({
        userId: user.id,
        documentIds: [document.id],
        question: "What is the refund window?",
      });
      expect(hits.length).toBeGreaterThan(0);
      expect(hits.every((hit) => hit.documentId === document.id)).toBe(true);
      expect(hits[0]?.score ?? 0).toBeGreaterThan(0);
    },
    120_000,
  );
});

describe.runIf(!enabled)("live AI provider smoke (opt-in)", () => {
  it("is skipped unless LIVE_AI_SMOKE=1 and AI_PROVIDER_API_KEY are set", () => {
    expect(enabled).toBe(false);
  });
});

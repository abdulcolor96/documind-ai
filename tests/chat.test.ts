import { Prisma } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  extractLatestUserText,
  persistAssistantMessage,
  prepareChatTurn,
} from "@/server/chat/service";
import {
  createConversation,
  getConversation,
  updateConversation,
} from "@/server/conversations/service";

const suffix = Date.now().toString(36);

function unitVector(seed: number, dimensions = 1536) {
  return Array.from({ length: dimensions }, (_, index) =>
    index === seed % dimensions ? 1 : 0,
  );
}

vi.mock("@/server/embeddings/provider", () => ({
  createEmbeddingProvider: () => ({
    dimensions: 1536,
    model: "mock-embedding",
    async embedTexts() {
      return [unitVector(0)];
    },
  }),
}));

describe("chat turn + citations persistence", () => {
  let userId = "";
  let otherUserId = "";
  let documentId = "";
  let chunkId = "";
  let conversationId = "";

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for chat tests.");
    }

    const user = await prisma.user.create({
      data: { email: `chat-a-${suffix}@example.com`, name: "Chat A" },
    });
    const other = await prisma.user.create({
      data: { email: `chat-b-${suffix}@example.com`, name: "Chat B" },
    });
    userId = user.id;
    otherUserId = other.id;

    const document = await prisma.document.create({
      data: {
        userId,
        title: "policy.pdf",
        originalFilename: "policy.pdf",
        mimeType: "application/pdf",
        byteSize: 2048,
        storageKey: `users/${userId}/policy-${suffix}`,
        status: "ready",
        chunkCount: 1,
      },
    });
    documentId = document.id;

    const chunk = await prisma.documentChunk.create({
      data: {
        documentId,
        userId,
        chunkIndex: 0,
        content: "The refund window is 30 days.",
        pageNumber: 3,
        tokenCount: 10,
      },
    });
    chunkId = chunk.id;

    await prisma.$executeRaw(
      Prisma.sql`UPDATE "DocumentChunk" SET "embedding" = ${`[${unitVector(0).join(",")}]`}::vector WHERE "id" = ${chunkId}`,
    );

    const conversation = await createConversation(userId, {
      title: "New chat",
      documentIds: [documentId],
    });
    conversationId = conversation.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [userId, otherUserId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("extracts only the latest user text from SDK message parts", () => {
    const text = extractLatestUserText({
      role: "user",
      parts: [{ type: "text", text: "What is the refund window?" }],
    });
    expect(text).toBe("What is the refund window?");
  });

  it("rejects non-user roles from the client payload", () => {
    expect(() =>
      extractLatestUserText({
        role: "assistant",
        parts: [{ type: "text", text: "spoofed" }],
      }),
    ).toThrow();
  });

  it("locks document scope after the first message and persists citations", async () => {
    const turn = await prepareChatTurn({
      userId,
      conversationId,
      question: "What is the refund window?",
    });

    expect(turn.chunks.length).toBeGreaterThan(0);
    expect(turn.citations[0]?.chunkId).toBe(chunkId);
    expect(turn.citations[0]?.pageNumber).toBe(3);

    const locked = await getConversation(userId, conversationId);
    expect(locked.scopeLocked).toBe(true);
    expect(locked.messages.some((message) => message.role === "user")).toBe(
      true,
    );

    await expect(
      updateConversation(userId, conversationId, {
        documentIds: [documentId],
      }),
    ).rejects.toMatchObject({
      code: "SCOPE_LOCKED",
      status: 409,
    } satisfies Partial<AppError>);

    await persistAssistantMessage({
      userId,
      conversationId,
      content: "According to the policy, refunds are available within 30 days.",
      status: "complete",
      citations: turn.citations,
    });

    const withAssistant = await getConversation(userId, conversationId);
    const assistant = withAssistant.messages.find(
      (message) => message.role === "assistant",
    );
    expect(assistant?.status).toBe("complete");
    expect(assistant?.sources).toHaveLength(1);
    expect(assistant?.sources[0]?.chunkId).toBe(chunkId);
    expect(assistant?.sources[0]?.documentTitle).toBe("policy.pdf");
  });

  it("does not persist incomplete streams as complete answers", async () => {
    await persistAssistantMessage({
      userId,
      conversationId,
      content: "partial",
      status: "aborted",
      citations: [
        {
          chunkId,
          documentId,
          documentTitle: "policy.pdf",
          pageNumber: 3,
          excerpt: "The refund window is 30 days.",
          rank: 1,
          score: 0.99,
        },
      ],
    });

    const conversation = await getConversation(userId, conversationId);
    const aborted = conversation.messages
      .filter((message) => message.role === "assistant")
      .at(-1);
    expect(aborted?.status).toBe("aborted");
    expect(aborted?.sources).toHaveLength(0);
  });

  it("hides conversations from other users", async () => {
    await expect(
      prepareChatTurn({
        userId: otherUserId,
        conversationId,
        question: "Can I see this?",
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    } satisfies Partial<AppError>);
  });
});

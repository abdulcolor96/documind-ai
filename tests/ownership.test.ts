import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import {
  createCollection,
  deleteCollection,
  updateCollection,
} from "@/server/collections/service";
import {
  createConversation,
  deleteConversation,
  getConversation,
  updateConversation,
} from "@/server/conversations/service";
import {
  deleteDocument,
  getDocument,
  updateDocument,
} from "@/server/documents/service";

const suffix = Date.now().toString(36);

describe("ownership boundaries", () => {
  let userAId = "";
  let userBId = "";
  let collectionAId = "";
  let documentAId = "";
  let conversationAId = "";

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for ownership tests.");
    }

    const userA = await prisma.user.create({
      data: {
        email: `owner-a-${suffix}@example.com`,
        name: "Owner A",
      },
    });
    const userB = await prisma.user.create({
      data: {
        email: `owner-b-${suffix}@example.com`,
        name: "Owner B",
      },
    });
    userAId = userA.id;
    userBId = userB.id;

    const collection = await createCollection(userAId, {
      name: `Contracts ${suffix}`,
      description: "Owned by A",
    });
    collectionAId = collection.id;

    const document = await prisma.document.create({
      data: {
        userId: userAId,
        collectionId: collectionAId,
        title: "handbook.pdf",
        originalFilename: "handbook.pdf",
        mimeType: "application/pdf",
        byteSize: 1024,
        storageKey: `users/${userAId}/test-${suffix}`,
        status: "ready",
      },
    });
    documentAId = document.id;

    const conversation = await createConversation(userAId, {
      title: `Chat ${suffix}`,
      documentIds: [documentAId],
    });
    conversationAId = conversation.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [userAId, userBId].filter(Boolean) } },
    });
    await prisma.$disconnect();
  });

  it("lets the owner read their collection, document, and conversation", async () => {
    const document = await getDocument(userAId, documentAId);
    expect(document.id).toBe(documentAId);

    const conversation = await getConversation(userAId, conversationAId);
    expect(conversation.documentIds).toEqual([documentAId]);
  });

  it("hides User A resources from User B with NOT_FOUND", async () => {
    await expect(getDocument(userBId, documentAId)).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    } satisfies Partial<AppError>);

    await expect(
      updateDocument(userBId, documentAId, { title: "hijacked" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(deleteDocument(userBId, documentAId)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    await expect(
      updateCollection(userBId, collectionAId, { name: "stolen" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(deleteCollection(userBId, collectionAId)).rejects.toMatchObject(
      {
        code: "NOT_FOUND",
      },
    );

    await expect(getConversation(userBId, conversationAId)).rejects.toMatchObject(
      {
        code: "NOT_FOUND",
      },
    );

    await expect(
      updateConversation(userBId, conversationAId, { title: "nope" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      deleteConversation(userBId, conversationAId),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects attaching another user's document to a conversation", async () => {
    await expect(
      createConversation(userBId, {
        title: "Cross user",
        documentIds: [documentAId],
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects moving a document into another user's collection", async () => {
    const foreignCollection = await createCollection(userBId, {
      name: `Foreign ${suffix}`,
    });

    await expect(
      updateDocument(userAId, documentAId, {
        collectionId: foreignCollection.id,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("does not expose storage keys on successful delete", async () => {
    const disposable = await prisma.document.create({
      data: {
        userId: userAId,
        title: "temp.txt",
        originalFilename: "temp.txt",
        mimeType: "text/plain",
        byteSize: 4,
        storageKey: `users/${userAId}/temp-delete-${suffix}`,
        status: "ready",
      },
    });

    // Skip object delete by using a key that local storage can no-op delete.
    const { getStorage } = await import("@/server/storage");
    await getStorage()
      .putObject({
        key: disposable.storageKey,
        body: Buffer.from("temp"),
        contentType: "text/plain",
      })
      .catch(() => undefined);

    const result = await deleteDocument(userAId, disposable.id);
    expect(result).toEqual({ ok: true });
    expect(result).not.toHaveProperty("storageKey");
  });

  it("locks document scope after the first message", async () => {
    await prisma.message.create({
      data: {
        conversationId: conversationAId,
        userId: userAId,
        role: "user",
        content: "What is the refund window?",
      },
    });

    await expect(
      updateConversation(userAId, conversationAId, {
        documentIds: [],
      }),
    ).rejects.toMatchObject({ code: "SCOPE_LOCKED" });
  });
});

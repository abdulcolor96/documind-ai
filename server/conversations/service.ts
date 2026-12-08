import "server-only";

import { z } from "zod";

import { notFound, scopeLocked, validationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assertUserIdWritable } from "@/server/auth/demo-guard";

const createSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  documentIds: z.array(z.string().min(1)).default([]),
});

const updateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  documentIds: z.array(z.string().min(1)).optional(),
});

async function assertOwnedDocuments(userId: string, documentIds: string[]) {
  if (documentIds.length === 0) {
    return;
  }

  const owned = await prisma.document.findMany({
    where: {
      userId,
      id: { in: documentIds },
    },
    select: { id: true },
  });

  if (owned.length !== new Set(documentIds).size) {
    // Same response whether missing or owned by someone else.
    throw notFound("One or more documents were not found.");
  }
}

export async function listConversations(userId: string) {
  const conversations = await prisma.conversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      documents: { select: { documentId: true } },
      _count: { select: { messages: true } },
    },
  });

  return conversations.map((conversation) => ({
    id: conversation.id,
    title: conversation.title,
    updatedAt: conversation.updatedAt.toISOString(),
    scopeLocked: conversation.scopeLockedAt != null,
    documentCount: conversation.documents.length,
    messageCount: conversation._count.messages,
  }));
}

export async function createConversation(
  userId: string,
  input: z.infer<typeof createSchema>,
) {
  await assertUserIdWritable(userId);
  const data = createSchema.parse(input);
  await assertOwnedDocuments(userId, data.documentIds);

  const conversation = await prisma.conversation.create({
    data: {
      userId,
      title: data.title ?? "New chat",
      documents: {
        create: data.documentIds.map((documentId) => ({ documentId })),
      },
    },
    include: {
      documents: { select: { documentId: true } },
    },
  });

  return {
    id: conversation.id,
    title: conversation.title,
    documentIds: conversation.documents.map((row) => row.documentId),
    scopeLocked: false,
    createdAt: conversation.createdAt.toISOString(),
  };
}

export async function getConversation(userId: string, id: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id, userId },
    include: {
      documents: { select: { documentId: true } },
      messages: {
        orderBy: { createdAt: "asc" },
        include: {
          sources: {
            orderBy: { rank: "asc" },
          },
        },
      },
    },
  });

  if (!conversation) {
    throw notFound();
  }

  return {
    id: conversation.id,
    title: conversation.title,
    documentIds: conversation.documents.map((row) => row.documentId),
    scopeLocked: conversation.scopeLockedAt != null,
    messages: conversation.messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      status: message.status,
      createdAt: message.createdAt.toISOString(),
      sources: message.sources.map((source) => ({
        id: source.id,
        documentId: source.documentId,
        documentTitle: source.documentTitle,
        chunkId: source.chunkId,
        pageNumber: source.pageNumber,
        excerpt: source.excerpt,
        rank: source.rank,
        score: source.score,
      })),
    })),
  };
}

export async function updateConversation(
  userId: string,
  id: string,
  input: z.infer<typeof updateSchema>,
) {
  await assertUserIdWritable(userId);
  const data = updateSchema.parse(input);
  if (data.title === undefined && data.documentIds === undefined) {
    throw validationError("No fields to update.");
  }

  const existing = await prisma.conversation.findFirst({
    where: { id, userId },
    include: {
      _count: { select: { messages: true } },
    },
  });
  if (!existing) {
    throw notFound();
  }

  if (data.documentIds !== undefined) {
    const locked =
      existing.scopeLockedAt != null || existing._count.messages > 0;
    if (locked) {
      throw scopeLocked(
        "Document scope is locked after the first message. Create a new conversation to change documents.",
      );
    }
    await assertOwnedDocuments(userId, data.documentIds);
  }

  const conversation = await prisma.$transaction(async (tx) => {
    if (data.documentIds !== undefined) {
      await tx.conversationDocument.deleteMany({
        where: { conversationId: id },
      });
      if (data.documentIds.length > 0) {
        await tx.conversationDocument.createMany({
          data: data.documentIds.map((documentId) => ({
            conversationId: id,
            documentId,
          })),
        });
      }
    }

    return tx.conversation.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
      },
      include: {
        documents: { select: { documentId: true } },
      },
    });
  });

  return {
    id: conversation.id,
    title: conversation.title,
    documentIds: conversation.documents.map((row) => row.documentId),
    scopeLocked: conversation.scopeLockedAt != null,
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

export async function deleteConversation(userId: string, id: string) {
  await assertUserIdWritable(userId);
  const existing = await prisma.conversation.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!existing) {
    throw notFound();
  }

  await prisma.conversation.delete({ where: { id } });
  return { ok: true as const };
}

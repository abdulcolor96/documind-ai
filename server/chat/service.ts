import "server-only";

import { z } from "zod";

import { notFound, validationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assertUserIdWritable } from "@/server/auth/demo-guard";
import type { CitationDto } from "@/server/chat/citations";
import { citationsFromChunks } from "@/server/chat/citations";
import {
  retrieveRelevantChunks,
  type RetrievedChunk,
} from "@/server/retrieval/search";

const MAX_QUESTION_CHARS = 4_000;

const userMessageSchema = z.object({
  role: z.literal("user"),
  id: z.string().optional(),
  parts: z
    .array(
      z
        .object({
          type: z.string(),
          text: z.string().optional(),
        })
        .passthrough(),
    )
    .optional(),
  content: z.string().optional(),
});

export function extractLatestUserText(message: unknown): string {
  const parsed = userMessageSchema.parse(message);
  const fromParts =
    parsed.parts
      ?.filter((part) => part.type === "text")
      .map((part) => part.text ?? "")
      .join("")
      .trim() ?? "";
  const text = (fromParts || parsed.content || "").trim();

  if (!text) {
    throw validationError("Message text is required.");
  }
  if (text.length > MAX_QUESTION_CHARS) {
    throw validationError(
      `Message exceeds the ${MAX_QUESTION_CHARS} character limit.`,
    );
  }
  return text;
}

function maybeTitleFromQuestion(question: string) {
  const compact = question.replace(/\s+/g, " ").trim();
  if (compact.length <= 60) return compact;
  return `${compact.slice(0, 57)}…`;
}

export type ChatTurn = {
  conversationId: string;
  question: string;
  userMessageId: string;
  history: Array<{ role: "user" | "assistant"; content: string }>;
  chunks: RetrievedChunk[];
  citations: CitationDto[];
};

/**
 * Authenticate ownership, lock scope, persist the user message, load DB history,
 * and retrieve grounded chunks. Never trusts client-supplied conversation history.
 */
export async function prepareChatTurn(input: {
  userId: string;
  conversationId: string;
  question: string;
}): Promise<ChatTurn> {
  await assertUserIdWritable(input.userId);
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: input.conversationId,
      userId: input.userId,
    },
    include: {
      documents: { select: { documentId: true } },
      _count: { select: { messages: true } },
    },
  });

  if (!conversation) {
    throw notFound("Conversation not found.");
  }

  const documentIds = conversation.documents.map((row) => row.documentId);
  if (documentIds.length === 0) {
    throw validationError(
      "Select at least one ready document before chatting.",
    );
  }

  const readyDocs = await prisma.document.findMany({
    where: {
      userId: input.userId,
      id: { in: documentIds },
      status: "ready",
    },
    select: { id: true },
  });

  if (readyDocs.length !== documentIds.length) {
    throw validationError(
      "Every document in this conversation must be ready before chatting.",
    );
  }

  const shouldLock = conversation.scopeLockedAt == null;
  const shouldRename =
    conversation._count.messages === 0 && conversation.title === "New chat";

  const userMessage = await prisma.$transaction(async (tx) => {
    const message = await tx.message.create({
      data: {
        conversationId: conversation.id,
        userId: input.userId,
        role: "user",
        content: input.question,
        status: "complete",
      },
      select: { id: true },
    });

    await tx.conversation.update({
      where: { id: conversation.id },
      data: {
        ...(shouldLock ? { scopeLockedAt: new Date() } : {}),
        ...(shouldRename
          ? { title: maybeTitleFromQuestion(input.question) }
          : {}),
        updatedAt: new Date(),
      },
    });

    return message;
  });

  // Fetch newest qualifying turns, then reverse into chronological order.
  const priorNewestFirst = await prisma.message.findMany({
    where: {
      conversationId: conversation.id,
      userId: input.userId,
      id: { not: userMessage.id },
      OR: [
        { role: "user" },
        { role: "assistant", status: "complete" },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 16,
    select: {
      role: true,
      content: true,
    },
  });

  const history = priorNewestFirst
    .reverse()
    .filter(
      (message): message is { role: "user" | "assistant"; content: string } =>
        message.role === "user" || message.role === "assistant",
    )
    .map((message) => ({
      role: message.role,
      content: message.content,
    }));

  const chunks = await retrieveRelevantChunks({
    userId: input.userId,
    documentIds,
    question: input.question,
  });

  return {
    conversationId: conversation.id,
    question: input.question,
    userMessageId: userMessage.id,
    history,
    chunks,
    citations: citationsFromChunks(chunks),
  };
}

/**
 * Re-run retrieval + generation for the latest user message without inserting
 * another user row. Used by AI SDK regenerate / retry flows.
 */
export async function prepareRegenerateTurn(input: {
  userId: string;
  conversationId: string;
}): Promise<ChatTurn> {
  await assertUserIdWritable(input.userId);
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: input.conversationId,
      userId: input.userId,
    },
    include: {
      documents: { select: { documentId: true } },
    },
  });

  if (!conversation) {
    throw notFound("Conversation not found.");
  }

  const documentIds = conversation.documents.map((row) => row.documentId);
  if (documentIds.length === 0) {
    throw validationError(
      "Select at least one ready document before chatting.",
    );
  }

  const readyDocs = await prisma.document.findMany({
    where: {
      userId: input.userId,
      id: { in: documentIds },
      status: "ready",
    },
    select: { id: true },
  });
  if (readyDocs.length !== documentIds.length) {
    throw validationError(
      "Every document in this conversation must be ready before chatting.",
    );
  }

  const lastUser = await prisma.message.findFirst({
    where: {
      conversationId: conversation.id,
      userId: input.userId,
      role: "user",
    },
    orderBy: { createdAt: "desc" },
  });
  if (!lastUser) {
    throw validationError("No user message available to regenerate.");
  }

  const priorNewestFirst = await prisma.message.findMany({
    where: {
      conversationId: conversation.id,
      userId: input.userId,
      createdAt: { lt: lastUser.createdAt },
      OR: [
        { role: "user" },
        { role: "assistant", status: "complete" },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 16,
    select: {
      role: true,
      content: true,
    },
  });

  const history = priorNewestFirst
    .reverse()
    .filter(
      (message): message is { role: "user" | "assistant"; content: string } =>
        message.role === "user" || message.role === "assistant",
    )
    .map((message) => ({
      role: message.role,
      content: message.content,
    }));

  const chunks = await retrieveRelevantChunks({
    userId: input.userId,
    documentIds,
    question: lastUser.content,
  });

  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { updatedAt: new Date() },
  });

  return {
    conversationId: conversation.id,
    question: lastUser.content,
    userMessageId: lastUser.id,
    history,
    chunks,
    citations: citationsFromChunks(chunks),
  };
}

export async function persistAssistantMessage(input: {
  userId: string;
  conversationId: string;
  content: string;
  status: "complete" | "aborted" | "error";
  citations: CitationDto[];
}) {
  const conversation = await prisma.conversation.findFirst({
    where: {
      id: input.conversationId,
      userId: input.userId,
    },
    select: { id: true },
  });
  if (!conversation) {
    throw notFound("Conversation not found.");
  }

  const allowedChunkIds = new Set(input.citations.map((c) => c.chunkId));
  const sources =
    input.status === "complete"
      ? input.citations.filter((citation) =>
          allowedChunkIds.has(citation.chunkId),
        )
      : [];

  // Verify chunks still belong to this user before linking.
  if (sources.length > 0) {
    const owned = await prisma.documentChunk.findMany({
      where: {
        userId: input.userId,
        id: { in: sources.map((source) => source.chunkId) },
      },
      select: { id: true },
    });
    const ownedIds = new Set(owned.map((row) => row.id));
    for (const source of sources) {
      if (!ownedIds.has(source.chunkId)) {
        throw validationError("Citation references an inaccessible chunk.");
      }
    }
  }

  const message = await prisma.message.create({
    data: {
      conversationId: input.conversationId,
      userId: input.userId,
      role: "assistant",
      content: input.content,
      status: input.status,
      sources:
        sources.length > 0
          ? {
              create: sources.map((source) => ({
                chunkId: source.chunkId,
                documentId: source.documentId,
                documentTitle: source.documentTitle,
                pageNumber: source.pageNumber,
                excerpt: source.excerpt,
                score: source.score,
                rank: source.rank,
              })),
            }
          : undefined,
    },
    select: { id: true },
  });

  await prisma.conversation.update({
    where: { id: input.conversationId },
    data: { updatedAt: new Date() },
  });

  return message;
}

export function textFromUIMessageParts(
  parts: Array<{ type: string; text?: string }> | undefined,
) {
  if (!parts) return "";
  return parts
    .filter((part) => part.type === "text")
    .map((part) => part.text ?? "")
    .join("");
}

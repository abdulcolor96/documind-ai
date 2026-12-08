import type { Prisma } from "@prisma/client";

import {
  DEMO_SAMPLE_CONVERSATION_TITLE,
  DEMO_USER_EMAIL,
  DEMO_USER_NAME,
} from "@/lib/auth/demo-constants";
import { ensureDemoObjectStored } from "@/lib/demo/write-demo-object";
import { prisma } from "@/lib/prisma";

const DEMO_COLLECTION_NAME = "Product Handbook";
const DEMO_DOC_TITLES = [
  "DocuMind Product Overview",
  "Retrieval Quality Notes",
] as const;

/** Stable Postgres advisory lock key for demo seeding. */
const DEMO_LOCK_KEY = 88442201;

type Tx = Prisma.TransactionClient;

function demoDocumentContent(index: number) {
  return index === 0
    ? [
        "DocuMind AI is a fictional portfolio product for private document Q&A.",
        "Users upload PDFs and text files, organize them into collections, and ask grounded questions.",
        "Answers cite retrieved passages so reviewers can verify claims against source material.",
        "The shared demo workspace is read-only: visitors can browse sample documents and chats.",
      ].join("\n\n")
    : [
        "Retrieval quality depends on chunking, embedding similarity, and scope selection.",
        "Demo conversations illustrate citation-backed answers without requiring live ingestion.",
        "Production deployments use Neon pgvector and private object storage for real documents.",
      ].join("\n\n");
}

async function withDemoSeedLock<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${DEMO_LOCK_KEY})`;
      return fn(tx);
    },
    { timeout: 30_000 },
  );
}

/**
 * Idempotent seed for the shared demo workspace.
 * Advisory lock + storageKey upserts prevent duplicate sample data under concurrency.
 */
export async function ensureDemoWorkspaceSeeded() {
  const { demoUserId, collectionId } = await withDemoSeedLock(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: DEMO_USER_EMAIL },
      create: {
        email: DEMO_USER_EMAIL,
        name: DEMO_USER_NAME,
        isDemo: true,
        emailVerified: new Date(),
        passwordHash: null,
      },
      update: {
        name: DEMO_USER_NAME,
        isDemo: true,
        passwordHash: null,
      },
      select: { id: true },
    });

    const collection = await tx.collection.upsert({
      where: {
        userId_name: {
          userId: user.id,
          name: DEMO_COLLECTION_NAME,
        },
      },
      create: {
        userId: user.id,
        name: DEMO_COLLECTION_NAME,
        description:
          "Fictional sample materials for the read-only demo workspace.",
      },
      update: {
        description:
          "Fictional sample materials for the read-only demo workspace.",
      },
      select: { id: true },
    });

    return { demoUserId: user.id, collectionId: collection.id };
  });

  const prepared = DEMO_DOC_TITLES.map((title, index) => {
    const content = demoDocumentContent(index);
    const body = Buffer.from(content, "utf8");
    const storageKey = `users/${demoUserId}/demo-${index + 1}.txt`;
    return { title, content, body, storageKey };
  });

  // Storage I/O outside the DB lock so advisory locks stay short.
  for (const item of prepared) {
    await ensureDemoObjectStored(item.storageKey, item.body);
  }

  await withDemoSeedLock(async (tx) => {
    const documents: { id: string }[] = [];

    for (const item of prepared) {
      const document = await tx.document.upsert({
        where: { storageKey: item.storageKey },
        create: {
          userId: demoUserId,
          collectionId,
          title: item.title,
          originalFilename: `${item.title.toLowerCase().replace(/\s+/g, "-")}.txt`,
          mimeType: "text/plain",
          byteSize: item.body.byteLength,
          storageKey: item.storageKey,
          status: "ready",
          pageCount: 1,
          chunkCount: 1,
          processedAt: new Date(),
        },
        update: {
          title: item.title,
          collectionId,
          status: "ready",
          pageCount: 1,
          chunkCount: 1,
          processedAt: new Date(),
          byteSize: item.body.byteLength,
        },
        select: { id: true },
      });

      const existingChunk = await tx.documentChunk.findFirst({
        where: { documentId: document.id, chunkIndex: 0 },
        select: { id: true },
      });
      if (!existingChunk) {
        await tx.documentChunk.create({
          data: {
            documentId: document.id,
            userId: demoUserId,
            chunkIndex: 0,
            content: item.content,
            tokenCount: Math.ceil(item.content.split(/\s+/).length * 1.3),
            pageNumber: 1,
            sectionTitle: item.title,
            charStart: 0,
            charEnd: item.content.length,
          },
        });
      }

      documents.push(document);
    }

    const existingConversation = await tx.conversation.findFirst({
      where: {
        userId: demoUserId,
        title: DEMO_SAMPLE_CONVERSATION_TITLE,
      },
      select: { id: true },
    });

    if (!existingConversation && documents[0]) {
      const conversation = await tx.conversation.create({
        data: {
          userId: demoUserId,
          title: DEMO_SAMPLE_CONVERSATION_TITLE,
          scopeLockedAt: new Date(),
          documents: {
            create: documents.map((document) => ({
              documentId: document.id,
            })),
          },
        },
        select: { id: true },
      });

      await tx.message.create({
        data: {
          conversationId: conversation.id,
          userId: demoUserId,
          role: "user",
          content: "What is DocuMind AI?",
          status: "complete",
        },
      });

      const assistantMessage = await tx.message.create({
        data: {
          conversationId: conversation.id,
          userId: demoUserId,
          role: "assistant",
          content:
            "DocuMind AI is a private document Q&A workspace. Upload documents, group them into collections, and ask questions that stay grounded in your files with citations. [Demo sample answer]",
          status: "complete",
        },
        select: { id: true },
      });

      const chunk = await tx.documentChunk.findFirst({
        where: { documentId: documents[0].id, chunkIndex: 0 },
        select: { id: true, content: true },
      });

      if (chunk) {
        await tx.messageSource.create({
          data: {
            messageId: assistantMessage.id,
            chunkId: chunk.id,
            documentId: documents[0].id,
            documentTitle: DEMO_DOC_TITLES[0],
            pageNumber: 1,
            excerpt: chunk.content.slice(0, 240),
            score: 0.91,
            rank: 1,
          },
        });
      }
    }
  });

  return { userId: demoUserId };
}

import "server-only";

import type { DocumentStatus } from "@prisma/client";
import { z } from "zod";

import { notFound, validationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assertUserIdWritable } from "@/server/auth/demo-guard";

const listSchema = z.object({
  status: z
    .enum(["uploaded", "processing", "ready", "failed", "in_progress"])
    .optional(),
  collectionId: z.string().min(1).optional(),
  q: z.string().trim().max(200).optional(),
  sort: z
    .enum(["createdAt", "title", "status", "byteSize"])
    .default("createdAt"),
  order: z.enum(["asc", "desc"]).default("desc"),
  cursor: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const updateSchema = z.object({
  title: z.string().trim().min(1).max(260).optional(),
  collectionId: z.string().min(1).nullable().optional(),
});

export function serializeDocument(document: {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  status: DocumentStatus;
  collectionId: string | null;
  pageCount: number | null;
  chunkCount: number | null;
  failureCode: string | null;
  failureMessage: string | null;
  createdAt: Date;
  updatedAt: Date;
  processedAt: Date | null;
}) {
  return {
    id: document.id,
    title: document.title,
    originalFilename: document.originalFilename,
    mimeType: document.mimeType,
    byteSize: document.byteSize,
    status: document.status,
    collectionId: document.collectionId,
    pageCount: document.pageCount,
    chunkCount: document.chunkCount,
    failureCode: document.failureCode,
    failureMessage: document.failureMessage,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
    processedAt: document.processedAt?.toISOString() ?? null,
  };
}

export async function listDocuments(
  userId: string,
  query: Record<string, string | string[] | undefined>,
) {
  const parsed = listSchema.parse({
    status: typeof query.status === "string" ? query.status : undefined,
    collectionId:
      typeof query.collectionId === "string" ? query.collectionId : undefined,
    q: typeof query.q === "string" ? query.q : undefined,
    sort: typeof query.sort === "string" ? query.sort : undefined,
    order: typeof query.order === "string" ? query.order : undefined,
    cursor: typeof query.cursor === "string" ? query.cursor : undefined,
    limit: typeof query.limit === "string" ? query.limit : undefined,
  });

  const statusFilter =
    parsed.status === "in_progress"
      ? { status: { in: ["uploaded", "processing"] as DocumentStatus[] } }
      : parsed.status
        ? { status: parsed.status }
        : {};

  if (parsed.cursor) {
    const cursorOwned = await prisma.document.findFirst({
      where: { id: parsed.cursor, userId },
      select: { id: true },
    });
    if (!cursorOwned) {
      throw notFound("Invalid pagination cursor.");
    }
  }

  const documents = await prisma.document.findMany({
    where: {
      userId,
      ...statusFilter,
      ...(parsed.collectionId ? { collectionId: parsed.collectionId } : {}),
      ...(parsed.q
        ? {
            OR: [
              { title: { contains: parsed.q, mode: "insensitive" } },
              {
                originalFilename: {
                  contains: parsed.q,
                  mode: "insensitive",
                },
              },
            ],
          }
        : {}),
    },
    orderBy: [{ [parsed.sort]: parsed.order }, { id: parsed.order }],
    take: parsed.limit + 1,
    ...(parsed.cursor
      ? {
          skip: 1,
          cursor: { id: parsed.cursor },
        }
      : {}),
  });

  const hasMore = documents.length > parsed.limit;
  const page = hasMore ? documents.slice(0, parsed.limit) : documents;

  return {
    documents: page.map(serializeDocument),
    nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
  };
}

export async function getDocument(userId: string, id: string) {
  const document = await prisma.document.findFirst({
    where: { id, userId },
  });
  if (!document) {
    throw notFound();
  }
  return serializeDocument(document);
}

export async function updateDocument(
  userId: string,
  id: string,
  input: z.infer<typeof updateSchema>,
) {
  await assertUserIdWritable(userId);
  const data = updateSchema.parse(input);
  if (data.title === undefined && data.collectionId === undefined) {
    throw validationError("No fields to update.");
  }

  const existing = await prisma.document.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!existing) {
    throw notFound();
  }

  if (data.collectionId) {
    const collection = await prisma.collection.findFirst({
      where: { id: data.collectionId, userId },
      select: { id: true },
    });
    if (!collection) {
      throw notFound("Collection not found.");
    }
  }

  const updated = await prisma.document.updateMany({
    where: { id, userId },
    data: {
      ...(data.title !== undefined ? { title: data.title } : {}),
      ...(data.collectionId !== undefined
        ? { collectionId: data.collectionId }
        : {}),
    },
  });
  if (updated.count === 0) {
    throw notFound();
  }

  return getDocument(userId, id);
}

export async function deleteDocument(userId: string, id: string) {
  await assertUserIdWritable(userId);
  const existing = await prisma.document.findFirst({
    where: { id, userId },
    select: { id: true, storageKey: true },
  });
  if (!existing) {
    throw notFound();
  }

  const { getStorage } = await import("@/server/storage");
  const storage = getStorage();

  // Best-effort object cleanup first so a DB delete does not orphan private bytes
  // without a retryable key. If storage delete fails, keep the row and surface error.
  try {
    await storage.deleteObject(existing.storageKey);
  } catch (error) {
    const { logServerError } = await import("@/lib/log");
    logServerError("documents.deleteObject", error, { documentId: id });
    throw validationError(
      "Could not delete the stored file. Please try again.",
    );
  }

  await prisma.document.deleteMany({ where: { id, userId } });

  return { ok: true as const };
}


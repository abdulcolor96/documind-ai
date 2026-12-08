import "server-only";

import { Prisma } from "@prisma/client";
import { z } from "zod";

import { conflict, notFound, validationError } from "@/lib/errors";
import { prisma } from "@/lib/prisma";
import { assertUserIdWritable } from "@/server/auth/demo-guard";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).optional().nullable(),
});

const updateSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional().nullable(),
});

export async function listCollections(userId: string) {
  const collections = await prisma.collection.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    include: {
      _count: { select: { documents: true } },
    },
  });

  return collections.map((collection) => ({
    id: collection.id,
    name: collection.name,
    description: collection.description,
    documentCount: collection._count.documents,
    createdAt: collection.createdAt.toISOString(),
    updatedAt: collection.updatedAt.toISOString(),
  }));
}

export async function createCollection(
  userId: string,
  input: z.infer<typeof createSchema>,
) {
  await assertUserIdWritable(userId);
  const data = createSchema.parse(input);

  try {
    const collection = await prisma.collection.create({
      data: {
        userId,
        name: data.name,
        description: data.description ?? null,
      },
      include: {
        _count: { select: { documents: true } },
      },
    });

    return {
      id: collection.id,
      name: collection.name,
      description: collection.description,
      documentCount: collection._count.documents,
      createdAt: collection.createdAt.toISOString(),
      updatedAt: collection.updatedAt.toISOString(),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw conflict("A collection with that name already exists.");
    }
    throw error;
  }
}

export async function updateCollection(
  userId: string,
  id: string,
  input: z.infer<typeof updateSchema>,
) {
  await assertUserIdWritable(userId);
  const data = updateSchema.parse(input);
  if (data.name === undefined && data.description === undefined) {
    throw validationError("No fields to update.");
  }

  const existing = await prisma.collection.findFirst({
    where: { id, userId },
  });
  if (!existing) {
    throw notFound();
  }

  try {
    const collection = await prisma.collection.update({
      where: { id },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.description !== undefined
          ? { description: data.description }
          : {}),
      },
      include: {
        _count: { select: { documents: true } },
      },
    });

    return {
      id: collection.id,
      name: collection.name,
      description: collection.description,
      documentCount: collection._count.documents,
      createdAt: collection.createdAt.toISOString(),
      updatedAt: collection.updatedAt.toISOString(),
    };
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      throw conflict("A collection with that name already exists.");
    }
    throw error;
  }
}

export async function deleteCollection(userId: string, id: string) {
  await assertUserIdWritable(userId);
  const existing = await prisma.collection.findFirst({
    where: { id, userId },
    select: { id: true },
  });
  if (!existing) {
    throw notFound();
  }

  await prisma.collection.delete({ where: { id } });
  return { ok: true as const };
}

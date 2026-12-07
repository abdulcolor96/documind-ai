import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/prisma";
import { listDocuments } from "@/server/documents/service";

const suffix = Date.now().toString(36);

describe("document status filters", () => {
  let userId = "";
  let readyId = "";
  let processingId = "";
  let uploadedId = "";

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is required for document filter tests.");
    }

    const user = await prisma.user.create({
      data: {
        email: `filter-${suffix}@example.com`,
        name: "Filter User",
      },
    });
    userId = user.id;

    const ready = await prisma.document.create({
      data: {
        userId,
        title: "ready.txt",
        originalFilename: "ready.txt",
        mimeType: "text/plain",
        byteSize: 10,
        storageKey: `users/${userId}/ready-${suffix}`,
        status: "ready",
      },
    });
    const processing = await prisma.document.create({
      data: {
        userId,
        title: "processing.txt",
        originalFilename: "processing.txt",
        mimeType: "text/plain",
        byteSize: 10,
        storageKey: `users/${userId}/processing-${suffix}`,
        status: "processing",
      },
    });
    const uploaded = await prisma.document.create({
      data: {
        userId,
        title: "uploaded.txt",
        originalFilename: "uploaded.txt",
        mimeType: "text/plain",
        byteSize: 10,
        storageKey: `users/${userId}/uploaded-${suffix}`,
        status: "uploaded",
      },
    });
    readyId = ready.id;
    processingId = processing.id;
    uploadedId = uploaded.id;
  });

  afterAll(async () => {
    if (userId) {
      await prisma.user.deleteMany({ where: { id: userId } });
    }
    await prisma.$disconnect();
  });

  it("supports in_progress as uploaded + processing", async () => {
    const result = await listDocuments(userId, {
      status: "in_progress",
      limit: "50",
    });
    const ids = result.documents.map((document) => document.id);
    expect(ids).toContain(processingId);
    expect(ids).toContain(uploadedId);
    expect(ids).not.toContain(readyId);
  });
});

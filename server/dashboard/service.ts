import "server-only";

import { prisma } from "@/lib/prisma";
import { serializeDocument } from "@/server/documents/service";

export async function getWorkspaceOverview(userId: string) {
  const [
    statusGroups,
    collectionCount,
    storage,
    recentDocuments,
    recentConversations,
  ] = await Promise.all([
    prisma.document.groupBy({
      by: ["status"],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.collection.count({ where: { userId } }),
    prisma.document.aggregate({
      where: { userId },
      _sum: { byteSize: true },
      _count: { _all: true },
    }),
    prisma.document.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.conversation.findMany({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      take: 6,
      include: {
        documents: { select: { documentId: true } },
        _count: { select: { messages: true } },
      },
    }),
  ]);

  const countsByStatus = {
    uploaded: 0,
    processing: 0,
    ready: 0,
    failed: 0,
  };

  for (const group of statusGroups) {
    countsByStatus[group.status] = group._count._all;
  }

  const documentCount = storage._count._all;
  const storageBytes = storage._sum.byteSize ?? 0;

  return {
    documentCount,
    collectionCount,
    storageBytes,
    countsByStatus,
    processingCount: countsByStatus.uploaded + countsByStatus.processing,
    recentDocuments: recentDocuments.map(serializeDocument),
    recentConversations: recentConversations.map((conversation) => ({
      id: conversation.id,
      title: conversation.title,
      updatedAt: conversation.updatedAt.toISOString(),
      scopeLocked: conversation.scopeLockedAt != null,
      documentCount: conversation.documents.length,
      messageCount: conversation._count.messages,
    })),
  };
}

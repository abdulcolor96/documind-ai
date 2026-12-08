import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { ChatWorkspace } from "@/features/chat/chat-workspace";
import type {
  ConversationDetail,
  ConversationSummary,
  ReadyDocumentOption,
} from "@/features/chat/types";
import type { CollectionDto } from "@/features/collections/types";
import { getCurrentUser } from "@/server/auth/session";
import { listCollections } from "@/server/collections/service";
import {
  getConversation,
  listConversations,
} from "@/server/conversations/service";
import { listDocuments } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Chat",
};

export const instant = false;

type ChatPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ChatPage({ searchParams }: ChatPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }

  const params = await searchParams;
  const requestedId = typeof params.c === "string" ? params.c : undefined;
  const wantsNew =
    params.new === "1" || params.new === "true" || params.new === "";

  const [conversations, documentPage, collections] = await Promise.all([
    listConversations(user.id),
    listDocuments(user.id, { limit: "100", status: "ready" }),
    listCollections(user.id),
  ]);

  const readyDocuments: ReadyDocumentOption[] = documentPage.documents.map(
    (document) => ({
      id: document.id,
      title: document.title,
      originalFilename: document.originalFilename,
      collectionId: document.collectionId,
    }),
  );

  let initialDetail: ConversationDetail | null = null;
  // Demo workspace cannot create live chats — never open a draft compose flow.
  let initialDraft = user.isDemo
    ? false
    : wantsNew || conversations.length === 0;

  if (user.isDemo || !wantsNew) {
    const targetId =
      (requestedId &&
        conversations.some((conversation) => conversation.id === requestedId) &&
        requestedId) ||
      conversations[0]?.id;

    if (targetId) {
      try {
        initialDetail = (await getConversation(
          user.id,
          targetId,
        )) as ConversationDetail;
        initialDraft = false;
      } catch {
        initialDetail = null;
        initialDraft = !user.isDemo;
      }
    }
  }

  return (
    <div className="flex h-[calc(100svh-8.5rem)] min-h-[32rem] flex-col gap-4">
      <PageHeader
        title="Chat"
        description={
          user.isDemo
            ? "Browse example conversations from the shared demo. Live AI chat is unavailable here."
            : "Ask grounded questions with streaming answers and verifiable citations. Document scope locks after the first message."
        }
      />
      <Suspense
        fallback={
          <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-3">
            <Skeleton className="h-64 rounded-xl lg:h-full" />
            <Skeleton className="h-96 rounded-xl lg:h-full" />
            <Skeleton className="h-64 rounded-xl lg:h-full" />
          </div>
        }
      >
        <ChatWorkspace
          initialConversations={conversations as ConversationSummary[]}
          initialDetail={initialDetail}
          initialDraft={initialDraft}
          readyDocuments={readyDocuments}
          collections={collections as CollectionDto[]}
          readOnly={user.isDemo}
        />
      </Suspense>
    </div>
  );
}

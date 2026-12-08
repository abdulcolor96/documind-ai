"use client";

import {
  Loader2Icon,
  MessageSquarePlusIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { ChatPanel } from "@/features/chat/chat-panel";
import type {
  ConversationDetail,
  ConversationSummary,
  ReadyDocumentOption,
} from "@/features/chat/types";
import type { CollectionDto } from "@/features/collections/types";
import { DEMO_LIVE_CHAT_DISABLED_REASON } from "@/lib/auth/demo-constants";
import { cn } from "@/lib/utils";

type ChatWorkspaceProps = {
  initialConversations: ConversationSummary[];
  initialDetail: ConversationDetail | null;
  initialDraft: boolean;
  readyDocuments: ReadyDocumentOption[];
  collections: CollectionDto[];
  /** Server-derived demo flag — UI only; APIs still enforce authorization. */
  readOnly?: boolean;
};

export function ChatWorkspace({
  initialConversations,
  initialDetail,
  initialDraft,
  readyDocuments,
  collections,
  readOnly = false,
}: ChatWorkspaceProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const loadGeneration = useRef(0);

  const [conversations, setConversations] =
    useState<ConversationSummary[]>(initialConversations);
  const [activeId, setActiveId] = useState<string | null>(
    initialDraft ? null : (initialDetail?.id ?? null),
  );
  const [detail, setDetail] = useState<ConversationDetail | null>(
    initialDraft ? null : initialDetail,
  );
  const [draftMode, setDraftMode] = useState(initialDraft);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>(
    initialDraft ? [] : (initialDetail?.documentIds ?? []),
  );
  const [collectionFilter, setCollectionFilter] = useState("");
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [creating, startCreate] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConversationSummary | null>(
    null,
  );

  const urlConversationId = searchParams.get("c");
  const urlWantsNew =
    searchParams.get("new") === "1" || searchParams.get("new") === "true";

  const activeSummary = useMemo(
    () => conversations.find((item) => item.id === activeId) ?? null,
    [conversations, activeId],
  );

  const filteredDocuments = useMemo(() => {
    if (!collectionFilter) return readyDocuments;
    return readyDocuments.filter(
      (document) => document.collectionId === collectionFilter,
    );
  }, [readyDocuments, collectionFilter]);

  const refreshSummaries = useCallback(async () => {
    const response = await fetch("/api/conversations");
    const payload = await response.json();
    if (!response.ok) return;
    setConversations(payload.conversations as ConversationSummary[]);
  }, []);

  const loadConversation = useCallback(
    async (id: string, options?: { pushUrl?: boolean }) => {
      const generation = ++loadGeneration.current;
      setLoadingDetail(true);
      setLoadError(null);
      setActiveId(id);
      setDraftMode(false);
      try {
        const response = await fetch(`/api/conversations/${id}`);
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload?.error?.message ?? "Failed to load chat.");
        }
        if (generation !== loadGeneration.current) return;
        const conversation = payload.conversation as ConversationDetail;
        setDetail(conversation);
        setSelectedDocIds(conversation.documentIds);
        if (options?.pushUrl !== false) {
          router.push(`/chat?c=${id}`);
        }
      } catch (error) {
        if (generation !== loadGeneration.current) return;
        const message =
          error instanceof Error ? error.message : "Failed to load chat.";
        setLoadError(message);
        setDetail(null);
        toast.error(message);
      } finally {
        if (generation === loadGeneration.current) {
          setLoadingDetail(false);
        }
      }
    },
    [router],
  );

  const refreshActiveDetail = useCallback(async () => {
    if (!activeId || draftMode) {
      await refreshSummaries();
      return;
    }
    const generation = loadGeneration.current;
    try {
      const [detailResponse] = await Promise.all([
        fetch(`/api/conversations/${activeId}`),
        refreshSummaries(),
      ]);
      const payload = await detailResponse.json();
      if (!detailResponse.ok || generation !== loadGeneration.current) return;
      const conversation = payload.conversation as ConversationDetail;
      setDetail((current) => {
        if (!current || current.id !== conversation.id) return current;
        return {
          ...current,
          title: conversation.title,
          documentIds: conversation.documentIds,
          scopeLocked: conversation.scopeLocked,
          // Keep live streamed messages; only refresh metadata/scope.
          messages: current.messages,
        };
      });
      setSelectedDocIds(conversation.documentIds);
    } catch {
      // best-effort metadata refresh
    }
  }, [activeId, draftMode, refreshSummaries]);

  function startNewDraft(options?: { pushUrl?: boolean }) {
    if (readOnly) {
      return;
    }
    loadGeneration.current += 1;
    setDraftMode(true);
    setActiveId(null);
    setDetail(null);
    setSelectedDocIds([]);
    setLoadError(null);
    setLoadingDetail(false);
    if (options?.pushUrl !== false) {
      router.push("/chat?new=1");
    }
  }

  // Keep client state aligned with URL (deep links, Back/Forward, sidebar).
  // Defer state updates so URL sync does not setState synchronously in the effect body.
  useEffect(() => {
    let cancelled = false;

    queueMicrotask(() => {
      if (cancelled) return;

      if (urlWantsNew) {
        if (readOnly) {
          if (conversations[0]) {
            void loadConversation(conversations[0].id, { pushUrl: true });
          }
          return;
        }
        if (!draftMode || activeId != null) {
          startNewDraft({ pushUrl: false });
        }
        return;
      }

      if (urlConversationId) {
        if (urlConversationId === activeId && !draftMode) {
          return;
        }
        const known = conversations.some(
          (item) => item.id === urlConversationId,
        );
        if (!known) {
          setLoadError("That conversation was not found.");
          if (!readOnly) {
            startNewDraft({ pushUrl: false });
          }
          return;
        }
        void loadConversation(urlConversationId, { pushUrl: false });
        return;
      }

      if (!draftMode && !activeId && conversations[0]) {
        void loadConversation(conversations[0].id, { pushUrl: false });
      }
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- URL is the source of truth
  }, [urlConversationId, urlWantsNew]);

  function toggleDocument(id: string) {
    if (!draftMode && detail?.scopeLocked) return;
    setSelectedDocIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    );
  }

  function selectCollectionDocuments() {
    if (!collectionFilter) return;
    const ids = readyDocuments
      .filter((document) => document.collectionId === collectionFilter)
      .map((document) => document.id);
    setSelectedDocIds(ids);
    if (ids.length === 0) {
      toast.message("No ready documents in that collection.");
    }
  }

  function createConversation() {
    if (readOnly) {
      toast.error("Live chat is unavailable in the demo workspace.");
      return;
    }
    if (readyDocuments.length === 0) {
      toast.error("Upload and process at least one document first.");
      return;
    }
    if (selectedDocIds.length === 0) {
      toast.error("Select one or more ready documents for this chat.");
      return;
    }

    startCreate(async () => {
      try {
        const response = await fetch("/api/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentIds: selectedDocIds }),
        });
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(
            payload?.error?.message ?? "Could not create conversation.",
          );
        }

        const created = payload.conversation as {
          id: string;
          title: string;
          documentIds: string[];
          scopeLocked: boolean;
          createdAt: string;
        };

        const summary: ConversationSummary = {
          id: created.id,
          title: created.title,
          updatedAt: created.createdAt,
          scopeLocked: created.scopeLocked,
          documentCount: created.documentIds.length,
          messageCount: 0,
        };

        setConversations((current) => [summary, ...current]);
        await loadConversation(created.id);
        toast.success("Conversation created.");
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not create conversation.",
        );
      }
    });
  }

  async function confirmDelete() {
    if (readOnly || !deleteTarget) return;
    const id = deleteTarget.id;
    setBusyId(id);
    try {
      const response = await fetch(`/api/conversations/${id}`, {
        method: "DELETE",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          payload?.error?.message ?? "Could not delete conversation.",
        );
      }
      const remaining = conversations.filter((item) => item.id !== id);
      setConversations(remaining);
      setDeleteTarget(null);
      if (activeId === id) {
        if (remaining[0]) {
          await loadConversation(remaining[0].id);
        } else {
          startNewDraft();
        }
      }
      toast.success("Conversation deleted.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not delete conversation.",
      );
    } finally {
      setBusyId(null);
    }
  }

  const selectionLocked = !draftMode && Boolean(detail?.scopeLocked);

  const disabledReason = readOnly
    ? DEMO_LIVE_CHAT_DISABLED_REASON
    : readyDocuments.length === 0
      ? "Upload and finish processing a document before chatting."
      : draftMode || !detail
        ? "Create a conversation with selected documents to start chatting."
        : detail.documentIds.length === 0
          ? "This conversation has no documents in scope."
          : null;

  const scopedTitles = readyDocuments
    .filter((doc) =>
      (detail && !draftMode ? detail.documentIds : selectedDocIds).includes(
        doc.id,
      ),
    )
    .map((doc) => doc.title);

  const documentPicker = (
    <aside className="flex max-h-72 min-h-0 flex-col rounded-xl border bg-card/70 shadow-sm lg:max-h-none">
      <div className="space-y-2 border-b px-3 py-2.5">
        <p className="text-sm font-medium">Documents</p>
        <p className="text-[11px] text-muted-foreground">
          {readOnly
            ? "Sample documents that ground the example conversations. Live chat is unavailable in the demo."
            : selectionLocked
              ? "Scope is locked for this chat. Start a new conversation to change documents."
              : "Select ready documents or a collection before starting a chat."}
        </p>
        {collections.length > 0 && !selectionLocked && !readOnly ? (
          <div className="flex gap-1.5">
            <select
              className="h-7 min-w-0 flex-1 rounded-md border border-input bg-transparent px-2 text-xs"
              value={collectionFilter}
              onChange={(event) => setCollectionFilter(event.target.value)}
              aria-label="Filter by collection"
            >
              <option value="">All ready docs</option>
              {collections.map((collection) => (
                <option key={collection.id} value={collection.id}>
                  {collection.name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={!collectionFilter}
              onClick={selectCollectionDocuments}
            >
              Use
            </Button>
          </div>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 p-2">
          {filteredDocuments.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              {readyDocuments.length === 0
                ? "No ready documents yet."
                : "No ready documents in this collection."}
            </p>
          ) : (
            filteredDocuments.map((document) => {
              const checked = selectedDocIds.includes(document.id);
              if (readOnly) {
                return (
                  <div
                    key={document.id}
                    className={cn(
                      "w-full rounded-lg border px-2.5 py-2 text-left text-sm",
                      checked
                        ? "border-foreground/20 bg-background shadow-sm"
                        : "border-transparent bg-transparent",
                    )}
                  >
                    <span className="line-clamp-2 font-medium">
                      {document.title}
                    </span>
                    <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                      {document.originalFilename}
                    </span>
                  </div>
                );
              }
              return (
                <button
                  key={document.id}
                  type="button"
                  disabled={selectionLocked && !checked}
                  aria-pressed={checked}
                  onClick={() => toggleDocument(document.id)}
                  className={cn(
                    "w-full rounded-lg border px-2.5 py-2 text-left text-sm transition-colors",
                    checked
                      ? "border-foreground/20 bg-background shadow-sm"
                      : "border-transparent hover:bg-background/80",
                    selectionLocked && !checked && "opacity-50",
                  )}
                >
                  <span className="line-clamp-2 font-medium">
                    {document.title}
                  </span>
                  <span className="mt-1 block truncate text-[11px] text-muted-foreground">
                    {document.originalFilename}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </ScrollArea>
      {!readOnly &&
      (draftMode || (detail && !detail.scopeLocked)) &&
      selectedDocIds.length > 0 ? (
        <>
          <Separator />
          <div className="p-2">
            <Button
              type="button"
              className="w-full"
              size="sm"
              onClick={createConversation}
              disabled={creating}
            >
              {creating ? (
                <Loader2Icon className="animate-spin" data-icon="inline-start" />
              ) : null}
              {draftMode || !detail
                ? `Chat with ${selectedDocIds.length} doc${selectedDocIds.length === 1 ? "" : "s"}`
                : "New chat with selection"}
            </Button>
          </div>
        </>
      ) : null}
    </aside>
  );

  const historyPanel = (
    <aside className="flex max-h-64 min-h-0 flex-col rounded-xl border bg-card/70 shadow-sm lg:max-h-none">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5">
        <p className="text-sm font-medium">
          {readOnly ? "Example chats" : "History"}
        </p>
        {!readOnly ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => startNewDraft()}
            disabled={creating}
          >
            <MessageSquarePlusIcon data-icon="inline-start" />
            New
          </Button>
        ) : null}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-1 p-2">
          {conversations.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-muted-foreground">
              No conversations yet.
            </p>
          ) : (
            conversations.map((conversation) => (
              <div
                key={conversation.id}
                className={cn(
                  "group flex items-start gap-1 rounded-lg border border-transparent px-2 py-2 text-left text-sm transition-colors",
                  !draftMode && activeId === conversation.id
                    ? "border-border bg-background shadow-sm"
                    : "hover:bg-muted/60",
                )}
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  aria-current={
                    !draftMode && activeId === conversation.id
                      ? "page"
                      : undefined
                  }
                  onClick={() => void loadConversation(conversation.id)}
                >
                  <span className="line-clamp-2 font-medium">
                    {conversation.title}
                  </span>
                  <span className="mt-1 block text-[11px] text-muted-foreground">
                    {conversation.documentCount} docs ·{" "}
                    {conversation.messageCount} msgs
                    {conversation.scopeLocked ? " · locked" : ""}
                  </span>
                </button>
                {!readOnly ? (
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    className="opacity-100"
                    aria-label={`Delete conversation ${conversation.title}`}
                    disabled={busyId === conversation.id}
                    onClick={() => setDeleteTarget(conversation)}
                  >
                    <Trash2Icon />
                  </Button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </ScrollArea>
    </aside>
  );

  return (
    <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[220px_minmax(0,1fr)_210px]">
      {/* DOM order matches mobile reading order: scope → thread → history */}
      <div className="contents lg:contents">
        <div className="order-1 lg:order-3">{documentPicker}</div>

        <section className="order-2 flex min-h-[24rem] flex-col overflow-hidden rounded-xl border bg-background shadow-sm lg:order-2 lg:min-h-0">
          <div className="border-b px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-medium">
                {draftMode
                  ? "New chat"
                  : (detail?.title ?? activeSummary?.title ?? "Chat")}
              </h2>
              {readOnly && !draftMode && detail ? (
                <Badge variant="secondary">Example conversation</Badge>
              ) : !draftMode && detail?.scopeLocked ? (
                <Badge variant="secondary">Scope locked</Badge>
              ) : (
                <Badge variant="outline">Draft scope</Badge>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {readOnly
                ? "Saved demo transcript for browsing — not a live model response."
                : scopedTitles.length > 0
                  ? `Grounded in: ${scopedTitles.join(", ")}`
                  : "Select documents above (or in the documents panel), then create a conversation."}
            </p>
          </div>

          {loadingDetail ? (
            <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">
              <Loader2Icon className="mr-2 size-4 animate-spin" />
              Loading conversation…
            </div>
          ) : loadError && (draftMode || !detail) ? (
            <EmptyState
              className="m-4 flex-1 justify-center"
              icon={MessageSquarePlusIcon}
              title="Conversation unavailable"
              description={loadError}
              action={
                readOnly ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/documents">Browse documents</Link>
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={() => startNewDraft()}>
                    Start a new chat
                  </Button>
                )
              }
            />
          ) : draftMode || !detail ? (
            <EmptyState
              className="m-4 flex-1 justify-center"
              icon={MessageSquarePlusIcon}
              title={
                readOnly
                  ? conversations.length === 0
                    ? "No example conversations"
                    : "Select an example conversation"
                  : readyDocuments.length === 0
                    ? "Upload a document first"
                    : "Choose documents to start"
              }
              description={
                readOnly
                  ? DEMO_LIVE_CHAT_DISABLED_REASON
                  : readyDocuments.length === 0
                    ? "Chat answers only from ready documents with embeddings. Upload a file and wait until status is ready."
                    : "Select one or more ready documents in the documents panel, then create a conversation. Scope locks after the first message."
              }
              action={
                readOnly ? (
                  <Button asChild size="sm" variant="outline">
                    <Link href="/sign-up">Create your own account</Link>
                  </Button>
                ) : readyDocuments.length === 0 ? (
                  <Button asChild size="sm">
                    <Link href="/documents">Go to documents</Link>
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={createConversation}
                    disabled={creating || selectedDocIds.length === 0}
                  >
                    {creating ? (
                      <Loader2Icon
                        className="animate-spin"
                        data-icon="inline-start"
                      />
                    ) : null}
                    Start chat
                  </Button>
                )
              }
            />
          ) : (
            <ChatPanel
              key={detail.id}
              conversationId={detail.id}
              initialMessages={detail.messages}
              disabledReason={disabledReason}
              exampleMode={readOnly}
              onSettled={() => {
                void refreshActiveDetail();
              }}
            />
          )}
        </section>

        <div className="order-3 lg:order-1">{historyPanel}</div>
      </div>

      <Dialog
        open={deleteTarget != null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete conversation?</DialogTitle>
            <DialogDescription>
              “{deleteTarget?.title}” will be permanently deleted, including all
              messages and citation sources. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busyId === deleteTarget?.id}
              onClick={() => void confirmDelete()}
            >
              Delete conversation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import {
  FileTextIcon,
  FolderIcon,
  LoaderCircleIcon,
  MessageSquareIcon,
  UploadCloudIcon,
} from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  fileKindFromMime,
  formatBytes,
  formatRelativeTime,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { getWorkspaceOverview } from "@/server/dashboard/service";

type Overview = Awaited<ReturnType<typeof getWorkspaceOverview>>;

function StatCard({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: string | number;
  hint: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="rounded-xl border bg-card/80 p-4 shadow-sm transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
    </Link>
  );
}

export function DashboardOverview({
  overview,
  storageLimitBytes,
  readOnly = false,
}: {
  overview: Overview;
  storageLimitBytes: number;
  readOnly?: boolean;
}) {
  const {
    documentCount,
    collectionCount,
    storageBytes,
    countsByStatus,
    processingCount,
    recentDocuments,
    recentConversations,
  } = overview;

  const isEmpty = documentCount === 0 && collectionCount === 0;

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Documents"
          value={documentCount}
          hint={`${countsByStatus.ready} ready · ${countsByStatus.failed} failed`}
          href="/documents"
        />
        <StatCard
          label="Processing"
          value={processingCount}
          hint={`${countsByStatus.uploaded} uploaded · ${countsByStatus.processing} running`}
          href="/documents?status=in_progress"
        />
        <StatCard
          label="Collections"
          value={collectionCount}
          hint="Organize files for scoped chat"
          href="/collections"
        />
        <StatCard
          label="Storage used"
          value={formatBytes(storageBytes)}
          hint={`of ${formatBytes(storageLimitBytes)} quota`}
          href="/documents"
        />
      </div>

      {isEmpty && !readOnly ? (
        <EmptyState
          icon={UploadCloudIcon}
          title="Your workspace is ready"
          description="Upload a PDF, DOCX, or TXT file to start ingestion. Once a document is ready, create a collection or open chat for grounded answers."
          action={
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href="/documents">Upload a document</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/chat">Open chat</Link>
              </Button>
            </div>
          }
        />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border bg-card/70 shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <FileTextIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-medium">Recent documents</h2>
            </div>
            <Button asChild size="xs" variant="ghost">
              <Link href="/documents">View all</Link>
            </Button>
          </div>
          {recentDocuments.length === 0 ? (
            <p className="px-4 py-8 text-sm text-muted-foreground">
              No documents uploaded yet.
            </p>
          ) : (
            <ul className="divide-y">
              {recentDocuments.map((document) => (
                <li
                  key={document.id}
                  className="flex items-start justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {document.title}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {fileKindFromMime(document.mimeType)} ·{" "}
                      {formatBytes(document.byteSize)} ·{" "}
                      {formatRelativeTime(document.createdAt)}
                    </p>
                  </div>
                  <Badge
                    variant={
                      document.status === "failed"
                        ? "destructive"
                        : document.status === "ready"
                          ? "secondary"
                          : "outline"
                    }
                    className="shrink-0"
                  >
                    {document.status === "processing" ||
                    document.status === "uploaded" ? (
                      <LoaderCircleIcon className="size-3 animate-spin" />
                    ) : null}
                    {document.status}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border bg-card/70 shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <div className="flex items-center gap-2">
              <MessageSquareIcon className="size-4 text-muted-foreground" />
              <h2 className="text-sm font-medium">Recent conversations</h2>
            </div>
            <Button asChild size="xs" variant="ghost">
              <Link href="/chat">
                {readOnly ? "View examples" : "Open chat"}
              </Link>
            </Button>
          </div>
          {recentConversations.length === 0 ? (
            <p className="px-4 py-8 text-sm text-muted-foreground">
              {readOnly
                ? "No example conversations in this demo workspace yet."
                : "No chats yet. Start one after a document is ready."}
            </p>
          ) : (
            <ul className="divide-y">
              {recentConversations.map((conversation) => (
                <li key={conversation.id}>
                  <Link
                    href={`/chat?c=${conversation.id}`}
                    className={cn(
                      "flex items-start justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/40",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {conversation.title}
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {conversation.documentCount} docs ·{" "}
                        {conversation.messageCount} messages ·{" "}
                        {formatRelativeTime(conversation.updatedAt)}
                      </p>
                    </div>
                    {conversation.scopeLocked ? (
                      <Badge variant="outline" className="shrink-0">
                        Locked
                      </Badge>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/20 px-4 py-3">
        <FolderIcon className="size-4 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          Tip: group related files in Collections, then start a chat with that
          scope.
        </p>
        <Button asChild size="sm" variant="outline" className="ml-auto">
          <Link href="/collections">Manage collections</Link>
        </Button>
      </section>
    </div>
  );
}

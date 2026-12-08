"use client";

import {
  EyeIcon,
  FileTextIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  SearchIcon,
  Trash2Icon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CollectionDto } from "@/features/collections/types";
import { UploadPanel } from "@/features/documents/upload-panel";
import type { DocumentDto } from "@/features/documents/types";
import {
  fileKindFromMime,
  formatBytes,
  formatDateTime,
  formatRelativeTime,
} from "@/lib/format";
import { cn } from "@/lib/utils";

function statusVariant(status: DocumentDto["status"]) {
  switch (status) {
    case "ready":
      return "secondary" as const;
    case "failed":
      return "destructive" as const;
    default:
      return "outline" as const;
  }
}

type DocumentLibraryProps = {
  initialDocuments: DocumentDto[];
  collections: CollectionDto[];
  maxUploadBytes: number;
  maxDocuments: number;
  maxStorageBytes: number;
  initialQuery: {
    q?: string;
    status?: string;
    collectionId?: string;
    sort?: string;
    order?: string;
  };
  /** Server-derived demo flag — UI only; APIs still enforce authorization. */
  readOnly?: boolean;
};

export function DocumentLibrary({
  initialDocuments,
  collections,
  maxUploadBytes,
  maxDocuments,
  maxStorageBytes,
  initialQuery,
  readOnly = false,
}: DocumentLibraryProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [documents, setDocuments] = useState(initialDocuments);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [q, setQ] = useState(initialQuery.q ?? "");
  const [status, setStatus] = useState(initialQuery.status ?? "");
  const [collectionId, setCollectionId] = useState(
    initialQuery.collectionId ?? "",
  );
  const [sort, setSort] = useState(initialQuery.sort ?? "createdAt");
  const [order, setOrder] = useState(initialQuery.order ?? "desc");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DocumentDto | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);

  const collectionName = useMemo(() => {
    const map = new Map(collections.map((item) => [item.id, item.name]));
    return (id: string | null) => (id ? (map.get(id) ?? "Unknown") : "—");
  }, [collections]);

  const detail = useMemo(
    () =>
      detailId
        ? (documents.find((document) => document.id === detailId) ?? null)
        : null,
    [documents, detailId],
  );

  const hasProcessing = useMemo(
    () =>
      documents.some(
        (doc) => doc.status === "processing" || doc.status === "uploaded",
      ),
    [documents],
  );

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    params.set("limit", "100");
    if (q.trim()) params.set("q", q.trim());
    if (status) params.set("status", status);
    if (collectionId) params.set("collectionId", collectionId);
    if (sort) params.set("sort", sort);
    if (order) params.set("order", order);
    return params;
  }, [q, status, collectionId, sort, order]);

  const refresh = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const requestId = ++requestIdRef.current;

    setLoading(true);
    setError(null);
    try {
      const params = buildQuery();
      const response = await fetch(`/api/documents?${params.toString()}`, {
        signal: controller.signal,
      });
      const payload = await response.json();
      if (requestId !== requestIdRef.current) return;
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? "Failed to load documents.");
      }
      setDocuments(payload.documents as DocumentDto[]);
    } catch (err) {
      if (controller.signal.aborted || requestId !== requestIdRef.current) {
        return;
      }
      setError(err instanceof Error ? err.message : "Failed to load documents.");
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [buildQuery]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const params = buildQuery();
      params.delete("limit");
      const next = params.toString();
      const current = searchParams.toString();
      if (next !== current) {
        router.replace(next ? `${pathname}?${next}` : pathname);
      }
      void refresh();
    }, q ? 300 : 0);
    return () => {
      window.clearTimeout(handle);
      abortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- debounced filter sync
  }, [q, status, collectionId, sort, order]);

  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setInterval(() => {
      void refresh().catch(() => undefined);
    }, 2500);
    return () => clearInterval(timer);
  }, [hasProcessing, refresh]);

  async function onRetry(id: string) {
    setBusyId(id);
    try {
      const response = await fetch(`/api/documents/${id}/retry`, {
        method: "POST",
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? "Retry failed.");
      }
      setDocuments((current) =>
        current.map((doc) => (doc.id === id ? payload.document : doc)),
      );
      toast.message("Retry started.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retry failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      const response = await fetch(`/api/documents/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? "Delete failed.");
      }
      setDocuments((current) =>
        current.filter((doc) => doc.id !== deleteTarget.id),
      );
      if (detailId === deleteTarget.id) setDetailId(null);
      toast.success("Document deleted.");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function assignCollection(documentId: string, nextCollectionId: string) {
    setBusyId(documentId);
    try {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collectionId: nextCollectionId || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? "Update failed.");
      }
      const updated = payload.document as DocumentDto;
      setDocuments((current) =>
        current.map((doc) => (doc.id === updated.id ? updated : doc)),
      );
      toast.success("Collection updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      {readOnly ? (
        <div className="rounded-xl border border-dashed bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Demo documents are view-only. Uploads, edits, retries, and deletes are
          disabled in this shared workspace.
        </div>
      ) : (
        <UploadPanel
          collectionId={collectionId || null}
          collectionName={
            collectionId
              ? (collections.find((item) => item.id === collectionId)?.name ??
                null)
              : null
          }
          maxUploadBytes={maxUploadBytes}
          maxDocuments={maxDocuments}
          maxStorageBytes={maxStorageBytes}
          onUploaded={(document) => {
            setDocuments((current) => [document, ...current]);
          }}
        />
      )}

      <div className="flex flex-col gap-3 rounded-xl border bg-card/60 p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search by title or filename"
            className="pl-8"
            aria-label="Search documents"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <select
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            <option value="ready">Ready</option>
            <option value="in_progress">In progress</option>
            <option value="processing">Processing</option>
            <option value="uploaded">Uploaded</option>
            <option value="failed">Failed</option>
          </select>
          <select
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            value={collectionId}
            onChange={(event) => setCollectionId(event.target.value)}
            aria-label="Filter by collection"
          >
            <option value="">All collections</option>
            {collections.map((collection) => (
              <option key={collection.id} value={collection.id}>
                {collection.name}
              </option>
            ))}
          </select>
          <select
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            aria-label="Sort by"
          >
            <option value="createdAt">Uploaded</option>
            <option value="title">Title</option>
            <option value="status">Status</option>
            <option value="byteSize">Size</option>
          </select>
          <select
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-sm"
            value={order}
            onChange={(event) => setOrder(event.target.value)}
            aria-label="Sort order"
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </select>
        </div>
      </div>

      {error ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          <p className="text-destructive">{error}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void refresh()}>
            Retry
          </Button>
        </div>
      ) : null}

      {loading && documents.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border py-16 text-sm text-muted-foreground">
          <LoaderCircleIcon className="size-4 animate-spin" />
          Loading documents…
        </div>
      ) : documents.length === 0 ? (
        <EmptyState
          icon={FileTextIcon}
          title="No documents match"
          description="Upload a PDF, DOCX or TXT file, or clear filters to see your library."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card/70 shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>File</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Collection</TableHead>
                <TableHead className="hidden md:table-cell">Size</TableHead>
                <TableHead className="hidden lg:table-cell">Uploaded</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((document) => (
                <TableRow key={document.id}>
                  <TableCell>
                    <div className="space-y-0.5">
                      <p className="font-medium">{document.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {fileKindFromMime(document.mimeType)} ·{" "}
                        {document.originalFilename}
                      </p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={statusVariant(document.status)}>
                      {(document.status === "processing" ||
                        document.status === "uploaded") && (
                        <LoaderCircleIcon className="size-3 animate-spin" />
                      )}
                      {document.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="hidden md:table-cell text-muted-foreground">
                    {collectionName(document.collectionId)}
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {formatBytes(document.byteSize)}
                  </TableCell>
                  <TableCell className="hidden lg:table-cell text-muted-foreground">
                    {formatRelativeTime(document.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        aria-label="View details"
                        onClick={() => setDetailId(document.id)}
                      >
                        <EyeIcon />
                      </Button>
                      {!readOnly && document.status === "failed" ? (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          disabled={busyId === document.id}
                          aria-label="Retry processing"
                          onClick={() => void onRetry(document.id)}
                        >
                          <RefreshCwIcon />
                        </Button>
                      ) : null}
                      {!readOnly ? (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          disabled={busyId === document.id}
                          aria-label="Delete document"
                          onClick={() => setDeleteTarget(document)}
                        >
                          <Trash2Icon />
                        </Button>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Sheet
        open={detailId != null}
        onOpenChange={(open) => !open && setDetailId(null)}
      >
        <SheetContent side="right" className="sm:max-w-md">
          {detailId && !detail ? (
            <div className="space-y-3 p-4 text-sm text-muted-foreground">
              <p>
                This document is no longer in the current list (it may not match
                active filters). Clear filters to find it again.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDetailId(null)}
              >
                Close
              </Button>
            </div>
          ) : null}
          {detail ? (
            <>
              <SheetHeader>
                <SheetTitle className="pr-8 text-left">{detail.title}</SheetTitle>
                <SheetDescription className="text-left">
                  {detail.originalFilename}
                </SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6">
                <div className="flex flex-wrap gap-2">
                  <Badge variant={statusVariant(detail.status)}>
                    {detail.status}
                  </Badge>
                  <Badge variant="outline">
                    {fileKindFromMime(detail.mimeType)}
                  </Badge>
                </div>
                <dl className="grid gap-3 text-sm">
                  <div>
                    <dt className="text-muted-foreground">Size</dt>
                    <dd>{formatBytes(detail.byteSize)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Uploaded</dt>
                    <dd>{formatDateTime(detail.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Chunks / pages</dt>
                    <dd>
                      {detail.chunkCount ?? "—"} chunks
                      {detail.pageCount != null
                        ? ` · ${detail.pageCount} pages`
                        : ""}
                    </dd>
                  </div>
                  <div className="space-y-1.5">
                    <dt className="text-muted-foreground">Collection</dt>
                    <dd>
                      {readOnly ? (
                        <p className="text-sm">
                          {collectionName(detail.collectionId)}
                        </p>
                      ) : (
                        <select
                          className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-sm"
                          value={detail.collectionId ?? ""}
                          disabled={busyId === detail.id}
                          onChange={(event) =>
                            void assignCollection(detail.id, event.target.value)
                          }
                        >
                          <option value="">Unassigned</option>
                          {collections.map((collection) => (
                            <option key={collection.id} value={collection.id}>
                              {collection.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </dd>
                  </div>
                  {detail.failureMessage ? (
                    <div
                      className={cn(
                        "rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive",
                      )}
                    >
                      <dt className="font-medium">Processing error</dt>
                      <dd className="mt-1">{detail.failureMessage}</dd>
                    </div>
                  ) : null}
                </dl>
                {!readOnly ? (
                  <div className="flex flex-wrap gap-2">
                    {detail.status === "failed" ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void onRetry(detail.id)}
                        disabled={busyId === detail.id}
                      >
                        Retry processing
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      onClick={() => setDeleteTarget(detail)}
                    >
                      Delete
                    </Button>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      <Dialog
        open={deleteTarget != null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete document?</DialogTitle>
            <DialogDescription>
              “{deleteTarget?.originalFilename}” and its chunks will be removed
              permanently. This cannot be undone.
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
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

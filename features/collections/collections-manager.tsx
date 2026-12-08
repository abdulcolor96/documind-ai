"use client";

import {
  FolderIcon,
  FolderPlusIcon,
  MoreHorizontalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CollectionDto } from "@/features/collections/types";
import type { DocumentDto } from "@/features/documents/types";
import { formatRelativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";

type CollectionsManagerProps = {
  initialCollections: CollectionDto[];
  documents: DocumentDto[];
  /** Server-derived demo flag — UI only; APIs still enforce authorization. */
  readOnly?: boolean;
};

export function CollectionsManager({
  initialCollections,
  documents: initialDocuments,
  readOnly = false,
}: CollectionsManagerProps) {
  const [collections, setCollections] =
    useState<CollectionDto[]>(initialCollections);
  const [documents, setDocuments] = useState(initialDocuments);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialCollections[0]?.id ?? null,
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CollectionDto | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CollectionDto | null>(null);
  const [moveTarget, setMoveTarget] = useState<{
    document: DocumentDto;
    fromCollection: CollectionDto;
    toCollectionId: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const [assignBusy, setAssignBusy] = useState<string | null>(null);

  const selected = useMemo(
    () => collections.find((item) => item.id === selectedId) ?? null,
    [collections, selectedId],
  );

  const selectedMembers = useMemo(
    () => documents.filter((document) => document.collectionId === selected?.id),
    [documents, selected?.id],
  );

  const available = useMemo(
    () => documents.filter((document) => document.collectionId !== selected?.id),
    [documents, selected?.id],
  );

  const collectionNameById = useMemo(() => {
    const map = new Map(collections.map((item) => [item.id, item.name]));
    return (id: string | null) => (id ? map.get(id) ?? "Unknown" : null);
  }, [collections]);

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setNameError(null);
    setFormError(null);
    setEditorOpen(true);
  }

  function openRename(collection: CollectionDto) {
    setEditing(collection);
    setName(collection.name);
    setDescription(collection.description ?? "");
    setNameError(null);
    setFormError(null);
    setEditorOpen(true);
  }

  function saveCollection(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setNameError("Collection name is required.");
      return;
    }
    setNameError(null);
    setFormError(null);

    startTransition(async () => {
      try {
        if (editing) {
          const response = await fetch(`/api/collections/${editing.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: trimmed,
              description: description.trim() || null,
            }),
          });
          const payload = await response.json();
          if (!response.ok) {
            throw new Error(payload?.error?.message ?? "Update failed.");
          }
          const updated = payload.collection as CollectionDto;
          setCollections((current) =>
            current.map((item) => (item.id === updated.id ? updated : item)),
          );
          toast.success("Collection updated.");
        } else {
          const response = await fetch("/api/collections", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: trimmed,
              description: description.trim() || null,
            }),
          });
          const payload = await response.json();
          if (!response.ok) {
            throw new Error(payload?.error?.message ?? "Create failed.");
          }
          const created = payload.collection as CollectionDto;
          setCollections((current) => [created, ...current]);
          setSelectedId(created.id);
          toast.success("Collection created.");
        }
        setEditorOpen(false);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Could not save collection.";
        setFormError(message);
        toast.error(message);
      }
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    startTransition(async () => {
      try {
        const response = await fetch(`/api/collections/${deleteTarget.id}`, {
          method: "DELETE",
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error(payload?.error?.message ?? "Delete failed.");
        }
        setDocuments((current) =>
          current.map((document) =>
            document.collectionId === deleteTarget.id
              ? { ...document, collectionId: null }
              : document,
          ),
        );
        setCollections((current) => {
          const next = current.filter((item) => item.id !== deleteTarget.id);
          if (selectedId === deleteTarget.id) {
            setSelectedId(next[0]?.id ?? null);
          }
          return next;
        });
        toast.success("Collection deleted. Documents were kept.");
        setDeleteTarget(null);
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not delete collection.",
        );
      }
    });
  }

  async function assignDocument(
    documentId: string,
    collectionId: string | null,
  ) {
    setAssignBusy(documentId);
    const previousDocs = documents;
    const previousCollections = collections;
    setDocuments((current) =>
      current.map((doc) =>
        doc.id === documentId ? { ...doc, collectionId } : doc,
      ),
    );
    setCollections((current) =>
      current.map((collection) => {
        const wasMember =
          previousDocs.find((doc) => doc.id === documentId)?.collectionId ===
          collection.id;
        const isMember = collectionId === collection.id;
        if (wasMember === isMember) return collection;
        return {
          ...collection,
          documentCount: Math.max(
            0,
            collection.documentCount + (isMember ? 1 : -1),
          ),
        };
      }),
    );

    try {
      const response = await fetch(`/api/documents/${documentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collectionId }),
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload?.error?.message ?? "Update failed.");
      }
      const updated = payload.document as DocumentDto;
      setDocuments((current) =>
        current.map((doc) => (doc.id === updated.id ? updated : doc)),
      );
      toast.success(
        collectionId ? "Document moved to collection." : "Document removed.",
      );
    } catch (error) {
      setDocuments(previousDocs);
      setCollections(previousCollections);
      toast.error(
        error instanceof Error ? error.message : "Could not update document.",
      );
    } finally {
      setAssignBusy(null);
      setMoveTarget(null);
    }
  }

  function requestAdd(document: DocumentDto) {
    if (!selected) return;
    if (
      document.collectionId &&
      document.collectionId !== selected.id
    ) {
      const fromCollection = collections.find(
        (item) => item.id === document.collectionId,
      );
      if (fromCollection) {
        setMoveTarget({
          document,
          fromCollection,
          toCollectionId: selected.id,
        });
        return;
      }
    }
    void assignDocument(document.id, selected.id);
  }

  return (
    <div className="space-y-4">
      {readOnly ? (
        <div className="rounded-xl border border-dashed bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
          Demo collections are view-only. Creating, renaming, deleting, and
          assigning documents is disabled.
        </div>
      ) : (
        <div className="flex justify-end">
          <Button type="button" size="sm" onClick={openCreate}>
            <FolderPlusIcon data-icon="inline-start" />
            New collection
          </Button>
        </div>
      )}

      {collections.length === 0 ? (
        <EmptyState
          icon={FolderPlusIcon}
          title="No collections yet"
          description={
            readOnly
              ? "No sample collections are available in this demo workspace."
              : "Create a collection to organize documents and quickly scope chat to a folder."
          }
          action={
            readOnly ? undefined : (
              <Button type="button" size="sm" onClick={openCreate}>
                Create collection
              </Button>
            )
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
          <aside className="rounded-xl border bg-card/70 shadow-sm">
            <ul className="divide-y">
              {collections.map((collection) => (
                <li key={collection.id}>
                  <div
                    className={cn(
                      "flex w-full items-start justify-between gap-2 px-3 py-3 transition-colors hover:bg-muted/40",
                      selectedId === collection.id && "bg-muted/50",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedId(collection.id)}
                      className="min-w-0 flex-1 text-left"
                      aria-current={
                        selectedId === collection.id ? "true" : undefined
                      }
                    >
                      <span className="flex items-center gap-2">
                        <FolderIcon className="size-3.5 shrink-0 opacity-70" />
                        <span className="truncate text-sm font-medium">
                          {collection.name}
                        </span>
                      </span>
                      <span className="mt-1 block text-[11px] text-muted-foreground">
                        {collection.documentCount} docs ·{" "}
                        {formatRelativeTime(collection.updatedAt)}
                      </span>
                    </button>
                    {!readOnly ? (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            aria-label={`Actions for ${collection.name}`}
                          >
                            <MoreHorizontalIcon />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onClick={() => openRename(collection)}
                          >
                            <PencilIcon />
                            Rename
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onClick={() => setDeleteTarget(collection)}
                          >
                            <Trash2Icon />
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          </aside>

          <section className="rounded-xl border bg-card/70 shadow-sm">
            {selected ? (
              <div className="space-y-4 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold tracking-tight">
                      {selected.name}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {selected.description || "No description"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {!readOnly ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => openRename(selected)}
                      >
                        Rename
                      </Button>
                    ) : null}
                    <Button asChild size="sm">
                      <Link href={`/documents?collectionId=${selected.id}`}>
                        Open in documents
                      </Link>
                    </Button>
                  </div>
                </div>

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="text-sm font-medium">
                      Documents in collection
                    </h3>
                    <Badge variant="secondary">{selectedMembers.length}</Badge>
                  </div>
                  {selectedMembers.length === 0 ? (
                    <p className="rounded-lg border border-dashed px-3 py-6 text-sm text-muted-foreground">
                      {readOnly
                        ? "No documents in this sample collection."
                        : "No documents assigned yet. Add one below."}
                    </p>
                  ) : (
                    <ul className="divide-y rounded-lg border">
                      {selectedMembers.map((document) => (
                        <li
                          key={document.id}
                          className="flex items-center justify-between gap-3 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {document.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {document.status}
                            </p>
                          </div>
                          {!readOnly ? (
                            <Button
                              type="button"
                              size="xs"
                              variant="ghost"
                              disabled={assignBusy === document.id}
                              onClick={() =>
                                void assignDocument(document.id, null)
                              }
                            >
                              Remove
                            </Button>
                          ) : (
                            <Button asChild size="xs" variant="ghost">
                              <Link href={`/documents?q=${encodeURIComponent(document.title)}`}>
                                View
                              </Link>
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {!readOnly ? (
                  <div>
                    <h3 className="mb-2 text-sm font-medium">Add documents</h3>
                    {available.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        Every document is already in this collection, or you have
                        none uploaded.
                      </p>
                    ) : (
                      <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border p-1.5">
                        {available.map((document) => {
                          const previousName = collectionNameById(
                            document.collectionId,
                          );
                          return (
                            <li
                              key={document.id}
                              className="flex items-center justify-between gap-2 rounded-md px-2 py-2 hover:bg-muted/40"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-sm">
                                  {document.title}
                                </p>
                                <p className="text-[11px] text-muted-foreground">
                                  {previousName
                                    ? `In “${previousName}”`
                                    : "Unassigned"}{" "}
                                  · {document.status}
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="xs"
                                variant="outline"
                                disabled={assignBusy === document.id}
                                onClick={() => requestAdd(document)}
                              >
                                {previousName ? "Move" : "Add"}
                              </Button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="px-4 py-10 text-sm text-muted-foreground">
                Select a collection to manage its documents.
              </p>
            )}
          </section>
        </div>
      )}

      <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
        <DialogContent>
          <form onSubmit={saveCollection}>
            <DialogHeader>
              <DialogTitle>
                {editing ? "Rename collection" : "New collection"}
              </DialogTitle>
              <DialogDescription>
                Collections help group documents for browsing and chat scope.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="collection-name">Name</Label>
                <Input
                  id="collection-name"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (nameError) setNameError(null);
                  }}
                  placeholder="Contracts"
                  maxLength={120}
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={
                    nameError ? "collection-name-error" : undefined
                  }
                />
                {nameError ? (
                  <p
                    id="collection-name-error"
                    className="text-xs text-destructive"
                  >
                    {nameError}
                  </p>
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="collection-description">Description</Label>
                <Textarea
                  id="collection-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Optional notes"
                  maxLength={500}
                />
              </div>
              {formError ? (
                <p className="text-xs text-destructive">{formError}</p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditorOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {editing ? "Save" : "Create"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleteTarget != null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete collection?</DialogTitle>
            <DialogDescription>
              “{deleteTarget?.name}” will be removed. Documents stay in your
              library and become unassigned.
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
              disabled={pending}
              onClick={confirmDelete}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={moveTarget != null}
        onOpenChange={(open) => !open && setMoveTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Move document?</DialogTitle>
            <DialogDescription>
              “{moveTarget?.document.title}” is currently in “
              {moveTarget?.fromCollection.name}”. Moving it will remove it from
              that collection and place it in “{selected?.name}”.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setMoveTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={assignBusy === moveTarget?.document.id}
              onClick={() => {
                if (!moveTarget) return;
                void assignDocument(
                  moveTarget.document.id,
                  moveTarget.toCollectionId,
                );
              }}
            >
              Move document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

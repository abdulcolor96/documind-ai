"use client";

import { UploadCloudIcon } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import type { DocumentDto } from "@/features/documents/types";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";

type UploadPanelProps = {
  onUploaded: (document: DocumentDto) => void;
  collectionId?: string | null;
  collectionName?: string | null;
  maxUploadBytes: number;
  maxDocuments: number;
  maxStorageBytes: number;
};

export function UploadPanel({
  onUploaded,
  collectionId,
  collectionName,
  maxUploadBytes,
  maxDocuments,
  maxStorageBytes,
}: UploadPanelProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [currentName, setCurrentName] = useState<string | null>(null);

  const uploadFile = useCallback(
    async (file: File) => {
      setUploading(true);
      setCurrentName(file.name);

      try {
        const body = new FormData();
        body.append("file", file);
        if (collectionId) {
          body.append("collectionId", collectionId);
        }

        const response = await fetch("/api/documents/upload", {
          method: "POST",
          body,
        });

        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload?.error?.message ?? "Upload failed.");
        }

        onUploaded(payload.document as DocumentDto);
        toast.success(`${file.name} uploaded. Processing started.`);
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "Upload failed.",
        );
      } finally {
        setUploading(false);
        setCurrentName(null);
        if (inputRef.current) {
          inputRef.current.value = "";
        }
      }
    },
    [collectionId, onUploaded],
  );

  const onFiles = useCallback(
    (files: FileList | null) => {
      const file = files?.[0];
      if (!file || uploading) return;
      void uploadFile(file);
    },
    [uploadFile, uploading],
  );

  return (
    <div className="space-y-3">
      <div
        className={cn(
          "rounded-xl border border-dashed bg-muted/15 px-4 py-7 transition-colors",
          dragOver && "border-foreground/35 bg-muted/35",
        )}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragOver(false);
          onFiles(event.dataTransfer.files);
        }}
      >
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-9 items-center justify-center rounded-lg border bg-background shadow-sm">
              <UploadCloudIcon className="size-4 text-muted-foreground" />
            </span>
            <div className="space-y-1">
              <p className="text-sm font-medium">Upload PDF, DOCX or TXT</p>
              <p className="text-xs text-muted-foreground">
                Max {formatBytes(maxUploadBytes)} per file · {maxDocuments}{" "}
                documents · {formatBytes(maxStorageBytes)} storage
                {collectionId
                  ? ` · uploading into ${collectionName ?? "selected collection"}`
                  : ""}
              </p>
              {currentName ? (
                <p className="text-xs text-muted-foreground">
                  Uploading {currentName}…
                </p>
              ) : null}
            </div>
          </div>
          <div>
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,.txt,application/pdf,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="sr-only"
              tabIndex={-1}
              onChange={(event) => onFiles(event.target.files)}
            />
            <Button
              type="button"
              size="sm"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? "Uploading…" : "Choose file"}
            </Button>
          </div>
        </div>
      </div>
      {uploading ? (
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Upload in progress"
          aria-valuetext="Uploading"
        >
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { FileTextIcon } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ChatCitation } from "@/features/chat/types";

export function CitationList({ sources }: { sources: ChatCitation[] }) {
  const [active, setActive] = useState<ChatCitation | null>(null);

  if (sources.length === 0) {
    return null;
  }

  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {sources.map((source) => (
          <Button
            key={`${source.chunkId}-${source.rank}`}
            type="button"
            size="xs"
            variant="outline"
            className="max-w-full"
            onClick={() => setActive(source)}
          >
            <FileTextIcon data-icon="inline-start" />
            <span className="truncate">
              [{source.rank}] {source.documentTitle}
              {source.pageNumber != null ? ` · p.${source.pageNumber}` : ""}
            </span>
          </Button>
        ))}
      </div>

      <Sheet open={active != null} onOpenChange={(open) => !open && setActive(null)}>
        <SheetContent side="right" className="sm:max-w-md">
          {active ? (
            <>
              <SheetHeader>
                <SheetTitle className="pr-8 text-left">
                  {active.documentTitle}
                </SheetTitle>
                <SheetDescription className="text-left">
                  Retrieved source · rank {active.rank}
                  {active.pageNumber != null
                    ? ` · page ${active.pageNumber}`
                    : " · page unavailable"}
                </SheetDescription>
              </SheetHeader>
              <div className="mt-4 space-y-3 px-4 pb-6">
                <Badge variant="secondary">
                  similarity {(active.score * 100).toFixed(0)}%
                </Badge>
                <p className="rounded-lg border bg-muted/40 p-3 text-sm leading-relaxed text-foreground">
                  {active.excerpt}
                </p>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </>
  );
}

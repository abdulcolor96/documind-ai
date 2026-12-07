"use client";

import type { UIMessage } from "ai";
import { AlertCircleIcon, RotateCcwIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CitationList } from "@/features/chat/citation-list";
import { MessageMarkdown } from "@/features/chat/message-markdown";
import type { ChatCitation, ChatMessageMetadata } from "@/features/chat/types";
import { cn } from "@/lib/utils";

function textFromParts(message: UIMessage) {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => ("text" in part ? part.text : ""))
    .join("");
}

function sourcesFromMessage(message: UIMessage): ChatCitation[] {
  const metadata = message.metadata as ChatMessageMetadata | undefined;
  return metadata?.sources ?? [];
}

export function ChatThread({
  messages,
  isStreaming,
  error,
  onRetry,
  onClearError,
}: {
  messages: UIMessage[];
  isStreaming: boolean;
  error?: Error;
  onRetry?: () => void;
  onClearError?: () => void;
}) {
  if (messages.length === 0 && !error) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        <p className="max-w-md text-sm text-muted-foreground">
          Ask a question grounded in your selected documents. History is loaded
          from your account—never from client-supplied message arrays.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6">
      {messages.map((message, index) => {
        const text = textFromParts(message);
        const sources = sourcesFromMessage(message);
        const isLast = index === messages.length - 1;
        const showCursor =
          isStreaming && isLast && message.role === "assistant";

        return (
          <div
            key={message.id}
            className={cn(
              "flex flex-col gap-1",
              message.role === "user" ? "items-end" : "items-start",
            )}
          >
            <div
              className={cn(
                "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed",
                message.role === "user"
                  ? "bg-primary text-primary-foreground"
                  : "border bg-background",
              )}
            >
              {message.role === "assistant" ? (
                <MessageMarkdown content={text || (showCursor ? "…" : "")} />
              ) : (
                <p className="whitespace-pre-wrap">{text}</p>
              )}
              {showCursor && text ? (
                <span className="ml-0.5 inline-block h-4 w-1 animate-pulse bg-foreground/70 align-middle" />
              ) : null}
            </div>
            {message.role === "assistant" ? (
              <CitationList sources={sources} />
            ) : null}
          </div>
        );
      })}

      {error ? (
        <div className="flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
          <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-destructive">
              {error.message || "Something went wrong while chatting."}
            </p>
            <div className="flex gap-2">
              {onRetry ? (
                <Button type="button" size="sm" variant="outline" onClick={onRetry}>
                  <RotateCcwIcon data-icon="inline-start" />
                  Retry
                </Button>
              ) : null}
              {onClearError ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={onClearError}
                >
                  Dismiss
                </Button>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

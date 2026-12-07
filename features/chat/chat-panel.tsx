"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useEffect, useMemo, useRef } from "react";

import { ChatComposer } from "@/features/chat/chat-composer";
import { ChatThread } from "@/features/chat/chat-thread";
import { shouldResubmitFailedDraft } from "@/features/chat/retry";
import type {
  ChatCitation,
  ChatMessageDto,
  ChatMessageMetadata,
} from "@/features/chat/types";

function toUIMessages(messages: ChatMessageDto[]): UIMessage[] {
  return messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .map((message) => {
      const metadata: ChatMessageMetadata | undefined =
        message.role === "assistant" && message.sources.length > 0
          ? { sources: message.sources as ChatCitation[] }
          : undefined;

      return {
        id: message.id,
        role: message.role,
        parts: [{ type: "text" as const, text: message.content }],
        ...(metadata ? { metadata } : {}),
      };
    });
}

export function ChatPanel({
  conversationId,
  initialMessages,
  disabledReason,
  onSettled,
}: {
  conversationId: string;
  initialMessages: ChatMessageDto[];
  disabledReason?: string | null;
  onSettled?: () => void;
}) {
  const lastFailedText = useRef<string | null>(null);
  const streamStartedRef = useRef(false);
  const previousStatus = useRef<string>("ready");

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        prepareSendMessagesRequest({ messages, id, trigger }) {
          return {
            body: {
              id,
              trigger,
              message: messages[messages.length - 1],
            },
          };
        },
      }),
    [],
  );

  const {
    messages,
    sendMessage,
    status,
    stop,
    error,
    clearError,
    regenerate,
  } = useChat({
    id: conversationId,
    messages: toUIMessages(initialMessages),
    transport,
  });

  useEffect(() => {
    if (status === "streaming") {
      streamStartedRef.current = true;
    }

    const wasBusy =
      previousStatus.current === "submitted" ||
      previousStatus.current === "streaming";
    const isIdle = status === "ready" || status === "error";
    if (wasBusy && isIdle) {
      if (status === "ready") {
        lastFailedText.current = null;
      }
      onSettled?.();
    }
    previousStatus.current = status;
  }, [status, onSettled]);

  const isStreaming = status === "submitted" || status === "streaming";

  async function onSend(text: string) {
    lastFailedText.current = text;
    streamStartedRef.current = false;
    clearError();
    await sendMessage({ text });
  }

  function onRetry() {
    clearError();
    // If the request never reached the stream, the latest question may not be
    // persisted — resubmit the draft instead of regenerating an older DB turn.
    if (
      shouldResubmitFailedDraft({
        lastFailedText: lastFailedText.current,
        streamStarted: streamStartedRef.current,
      })
    ) {
      void onSend(lastFailedText.current!);
      return;
    }
    void regenerate();
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ChatThread
          messages={messages}
          isStreaming={isStreaming}
          error={error}
          onClearError={clearError}
          onRetry={onRetry}
        />
      </div>

      {disabledReason ? (
        <div className="border-t bg-muted/40 px-4 py-3 text-center text-sm text-muted-foreground">
          {disabledReason}
        </div>
      ) : (
        <ChatComposer
          isStreaming={isStreaming}
          onSend={onSend}
          onStop={() => stop()}
        />
      )}
    </div>
  );
}

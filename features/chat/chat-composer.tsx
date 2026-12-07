"use client";

import { Loader2Icon, SendIcon, SquareIcon } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ChatComposerProps = {
  disabled?: boolean;
  isStreaming?: boolean;
  placeholder?: string;
  onSend: (text: string) => void | Promise<void>;
  onStop?: () => void;
};

export function ChatComposer({
  disabled,
  isStreaming,
  placeholder = "Ask a question about the selected documents…",
  onSend,
  onStop,
}: ChatComposerProps) {
  const [value, setValue] = useState("");

  async function submit() {
    const text = value.trim();
    if (!text || disabled || isStreaming) return;
    setValue("");
    await onSend(text);
  }

  return (
    <div className="border-t bg-background/90 p-3 backdrop-blur supports-backdrop-filter:bg-background/75">
      <div
        className={cn(
          "mx-auto flex w-full max-w-3xl items-end gap-2 rounded-2xl border bg-muted/30 p-2 shadow-sm",
          "focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/40",
        )}
      >
        <textarea
          value={value}
          rows={1}
          disabled={disabled}
          placeholder={placeholder}
          className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              void submit();
            }
          }}
        />
        {isStreaming ? (
          <Button
            type="button"
            size="icon"
            variant="secondary"
            aria-label="Stop generation"
            onClick={onStop}
          >
            <SquareIcon />
          </Button>
        ) : (
          <Button
            type="button"
            size="icon"
            aria-label="Send message"
            disabled={disabled || !value.trim()}
            onClick={() => void submit()}
          >
            {disabled ? <Loader2Icon className="animate-spin" /> : <SendIcon />}
          </Button>
        )}
      </div>
      <p className="mx-auto mt-2 max-w-3xl text-center text-xs text-muted-foreground">
        Enter to send · Shift+Enter for a new line · Answers cite retrieved
        document chunks only
      </p>
    </div>
  );
}

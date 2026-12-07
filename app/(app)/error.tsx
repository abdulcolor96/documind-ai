"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function WorkspaceError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 rounded-xl border bg-muted/20 px-6 py-10">
      <div className="space-y-1.5">
        <h2 className="text-lg font-semibold tracking-tight">
          Something went wrong
        </h2>
        <p className="text-sm text-muted-foreground">
          The workspace hit an unexpected error. You can try again. No document
          contents or secrets are shown here.
        </p>
      </div>
      <Button type="button" onClick={reset} className="w-fit">
        Try again
      </Button>
    </div>
  );
}

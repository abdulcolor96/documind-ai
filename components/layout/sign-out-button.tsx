"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { signOutAction } from "@/server/auth/actions";

export function SignOutButton({
  className,
  label = "Sign out",
}: {
  className?: string;
  label?: ReactNode;
}) {
  return (
    <form action={signOutAction}>
      <Button type="submit" variant="ghost" size="sm" className={cn(className)}>
        {label}
      </Button>
    </form>
  );
}

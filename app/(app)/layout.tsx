import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/app-shell";

// Auth/session reads cookies — allow a blocking route instead of a static shell.
export const instant = false;

export default function WorkspaceLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

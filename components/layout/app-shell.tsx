import type { ReactNode } from "react";

import { AppHeader } from "@/components/layout/app-header";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { DemoBanner } from "@/components/layout/demo-banner";
import { getCurrentUser } from "@/server/auth/session";
import { listConversations } from "@/server/conversations/service";

export async function AppShell({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  const recentConversations = user
    ? (await listConversations(user.id)).slice(0, 8).map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        updatedAt: conversation.updatedAt,
      }))
    : [];

  return (
    <div className="relative flex min-h-svh bg-background">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_oklch(0.97_0.01_250)_0%,_transparent_55%)] dark:bg-[radial-gradient(ellipse_at_top,_oklch(0.22_0.02_250)_0%,_transparent_55%)]"
      />
      <aside className="relative sticky top-0 z-10 hidden h-svh w-60 shrink-0 border-r border-sidebar-border bg-sidebar/90 text-sidebar-foreground backdrop-blur-sm md:block lg:w-64">
        <AppSidebar
          recentConversations={recentConversations}
          isDemo={Boolean(user?.isDemo)}
        />
      </aside>
      <div className="relative flex min-w-0 flex-1 flex-col">
        {user?.isDemo ? <DemoBanner /> : null}
        <AppHeader
          user={user}
          recentConversations={recentConversations}
          isDemo={Boolean(user?.isDemo)}
        />
        <main className="flex-1 px-4 py-6 md:px-6 md:py-8">{children}</main>
      </div>
    </div>
  );
}

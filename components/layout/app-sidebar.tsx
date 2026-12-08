"use client";

import { BookOpenIcon, MessageSquareIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { appNavItems } from "@/lib/navigation";

export type SidebarConversation = {
  id: string;
  title: string;
  updatedAt: string;
};

type AppSidebarProps = {
  onNavigate?: () => void;
  recentConversations?: SidebarConversation[];
  isDemo?: boolean;
};

export function AppSidebar({
  onNavigate,
  recentConversations = [],
  isDemo = false,
}: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center gap-2.5 px-4">
        <Link
          href="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground shadow-sm">
            <BookOpenIcon className="size-4" aria-hidden />
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-tight">
              DocuMind AI
            </span>
            <span className="text-[11px] text-muted-foreground">
              Grounded document chat
            </span>
          </span>
        </Link>
      </div>

      <Separator className="bg-sidebar-border" />

      <nav className="flex flex-col gap-1 p-3" aria-label="Main">
        {appNavItems.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                buttonVariants({
                  variant: active ? "secondary" : "ghost",
                  size: "sm",
                }),
                "h-9 justify-start gap-2 px-2.5",
                active && "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
              )}
            >
              <Icon className="size-4 opacity-80" aria-hidden />
              {item.title}
            </Link>
          );
        })}
      </nav>

      <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
        <div className="mb-2 flex items-center justify-between px-1">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            {isDemo ? "Example chats" : "Recent chats"}
          </p>
          <Link
            href="/chat"
            onClick={onNavigate}
            className="text-[11px] text-muted-foreground underline-offset-2 hover:underline"
          >
            View all
          </Link>
        </div>
        <ScrollArea className="min-h-0 flex-1 rounded-lg border border-sidebar-border/80 bg-background/40">
          <div className="space-y-0.5 p-1.5">
            {recentConversations.length === 0 ? (
              <p className="px-2 py-4 text-center text-xs text-muted-foreground">
                No conversations yet
              </p>
            ) : (
              recentConversations.map((conversation) => {
                return (
                  <Link
                    key={conversation.id}
                    href={`/chat?c=${conversation.id}`}
                    onClick={onNavigate}
                    className="flex items-start gap-2 rounded-md px-2 py-2 text-left text-xs transition-colors hover:bg-sidebar-accent"
                  >
                    <MessageSquareIcon
                      className="mt-0.5 size-3.5 shrink-0 opacity-60"
                      aria-hidden
                    />
                    <span className="line-clamp-2 leading-snug">
                      {conversation.title}
                    </span>
                  </Link>
                );
              })
            )}
          </div>
        </ScrollArea>
      </div>

      <div className="border-t border-sidebar-border p-3">
        <p className="rounded-lg bg-sidebar-accent/70 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
          {isDemo
            ? "Demo is read-only: browse sample documents, collections, and example chats. Live AI replies are unavailable here."
            : "Answers cite retrieved chunks from documents you select. Scope locks after the first message in a chat."}
        </p>
      </div>
    </div>
  );
}

"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { AppSidebar, type SidebarConversation } from "@/components/layout/app-sidebar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { appNavItems } from "@/lib/navigation";

export type HeaderUser = {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  isDemo?: boolean;
};

function pageMeta(pathname: string) {
  const match = appNavItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  return {
    title: match?.title ?? "Workspace",
    description: match?.description ?? "DocuMind workspace",
  };
}

type AppHeaderProps = {
  user: HeaderUser | null;
  recentConversations?: SidebarConversation[];
  isDemo?: boolean;
};

export function AppHeader({
  user,
  recentConversations = [],
  isDemo = false,
}: AppHeaderProps) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const meta = pageMeta(pathname);

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/85 px-4 backdrop-blur-md supports-backdrop-filter:bg-background/70 md:px-6">
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="md:hidden"
            aria-label="Open navigation"
          >
            <MenuIcon />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 p-0">
          <SheetHeader className="sr-only">
            <SheetTitle>Navigation</SheetTitle>
          </SheetHeader>
          <AppSidebar
            onNavigate={() => setOpen(false)}
            recentConversations={recentConversations}
            isDemo={isDemo}
          />
        </SheetContent>
      </Sheet>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium tracking-tight">
          {meta.title}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {meta.description}
        </p>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2">
        <ThemeToggle />
        {user ? (
          <UserMenu user={user} />
        ) : (
          <Button asChild variant="outline" size="sm">
            <Link href="/sign-in">Sign in</Link>
          </Button>
        )}
      </div>
    </header>
  );
}

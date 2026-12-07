import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { DashboardOverview } from "@/features/dashboard/dashboard-overview";
import { getServerEnv } from "@/lib/env/server";
import { getCurrentUser } from "@/server/auth/session";
import { getWorkspaceOverview } from "@/server/dashboard/service";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Dashboard",
};

export const instant = false;

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }

  const [overview, env] = await Promise.all([
    getWorkspaceOverview(user.id),
    Promise.resolve(getServerEnv()),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        description="Live workspace overview from your documents, collections, and chats."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/documents">Upload</Link>
            </Button>
            <Button asChild size="sm">
              <Link href="/chat?new=1">New chat</Link>
            </Button>
          </div>
        }
      />
      <DashboardOverview
        overview={overview}
        storageLimitBytes={env.MAX_STORAGE_BYTES_PER_USER}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { CollectionsManager } from "@/features/collections/collections-manager";
import type { CollectionDto } from "@/features/collections/types";
import type { DocumentDto } from "@/features/documents/types";
import { getCurrentUser } from "@/server/auth/session";
import { listCollections } from "@/server/collections/service";
import { listDocuments } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Collections",
};

export const instant = false;

export default async function CollectionsPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }

  const [collections, documentPage] = await Promise.all([
    listCollections(user.id),
    listDocuments(user.id, { limit: "100" }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Collections"
        description={
          user.isDemo
            ? "Browse sample collections in the shared read-only demo workspace."
            : "Organize documents into folders you own. Assign files, then open them in Documents or Chat."
        }
      />
      <CollectionsManager
        initialCollections={collections as CollectionDto[]}
        documents={documentPage.documents as DocumentDto[]}
        readOnly={user.isDemo}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { PageHeader } from "@/components/shared/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import type { CollectionDto } from "@/features/collections/types";
import { DocumentLibrary } from "@/features/documents/document-library";
import type { DocumentDto } from "@/features/documents/types";
import { getServerEnv } from "@/lib/env/server";
import { getCurrentUser } from "@/server/auth/session";
import { listCollections } from "@/server/collections/service";
import { listDocuments } from "@/server/documents/service";

export const metadata: Metadata = {
  title: "Documents",
};

export const instant = false;

type DocumentsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function DocumentsPage({
  searchParams,
}: DocumentsPageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/sign-in");
  }

  const params = await searchParams;
  const initialQuery = {
    q: typeof params.q === "string" ? params.q : undefined,
    status: typeof params.status === "string" ? params.status : undefined,
    collectionId:
      typeof params.collectionId === "string" ? params.collectionId : undefined,
    sort: typeof params.sort === "string" ? params.sort : undefined,
    order: typeof params.order === "string" ? params.order : undefined,
  };

  const [documentPage, collections, env] = await Promise.all([
    listDocuments(user.id, {
      limit: "100",
      ...initialQuery,
    }),
    listCollections(user.id),
    Promise.resolve(getServerEnv()),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        description={
          user.isDemo
            ? "Browse sample documents in the shared read-only demo workspace."
            : "Upload PDF, DOCX and TXT. Search, filter, and organize files while ingestion runs in the background."
        }
      />
      <Suspense
        fallback={
          <div className="space-y-4">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-64 w-full rounded-xl" />
          </div>
        }
      >
        <DocumentLibrary
          initialDocuments={documentPage.documents as DocumentDto[]}
          collections={collections as CollectionDto[]}
          maxUploadBytes={env.MAX_UPLOAD_BYTES}
          maxDocuments={env.MAX_DOCUMENTS_PER_USER}
          maxStorageBytes={env.MAX_STORAGE_BYTES_PER_USER}
          initialQuery={initialQuery}
          readOnly={user.isDemo}
        />
      </Suspense>
    </div>
  );
}

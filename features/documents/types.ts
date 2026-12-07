export type DocumentDto = {
  id: string;
  title: string;
  originalFilename: string;
  mimeType: string;
  byteSize: number;
  status: "uploaded" | "processing" | "ready" | "failed";
  collectionId: string | null;
  pageCount: number | null;
  chunkCount: number | null;
  failureCode: string | null;
  failureMessage: string | null;
  createdAt: string;
  updatedAt: string;
  processedAt: string | null;
};

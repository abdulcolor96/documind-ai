import type { RetrievedChunk } from "@/server/retrieval/search";

export type CitationDto = {
  chunkId: string;
  documentId: string;
  documentTitle: string;
  pageNumber: number | null;
  excerpt: string;
  rank: number;
  score: number;
};

/** Citations are always derived from the retrieval set — never model-invented IDs. */
export function citationsFromChunks(chunks: RetrievedChunk[]): CitationDto[] {
  return chunks.map((chunk) => ({
    chunkId: chunk.chunkId,
    documentId: chunk.documentId,
    documentTitle: chunk.documentTitle,
    pageNumber: chunk.pageNumber,
    excerpt: chunk.excerpt,
    rank: chunk.rank,
    score: chunk.score,
  }));
}

export function filterValidCitations(
  candidates: CitationDto[],
  allowedChunkIds: Set<string>,
) {
  return candidates.filter((citation) => allowedChunkIds.has(citation.chunkId));
}

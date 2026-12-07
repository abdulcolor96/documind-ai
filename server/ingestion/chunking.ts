import { getEncoding } from "js-tiktoken";

import type { ExtractedSegment } from "@/server/ingestion/extract";

const encoding = getEncoding("cl100k_base");

export type TextChunk = {
  chunkIndex: number;
  content: string;
  tokenCount: number;
  pageNumber: number | null;
  sectionTitle: string | null;
  charStart: number;
  charEnd: number;
};

export type ChunkingOptions = {
  chunkSizeTokens: number;
  chunkOverlapTokens: number;
};

export function countTokens(text: string) {
  return encoding.encode(text).length;
}

function decodeTokens(tokens: number[]) {
  return encoding.decode(tokens);
}

/**
 * Token-aware overlapping chunks. Page metadata comes from the segment that
 * contributed the majority of tokens in the window when available.
 */
export function chunkSegments(
  segments: ExtractedSegment[],
  options: ChunkingOptions,
): TextChunk[] {
  const size = Math.max(1, options.chunkSizeTokens);
  const overlap = Math.min(
    Math.max(0, options.chunkOverlapTokens),
    Math.max(0, size - 1),
  );

  type TokenRef = {
    token: number;
    pageNumber?: number;
    sectionTitle?: string;
    charStart: number;
    charEnd: number;
  };

  const refs: TokenRef[] = [];
  let cursor = 0;

  for (const segment of segments) {
    const text = segment.text.trim();
    if (!text) continue;

    const tokens = encoding.encode(text);
    // Approximate char offsets by proportional mapping within the segment.
    for (let i = 0; i < tokens.length; i += 1) {
      const start = cursor + Math.floor((i / tokens.length) * text.length);
      const end =
        cursor + Math.floor(((i + 1) / tokens.length) * text.length);
      refs.push({
        token: tokens[i]!,
        pageNumber: segment.pageNumber,
        sectionTitle: segment.sectionTitle,
        charStart: start,
        charEnd: Math.max(start + 1, end),
      });
    }
    cursor += text.length + 2;
  }

  if (refs.length === 0) {
    return [];
  }

  const chunks: TextChunk[] = [];
  let start = 0;
  let chunkIndex = 0;

  while (start < refs.length) {
    const end = Math.min(start + size, refs.length);
    const window = refs.slice(start, end);
    const content = decodeTokens(window.map((ref) => ref.token)).trim();

    if (content) {
      const pageVotes = new Map<number, number>();
      for (const ref of window) {
        if (ref.pageNumber != null) {
          pageVotes.set(
            ref.pageNumber,
            (pageVotes.get(ref.pageNumber) ?? 0) + 1,
          );
        }
      }
      let pageNumber: number | null = null;
      let bestVotes = 0;
      for (const [page, votes] of pageVotes) {
        if (votes > bestVotes) {
          bestVotes = votes;
          pageNumber = page;
        }
      }

      chunks.push({
        chunkIndex,
        content,
        tokenCount: window.length,
        pageNumber,
        sectionTitle: window.find((ref) => ref.sectionTitle)?.sectionTitle ?? null,
        charStart: window[0]!.charStart,
        charEnd: window[window.length - 1]!.charEnd,
      });
      chunkIndex += 1;
    }

    if (end >= refs.length) {
      break;
    }
    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}

import { describe, expect, it } from "vitest";

import { chunkSegments, countTokens } from "@/server/ingestion/chunking";

describe("token-aware chunking", () => {
  it("produces overlapping chunks with configurable sizes", () => {
    const text = Array.from({ length: 200 }, (_, i) => `word${i}`).join(" ");
    const chunks = chunkSegments([{ text, pageNumber: 1 }], {
      chunkSizeTokens: 40,
      chunkOverlapTokens: 10,
    });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.pageNumber).toBe(1);
    expect(chunks.every((chunk) => chunk.tokenCount <= 40)).toBe(true);

    const first = chunks[0]!;
    const second = chunks[1]!;
    expect(first.chunkIndex).toBe(0);
    expect(second.chunkIndex).toBe(1);
    expect(countTokens(first.content)).toBeGreaterThan(0);
  });

  it("returns empty array for empty segments", () => {
    expect(
      chunkSegments([{ text: "   " }], {
        chunkSizeTokens: 800,
        chunkOverlapTokens: 120,
      }),
    ).toEqual([]);
  });
});

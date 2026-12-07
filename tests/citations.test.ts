import { describe, expect, it } from "vitest";

import {
  citationsFromChunks,
  filterValidCitations,
} from "@/server/chat/citations";
import type { RetrievedChunk } from "@/server/retrieval/search";

const chunks: RetrievedChunk[] = [
  {
    chunkId: "c1",
    documentId: "d1",
    documentTitle: "a.pdf",
    content: "Alpha policy text",
    pageNumber: 2,
    sectionTitle: null,
    chunkIndex: 0,
    score: 0.91,
    rank: 1,
    excerpt: "Alpha policy text",
  },
  {
    chunkId: "c2",
    documentId: "d2",
    documentTitle: "b.pdf",
    content: "Beta policy text",
    pageNumber: null,
    sectionTitle: "Beta",
    chunkIndex: 1,
    score: 0.77,
    rank: 2,
    excerpt: "Beta policy text",
  },
];

describe("citation mapping", () => {
  it("maps citations only from retrieved chunks", () => {
    const citations = citationsFromChunks(chunks);
    expect(citations).toHaveLength(2);
    expect(citations[0]).toMatchObject({
      chunkId: "c1",
      documentTitle: "a.pdf",
      pageNumber: 2,
      rank: 1,
      score: 0.91,
    });
    expect(citations[1]?.pageNumber).toBeNull();
  });

  it("drops fabricated citation ids", () => {
    const citations = citationsFromChunks(chunks);
    const filtered = filterValidCitations(
      [
        ...citations,
        {
          chunkId: "fabricated",
          documentId: "d9",
          documentTitle: "fake.pdf",
          pageNumber: 99,
          excerpt: "nope",
          rank: 9,
          score: 0.99,
        },
      ],
      new Set(chunks.map((chunk) => chunk.chunkId)),
    );
    expect(filtered.map((item) => item.chunkId)).toEqual(["c1", "c2"]);
  });
});

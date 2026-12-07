import { describe, expect, it } from "vitest";

import { extractDocumentText } from "@/server/ingestion/extract";

describe("text extraction", () => {
  it("extracts utf-8 text files", async () => {
    const buffer = Buffer.from("Hello DocuMind\n\nSecond paragraph.", "utf8");
    const result = await extractDocumentText(".txt", buffer);
    expect(result.fullText).toContain("Hello DocuMind");
    expect(result.segments).toHaveLength(1);
  });

  it("fails on empty txt", async () => {
    await expect(
      extractDocumentText(".txt", Buffer.from("   ", "utf8")),
    ).rejects.toMatchObject({ code: "INGESTION_FAILED" });
  });
});

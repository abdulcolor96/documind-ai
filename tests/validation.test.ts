import { describe, expect, it } from "vitest";

import { AppError } from "@/lib/errors";
import { assertAllowedUpload } from "@/server/documents/validation";

describe("upload validation", () => {
  it("accepts a pdf signature", () => {
    const buffer = Buffer.from("%PDF-1.4 sample content");
    const result = assertAllowedUpload({
      filename: "guide.pdf",
      byteSize: buffer.byteLength,
      maxUploadBytes: 10 * 1024 * 1024,
      buffer,
      clientMime: "application/pdf",
    });
    expect(result.extension).toBe(".pdf");
    expect(result.mimeType).toBe("application/pdf");
  });

  it("rejects disallowed extensions", () => {
    const buffer = Buffer.from("hello");
    expect(() =>
      assertAllowedUpload({
        filename: "virus.exe",
        byteSize: buffer.byteLength,
        maxUploadBytes: 10 * 1024 * 1024,
        buffer,
      }),
    ).toThrow(AppError);
  });

  it("rejects oversized files", () => {
    const buffer = Buffer.alloc(100);
    expect(() =>
      assertAllowedUpload({
        filename: "notes.txt",
        byteSize: buffer.byteLength,
        maxUploadBytes: 50,
        buffer,
      }),
    ).toThrow(/MB limit|exceeds/i);
  });

  it("rejects pdf extension without pdf signature", () => {
    const buffer = Buffer.from("not a pdf");
    expect(() =>
      assertAllowedUpload({
        filename: "fake.pdf",
        byteSize: buffer.byteLength,
        maxUploadBytes: 10 * 1024 * 1024,
        buffer,
      }),
    ).toThrow(/valid PDF/i);
  });
});

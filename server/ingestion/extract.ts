import "server-only";

import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

import { AppError } from "@/lib/errors";
import type { AllowedExtension } from "@/server/documents/validation";

export type ExtractedSegment = {
  text: string;
  pageNumber?: number;
  sectionTitle?: string;
};

export type ExtractionResult = {
  segments: ExtractedSegment[];
  pageCount: number | null;
  fullText: string;
};

function normalizeWhitespace(text: string) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

async function extractPdf(buffer: Buffer): Promise<ExtractionResult> {
  try {
    const bytes = new Uint8Array(buffer);
    const pdf = await getDocumentProxy(bytes.slice());
    const { totalPages, text } = await extractText(pdf, { mergePages: false });
    const pages = Array.isArray(text) ? text : [text];
    const segments = pages
      .map((pageText, index) => ({
        text: normalizeWhitespace(pageText ?? ""),
        pageNumber: index + 1,
      }))
      .filter((segment) => segment.text.length > 0);

    if (segments.length === 0) {
      throw new AppError(
        "INGESTION_FAILED",
        "No extractable text found. Scanned/image-only PDFs are not supported without OCR.",
        422,
      );
    }

    return {
      segments,
      pageCount: totalPages ?? segments.length,
      fullText: segments.map((s) => s.text).join("\n\n"),
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      "INGESTION_FAILED",
      "Failed to parse PDF. The file may be encrypted or corrupted.",
      422,
    );
  }
}

async function extractDocx(buffer: Buffer): Promise<ExtractionResult> {
  try {
    const result = await mammoth.extractRawText({ buffer });
    const text = normalizeWhitespace(result.value ?? "");
    if (!text) {
      throw new AppError(
        "INGESTION_FAILED",
        "DOCX contained no extractable text.",
        422,
      );
    }
    return {
      segments: [{ text }],
      pageCount: null,
      fullText: text,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      "INGESTION_FAILED",
      "Failed to parse DOCX. The file may be corrupted.",
      422,
    );
  }
}

function extractTxt(buffer: Buffer): ExtractionResult {
  try {
    const text = normalizeWhitespace(buffer.toString("utf8"));
    if (!text) {
      throw new AppError("INGESTION_FAILED", "TXT file is empty.", 422);
    }
    return {
      segments: [{ text }],
      pageCount: null,
      fullText: text,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw new AppError(
      "INGESTION_FAILED",
      "Failed to decode TXT as UTF-8.",
      422,
    );
  }
}

export async function extractDocumentText(
  extension: AllowedExtension,
  buffer: Buffer,
): Promise<ExtractionResult> {
  if (extension === ".pdf") {
    return extractPdf(buffer);
  }
  if (extension === ".docx") {
    return extractDocx(buffer);
  }
  return extractTxt(buffer);
}

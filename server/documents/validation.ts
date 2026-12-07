import path from "node:path";

import { AppError } from "@/lib/errors";

export const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".txt"] as const;
export type AllowedExtension = (typeof ALLOWED_EXTENSIONS)[number];

const MIME_BY_EXTENSION: Record<AllowedExtension, string[]> = {
  ".pdf": ["application/pdf"],
  ".docx": [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/zip",
  ],
  ".txt": ["text/plain", "application/octet-stream", "text/markdown"],
};

function hasPdfSignature(buffer: Buffer) {
  return buffer.subarray(0, 5).toString("utf8") === "%PDF-";
}

function hasZipSignature(buffer: Buffer) {
  return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
}

export function getExtension(filename: string): AllowedExtension | null {
  const ext = path.extname(filename).toLowerCase();
  return (ALLOWED_EXTENSIONS as readonly string[]).includes(ext)
    ? (ext as AllowedExtension)
    : null;
}

export function sanitizeFilename(filename: string) {
  const base = path.basename(filename).replace(/[^\w.\- ()[\]]+/g, "_");
  return base.slice(0, 180) || "document";
}

export function detectMimeType(
  extension: AllowedExtension,
  buffer: Buffer,
  clientMime?: string | null,
): string {
  if (extension === ".pdf") {
    if (!hasPdfSignature(buffer)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "File content is not a valid PDF.",
        400,
      );
    }
    return "application/pdf";
  }

  if (extension === ".docx") {
    if (!hasZipSignature(buffer)) {
      throw new AppError(
        "VALIDATION_ERROR",
        "File content is not a valid DOCX archive.",
        400,
      );
    }
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  // TXT: reject obvious binary nulls in the sample.
  const sample = buffer.subarray(0, Math.min(buffer.length, 4096));
  if (sample.includes(0)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "TXT files must be valid UTF-8 text.",
      400,
    );
  }

  const normalized = (clientMime ?? "").toLowerCase();
  if (normalized && MIME_BY_EXTENSION[".txt"].includes(normalized)) {
    return normalized === "application/octet-stream" ? "text/plain" : normalized;
  }
  return "text/plain";
}

export function assertAllowedUpload(input: {
  filename: string;
  byteSize: number;
  maxUploadBytes: number;
  buffer: Buffer;
  clientMime?: string | null;
}) {
  const extension = getExtension(input.filename);
  if (!extension) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Only PDF, DOCX and TXT files are allowed.",
      400,
    );
  }

  if (input.byteSize <= 0) {
    throw new AppError("VALIDATION_ERROR", "Empty files are not allowed.", 400);
  }

  if (input.byteSize > input.maxUploadBytes) {
    throw new AppError(
      "VALIDATION_ERROR",
      `File exceeds the ${Math.floor(input.maxUploadBytes / (1024 * 1024))} MB limit.`,
      400,
    );
  }

  if (input.buffer.byteLength !== input.byteSize) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Uploaded file size did not match the declared size.",
      400,
    );
  }

  const mimeType = detectMimeType(extension, input.buffer, input.clientMime);
  return {
    extension,
    mimeType,
    originalFilename: sanitizeFilename(input.filename),
  };
}

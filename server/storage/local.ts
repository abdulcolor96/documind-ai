import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

import type { PutObjectInput, StorageAdapter } from "@/server/storage/types";

function assertSafeKey(key: string) {
  if (!key || key.includes("\0") || key.includes("..") || path.isAbsolute(key)) {
    throw new Error("Invalid storage key.");
  }
  if (key.split(/[/\\]/).some((part) => part === "." || part === "..")) {
    throw new Error("Invalid storage key.");
  }
}

export function createLocalStorageAdapter(rootDir: string): StorageAdapter {
  const root = path.resolve(rootDir);

  async function resolvePath(key: string) {
    assertSafeKey(key);
    const fullPath = path.resolve(root, key);
    if (!fullPath.startsWith(root + path.sep) && fullPath !== root) {
      throw new Error("Path traversal blocked.");
    }
    return fullPath;
  }

  return {
    async putObject({ key, body }: PutObjectInput) {
      const fullPath = await resolvePath(key);
      await mkdir(path.dirname(fullPath), { recursive: true });
      await writeFile(fullPath, body);
    },

    async getObject(key: string) {
      const fullPath = await resolvePath(key);
      return readFile(fullPath);
    },

    async deleteObject(key: string) {
      const fullPath = await resolvePath(key);
      await rm(fullPath, { force: true });
    },

    async exists(key: string) {
      try {
        const fullPath = await resolvePath(key);
        await stat(fullPath);
        return true;
      } catch {
        return false;
      }
    },
  };
}

export function createStorageKey(userId: string, extension: string) {
  const safeExt = extension.replace(/^\./, "").toLowerCase();
  return `users/${userId}/${randomUUID()}.${safeExt}`;
}

export function sha256(buffer: Buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

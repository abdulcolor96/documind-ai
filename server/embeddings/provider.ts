import "server-only";

import { createOpenAI } from "@ai-sdk/openai";
import { embedMany } from "ai";

import { AppError } from "@/lib/errors";
import { getServerEnv } from "@/lib/env/server";

export type EmbeddingProvider = {
  embedTexts(texts: string[]): Promise<number[][]>;
  dimensions: number;
  model: string;
};

export function createEmbeddingProvider(): EmbeddingProvider {
  const env = getServerEnv();
  const dimensions = env.AI_EMBEDDING_DIMENSIONS;
  const modelId = env.AI_EMBEDDING_MODEL;

  if (!env.AI_PROVIDER_API_KEY) {
    throw new AppError(
      "PROVIDER_ERROR",
      "AI_PROVIDER_API_KEY is required to generate embeddings.",
      503,
    );
  }

  const openai = createOpenAI({
    apiKey: env.AI_PROVIDER_API_KEY,
    baseURL: env.AI_PROVIDER_BASE_URL,
  });

  return {
    dimensions,
    model: modelId,
    async embedTexts(texts: string[]) {
      if (texts.length === 0) {
        return [];
      }

      try {
        const { embeddings } = await embedMany({
          model: openai.embedding(modelId),
          values: texts,
          maxRetries: 3,
        });

        for (const embedding of embeddings) {
          if (embedding.length !== dimensions) {
            throw new AppError(
              "PROVIDER_ERROR",
              `Embedding dimension mismatch: expected ${dimensions}, got ${embedding.length}.`,
              502,
            );
          }
        }

        return embeddings;
      } catch (error) {
        if (error instanceof AppError) {
          throw error;
        }
        const detail =
          error instanceof Error
            ? error.message.replace(/sk-[a-zA-Z0-9_-]+/g, "[redacted]")
            : "unknown provider error";
        throw new AppError(
          "PROVIDER_ERROR",
          `Failed to generate embeddings from the configured provider. (${detail})`,
          502,
        );
      }
    },
  };
}

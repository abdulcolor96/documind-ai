import "server-only";

import { createOpenAI } from "@ai-sdk/openai";

import { AppError } from "@/lib/errors";
import { getServerEnv } from "@/lib/env/server";

export function createChatModel() {
  const env = getServerEnv();

  if (!env.AI_PROVIDER_API_KEY) {
    throw new AppError(
      "PROVIDER_ERROR",
      "AI_PROVIDER_API_KEY is required for chat.",
      503,
    );
  }

  const openai = createOpenAI({
    apiKey: env.AI_PROVIDER_API_KEY,
    baseURL: env.AI_PROVIDER_BASE_URL,
  });

  return {
    model: openai(env.AI_CHAT_MODEL),
    modelId: env.AI_CHAT_MODEL,
  };
}

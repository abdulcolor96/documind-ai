import {
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
} from "ai";
import { z } from "zod";

import { jsonError } from "@/lib/api";
import { AppError } from "@/lib/errors";
import { requireWritableUser } from "@/server/auth/session";
import { createChatModel } from "@/server/chat/provider";
import {
  buildGroundingInstructions,
  buildUserPrompt,
  toModelHistory,
} from "@/server/chat/prompt";
import {
  extractLatestUserText,
  persistAssistantMessage,
  prepareChatTurn,
  prepareRegenerateTurn,
  textFromUIMessageParts,
} from "@/server/chat/service";
import { assertSameOriginMutation } from "@/lib/security/request-origin";
import { assertChatRateLimit } from "@/server/rate-limit";

export const maxDuration = 60;

const bodySchema = z.object({
  id: z.string().min(1),
  message: z.unknown().optional(),
  trigger: z.enum(["submit-message", "regenerate-message"]).optional(),
});

export async function POST(request: Request) {
  try {
    assertSameOriginMutation(request);
    const user = await requireWritableUser();
    await assertChatRateLimit(user.id, request);

    const json = await request.json();
    const body = bodySchema.parse(json);

    const turn =
      body.trigger === "regenerate-message"
        ? await prepareRegenerateTurn({
            userId: user.id,
            conversationId: body.id,
          })
        : await prepareChatTurn({
            userId: user.id,
            conversationId: body.id,
            question: extractLatestUserText(body.message),
          });

    let model;
    try {
      model = createChatModel().model;
    } catch (error) {
      await persistAssistantMessage({
        userId: user.id,
        conversationId: turn.conversationId,
        content:
          "The AI provider is not configured. Please set AI_PROVIDER_API_KEY and try again.",
        status: "error",
        citations: [],
      });
      throw error;
    }

    const result = streamText({
      model,
      system: buildGroundingInstructions(turn.chunks.length > 0),
      messages: [
        ...toModelHistory(turn.history),
        {
          role: "user",
          content: buildUserPrompt(turn.question, turn.chunks),
        },
      ],
      abortSignal: request.signal,
      maxRetries: 2,
      maxOutputTokens: 2048,
      providerOptions: {
        openai: {
          // Prefer not retaining chat payloads when the provider supports it.
          store: false,
        },
      },
    });

    // Ensure persistence runs even if the client disconnects mid-stream.
    result.consumeStream();

    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        messageMetadata: ({ part }) => {
          if (part.type === "finish") {
            return { sources: turn.citations };
          }
          if (part.type === "start") {
            return { sources: turn.citations };
          }
        },
        onError: (error) => {
          if (error instanceof AppError) {
            return error.message;
          }
          return "The model provider failed while generating a response.";
        },
        onEnd: async ({ responseMessage, outcome, isAborted }) => {
          const content = textFromUIMessageParts(responseMessage.parts).trim();

          if (outcome.status === "completed" && content && !isAborted) {
            await persistAssistantMessage({
              userId: user.id,
              conversationId: turn.conversationId,
              content,
              status: "complete",
              citations: turn.citations,
            });
            return;
          }

          if (isAborted || outcome.status === "aborted") {
            await persistAssistantMessage({
              userId: user.id,
              conversationId: turn.conversationId,
              content: content || "[Generation stopped]",
              status: "aborted",
              citations: [],
            });
            return;
          }

          await persistAssistantMessage({
            userId: user.id,
            conversationId: turn.conversationId,
            content:
              content ||
              "I could not complete a grounded answer because the provider failed. Please try again.",
            status: "error",
            citations: [],
          });
        },
      }),
    });
  } catch (error) {
    return jsonError(error);
  }
}

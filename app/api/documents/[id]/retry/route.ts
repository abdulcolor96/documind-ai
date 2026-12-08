import { jsonError, jsonOk } from "@/lib/api";
import { assertSameOriginMutation } from "@/lib/security/request-origin";
import { requireWritableUser } from "@/server/auth/session";
import { retryDocumentProcessing } from "@/server/documents/upload";
import { assertUploadRateLimit } from "@/server/rate-limit";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  try {
    assertSameOriginMutation(request);
    const user = await requireWritableUser();
    await assertUploadRateLimit(user.id, request);
    const { id } = await context.params;
    const document = await retryDocumentProcessing(user.id, id);
    return jsonOk({ document });
  } catch (error) {
    return jsonError(error);
  }
}

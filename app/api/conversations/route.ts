import { jsonCreated, jsonError, jsonOk } from "@/lib/api";
import { assertSameOriginMutation } from "@/lib/security/request-origin";
import { requireUser, requireWritableUser } from "@/server/auth/session";
import {
  createConversation,
  listConversations,
} from "@/server/conversations/service";

export async function GET() {
  try {
    const user = await requireUser();
    const conversations = await listConversations(user.id);
    return jsonOk({ conversations });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOriginMutation(request);
    const user = await requireWritableUser();
    const body = await request.json();
    const conversation = await createConversation(user.id, body);
    return jsonCreated({ conversation });
  } catch (error) {
    return jsonError(error);
  }
}

import { jsonCreated, jsonError, jsonOk } from "@/lib/api";
import { assertSameOriginMutation } from "@/lib/security/request-origin";
import { requireUser, requireWritableUser } from "@/server/auth/session";
import {
  createCollection,
  listCollections,
} from "@/server/collections/service";

export async function GET() {
  try {
    const user = await requireUser();
    const collections = await listCollections(user.id);
    return jsonOk({ collections });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOriginMutation(request);
    const user = await requireWritableUser();
    const body = await request.json();
    const collection = await createCollection(user.id, body);
    return jsonCreated({ collection });
  } catch (error) {
    return jsonError(error);
  }
}

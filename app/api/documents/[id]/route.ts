import { jsonError, jsonOk } from "@/lib/api";
import { assertSameOriginMutation } from "@/lib/security/request-origin";
import { requireUser, requireWritableUser } from "@/server/auth/session";
import {
  deleteDocument,
  getDocument,
  updateDocument,
} from "@/server/documents/service";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  try {
    const user = await requireUser();
    const { id } = await context.params;
    const document = await getDocument(user.id, id);
    return jsonOk({ document });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    assertSameOriginMutation(request);
    const user = await requireWritableUser();
    const { id } = await context.params;
    const body = await request.json();
    const document = await updateDocument(user.id, id, body);
    return jsonOk({ document });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    assertSameOriginMutation(request);
    const user = await requireWritableUser();
    const { id } = await context.params;
    const result = await deleteDocument(user.id, id);
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

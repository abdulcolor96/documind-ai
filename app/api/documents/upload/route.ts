import { jsonCreated, jsonError } from "@/lib/api";
import { validationError } from "@/lib/errors";
import { assertSameOriginMutation } from "@/lib/security/request-origin";
import { requireWritableUser } from "@/server/auth/session";
import { uploadDocument } from "@/server/documents/upload";
import { assertUploadRateLimit } from "@/server/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOriginMutation(request);
    const user = await requireWritableUser();
    await assertUploadRateLimit(user.id, request);

    const form = await request.formData();
    const file = form.get("file");
    const collectionIdValue = form.get("collectionId");

    if (!(file instanceof File)) {
      throw validationError("A file is required.");
    }

    const collectionId =
      typeof collectionIdValue === "string" && collectionIdValue.length > 0
        ? collectionIdValue
        : null;

    const document = await uploadDocument({
      userId: user.id,
      file,
      collectionId,
    });

    return jsonCreated({ document });
  } catch (error) {
    return jsonError(error);
  }
}

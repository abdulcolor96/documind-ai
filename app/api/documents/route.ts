import { jsonError, jsonOk } from "@/lib/api";
import { requireUser } from "@/server/auth/session";
import { listDocuments } from "@/server/documents/service";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    const { searchParams } = new URL(request.url);
    const query = Object.fromEntries(searchParams.entries());
    const result = await listDocuments(user.id, query);
    return jsonOk(result);
  } catch (error) {
    return jsonError(error);
  }
}

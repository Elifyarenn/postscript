/** GET /api/mobile/v1/communities — the open communities with membership. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listCommunities } from "@/services/communities";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ communities: await listCommunities({ ...user }) });
  });
}

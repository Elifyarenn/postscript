/** GET /api/mobile/v1/members/mutual — mutual follows, for starting a conversation. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listMutualFollows } from "@/services/social";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ members: await listMutualFollows({ ...user }, 30) });
  });
}

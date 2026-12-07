/** GET /api/mobile/v1/members/:username/following */
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { listFollowing } from "@/services/social";

export async function GET(request: Request, { params }: Params<"username">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    return privateJson({ members: await listFollowing({ ...user }, username) });
  });
}

/** GET /api/mobile/v1/members/:username/followers */
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { listFollowers } from "@/services/social";

export async function GET(request: Request, { params }: Params<"username">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { username } = await params;
    return privateJson({ members: await listFollowers({ ...user }, username) });
  });
}

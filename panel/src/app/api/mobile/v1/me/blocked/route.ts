/** GET /api/mobile/v1/me/blocked — the members this one blocked. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listBlockedMembers } from "@/services/social";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ members: await listBlockedMembers({ ...user }) });
  });
}

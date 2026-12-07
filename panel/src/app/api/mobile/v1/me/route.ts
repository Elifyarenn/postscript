/** GET /api/mobile/v1/me — who is signed in, their settings and the unread counters. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { mobileMe } from "@/services/mobile";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    return privateJson({ me: await mobileMe(user.id) });
  });
}

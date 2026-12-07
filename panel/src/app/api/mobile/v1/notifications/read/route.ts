/** POST /api/mobile/v1/notifications/read — opening the inbox reads everything, as on the web. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { markAllNotificationsRead } from "@/services/notifications";

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    await markAllNotificationsRead({ ...user });
    return privateJson({ ok: true });
  });
}

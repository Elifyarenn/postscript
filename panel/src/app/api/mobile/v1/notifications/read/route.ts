/** POST /api/mobile/v1/notifications/read — opening the inbox reads everything, as on the web. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { markAllNotificationsRead, type InboxScope } from "@/services/notifications";

/** ?app=team narrows to PostScript Team's notifications (D-409), ?app=reader leaves them out (D-411). */
function scopeOf(request: Request): InboxScope {
  const app = new URL(request.url).searchParams.get("app");
  return app === "team" ? "team" : app === "reader" ? "reader" : "all";
}


export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    await markAllNotificationsRead({ ...user }, scopeOf(request));
    return privateJson({ ok: true });
  });
}

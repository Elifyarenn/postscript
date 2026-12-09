/** GET /api/mobile/v1/notifications?before= — the inbox, a page at a time. */
import { cursorParam, handle, intParam, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { encodeCursor } from "@/lib/page-cursor";
import { listNotifications, unreadNotificationCount, type InboxScope } from "@/services/notifications";

/** ?app=team narrows to PostScript Team's notifications (D-409), ?app=reader leaves them out (D-411). */
function scopeOf(request: Request): InboxScope {
  const app = new URL(request.url).searchParams.get("app");
  return app === "team" ? "team" : app === "reader" ? "reader" : "all";
}


export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const limit = intParam(request, "limit", 30, 5, 100);
    const scope = scopeOf(request);
    const [items, unread] = await Promise.all([
      listNotifications({ ...user }, limit, cursorParam(request), scope),
      unreadNotificationCount({ ...user }, scope),
    ]);
    const last = items[items.length - 1];
    return privateJson({
      notifications: items,
      unread,
      nextCursor: items.length === limit && last ? encodeCursor(last.createdAt, "n", last.id) : null,
    });
  });
}

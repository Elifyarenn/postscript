/** GET /api/mobile/v1/notifications?before= — the inbox, a page at a time. */
import { cursorParam, handle, intParam, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { encodeCursor } from "@/lib/page-cursor";
import { listNotifications, unreadNotificationCount } from "@/services/notifications";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const limit = intParam(request, "limit", 30, 5, 100);
    const [items, unread] = await Promise.all([
      listNotifications({ ...user }, limit, cursorParam(request)),
      unreadNotificationCount({ ...user }),
    ]);
    const last = items[items.length - 1];
    return privateJson({
      notifications: items,
      unread,
      nextCursor: items.length === limit && last ? encodeCursor(last.createdAt, "n", last.id) : null,
    });
  });
}

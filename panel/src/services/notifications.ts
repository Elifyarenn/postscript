/**
 * In-panel notifications (`notifications`).
 *
 * The editorial flow already wrote rows here but nothing showed them; the
 * community screens are their first reader (D-089). A notification never
 * carries the content itself, only a pointer to where it can be read, so a
 * removed post does not live on in someone's inbox.
 */
import "server-only";
import { afterCursor, cursorOrder, type PageCursor } from "@/lib/page-cursor";
import { and, count, desc, eq, isNull, lt, not, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { notificationDedupe, notifications } from "@/db/schema";
import { runInBackground } from "@/lib/background";
import type { Executor } from "@/lib/audit";
import type { Actor } from "@/lib/auth/rbac";
import { categoryForKind, dispatchPendingPushes, queuePushAndSend, queuePushBulk, TEAM_KINDS } from "@/services/push";

/**
 * "all": the web inbox. "team": only panel work, for PostScript Team (D-409).
 * "reader": everything but panel work, for PostScript (D-411), so the two
 * apps never show the same notification.
 */
export type InboxScope = "all" | "team" | "reader";

function scopeCondition(scope: InboxScope): SQL | undefined {
  if (scope === "all") return undefined;
  const team = teamKindsCondition();
  return scope === "team" ? team : not(team!);
}

function teamKindsCondition(): SQL | undefined {
  return or(
    ...TEAM_KINDS.map((entry) =>
      entry.exact
        ? eq(notifications.kind, entry.match)
        : // "_" is a LIKE wildcard; escaped so "article_" matches only itself
          sql`${notifications.kind} like ${entry.match.replaceAll("_", "\\_") + "%"}`,
    ),
  );
}

export type NotificationInput = {
  userId: string;
  kind: string;
  title: string;
  body?: string | null;
  href?: string | null;
};

export async function notify(input: NotificationInput, executor: Executor = db): Promise<void> {
  const [row] = await executor
    .insert(notifications)
    .values({
      userId: input.userId,
      kind: input.kind,
      title: input.title,
      body: input.body ?? null,
      href: input.href ?? null,
    })
    .returning({ id: notifications.id });

  // The phone is a second way to the same inbox row (D-406); nothing is queued
  // for a member without a registered device, and a failure stays out of the caller's way
  await queuePushAndSend(
    {
      userId: input.userId,
      eventKey: `n:${row!.id}`,
      category: categoryForKind(input.kind),
      href: input.href ?? null,
      notificationId: row!.id,
    },
    executor,
  );
}

/**
 * Claims each key once (D-411): the table's primary key decides between two
 * runs that meet, the same `ON CONFLICT DO NOTHING` the window mails already
 * use in production (D-336). Returns the keys this call claimed.
 */
export async function claimOnce(keys: string[], executor: Executor = db): Promise<Set<string>> {
  const claimed = new Set<string>();
  for (let start = 0; start < keys.length; start += 500) {
    const rows = await executor
      .insert(notificationDedupe)
      .values(keys.slice(start, start + 500).map((key) => ({ key })))
      .onConflictDoNothing()
      .returning({ key: notificationDedupe.key });
    for (const row of rows) claimed.add(row.key);
  }
  return claimed;
}

export type FanOutInput = Omit<NotificationInput, "userId"> & {
  /** With a key, each member gets this notification at most once, ever. */
  dedupe?: string;
  /** An admin broadcast's text on the lock screen; member content never goes there. */
  pushBody?: string | null;
};

/** One notification to many members, in bulk; the inbox rows and pushes as `notify` writes them. */
export async function notifyMany(userIds: string[], input: FanOutInput, executor: Executor = db): Promise<string[]> {
  let targets = [...new Set(userIds)];
  if (input.dedupe) {
    const claimed = await claimOnce(targets.map((id) => `${input.dedupe}:${id}`), executor);
    targets = targets.filter((id) => claimed.has(`${input.dedupe}:${id}`));
  }
  const delivered: string[] = [];
  for (let start = 0; start < targets.length; start += 500) {
    const rows = await executor
      .insert(notifications)
      .values(
        targets.slice(start, start + 500).map((userId) => ({
          userId,
          kind: input.kind,
          title: input.title,
          body: input.body ?? null,
          href: input.href ?? null,
        })),
      )
      .returning({ id: notifications.id, userId: notifications.userId });
    try {
      await queuePushBulk(
        rows.map((row) => ({
          userId: row.userId,
          eventKey: `n:${row.id}`,
          category: categoryForKind(input.kind),
          href: input.href ?? null,
          notificationId: row.id,
          body: input.pushBody ?? null,
        })),
        executor,
      );
    } catch (error) {
      console.error(`Bulk push queueing failed: ${(error instanceof Error ? error.message : String(error)).split(String.fromCharCode(10))[0]?.slice(0, 200)}`);
    }
    delivered.push(...rows.map((row) => row.userId));
  }
  if (delivered.length > 0) await runInBackground(async () => void (await dispatchPendingPushes({ limit: 500 })));
  return delivered;
}

export async function listNotifications(actor: Actor, limit = 100, before: PageCursor | null = null, scope: InboxScope = "all") {
  return db
    .select({
      id: notifications.id,
      kind: notifications.kind,
      title: notifications.title,
      body: notifications.body,
      href: notifications.href,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
    })
    .from(notifications)
    .where(and(eq(notifications.userId, actor.id), scopeCondition(scope), afterCursor(before, notifications.createdAt, notifications.id, "n")))
    .orderBy(...cursorOrder(notifications.createdAt, notifications.id))
    .limit(limit);
}

export async function unreadNotificationCount(actor: Actor, scope: InboxScope = "all"): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(notifications)
    .where(and(eq(notifications.userId, actor.id), isNull(notifications.readAt), scopeCondition(scope)));
  return row?.value ?? 0;
}

export async function markAllNotificationsRead(actor: Actor, scope: InboxScope = "all"): Promise<void> {
  const now = new Date();
  await db
    .update(notifications)
    .set({ readAt: now, updatedAt: now })
    .where(and(eq(notifications.userId, actor.id), isNull(notifications.readAt), scopeCondition(scope)));
}

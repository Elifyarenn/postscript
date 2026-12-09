/**
 * Mobile push notifications through Expo (D-406).
 *
 * Push is a second delivery channel for what the in-app inbox already holds:
 * every push starts from a `notifications` row or from a direct message, and a
 * failed push leaves the inbox untouched. The outbox (`push_deliveries`) is
 * written next to the event, sent after the response by `runInBackground`, and
 * retried by the cron routes.
 *
 * Lock screens are public: the payload carries a generic title per category
 * and an in-app path, never the post, comment or message text.
 */
import "server-only";
import { and, asc, eq, gt, inArray, isNull, lte, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { notificationPreferences, pushDeliveries, pushDevices, sessions } from "@/db/schema";
import type { Executor } from "@/lib/audit";
import type { Actor } from "@/lib/auth/rbac";
import { runInBackground } from "@/lib/background";
import { env, isProduction } from "@/lib/env";
import { badRequest, notFound } from "@/lib/errors";

export const PUSH_CATEGORIES = ["follows", "reactions", "replies", "messages", "moderation", "editorial", "posts", "magazine"] as const;
export type PushCategory = (typeof PUSH_CATEGORIES)[number];

/** What the lock screen says; deliberately says nothing about the content. */
export const PUSH_TITLES: Record<PushCategory, string> = {
  follows: "Yeni bir takipçin var",
  reactions: "Gönderine yeni bir etkileşim var",
  replies: "Sana yeni bir yanıt ya da bahsetme var",
  messages: "Yeni bir mesajın var",
  moderation: "Bir bildirimin sonuçlandı",
  editorial: "PostScript'ten yeni bir bildirim",
  posts: "Takip ettiğin biri yeni bir gönderi paylaştı",
  magazine: "PostScript'te yeni bir yazı ya da sayı var",
};

/**
 * PostScript Team's categories (D-409). Each category belongs to one app: a
 * reader category is pushed only to reader-app devices, a team category only
 * to Team devices, so the same account on both apps never gets a push twice
 * or in the wrong app.
 */
export const TEAM_PUSH_CATEGORIES = ["team_work", "team_documents", "team_announcements", "team_admin"] as const;
export type TeamPushCategory = (typeof TEAM_PUSH_CATEGORIES)[number];
export type AnyPushCategory = PushCategory | TeamPushCategory;

export const PUSH_APPS = ["reader", "team"] as const;
export type PushApp = (typeof PUSH_APPS)[number];

export const TEAM_PUSH_TITLES: Record<TeamPushCategory, string> = {
  team_work: "Ekip panelinde yeni bir iş var",
  team_documents: "Sözleşme ya da belgelerinle ilgili bir gelişme var",
  team_announcements: "Yeni bir ekip duyurusu var",
  team_admin: "Yönetim kuyruğunda yeni bir kayıt var",
};

export function appForCategory(category: AnyPushCategory): PushApp {
  return (TEAM_PUSH_CATEGORIES as readonly string[]).includes(category) ? "team" : "reader";
}

/** The category's column in notification_preferences. */
const PREFERENCE_COLUMN: Record<AnyPushCategory, keyof typeof notificationPreferences.$inferSelect> = {
  follows: "follows",
  reactions: "reactions",
  replies: "replies",
  messages: "messages",
  moderation: "moderation",
  editorial: "editorial",
  posts: "posts",
  magazine: "magazine",
  team_work: "teamWork",
  team_documents: "teamDocuments",
  team_announcements: "teamAnnouncements",
  team_admin: "teamAdmin",
};

function titleFor(category: AnyPushCategory): string {
  return appForCategory(category) === "team" ? TEAM_PUSH_TITLES[category as TeamPushCategory] : PUSH_TITLES[category as PushCategory];
}

/**
 * Notification kinds that are panel work, by prefix or exact name, with the
 * Team category each goes to. The Team inbox filters on the same list.
 */
export const TEAM_KINDS: { match: string; exact?: boolean; category: TeamPushCategory }[] = [
  { match: "article.", category: "team_work" },
  { match: "article_", category: "team_work" },
  { match: "topic.", category: "team_work" },
  { match: "issue.", category: "team_work" },
  { match: "illustration.", category: "team_work" },
  { match: "signed_contract.", category: "team_documents" },
  { match: "contract.", category: "team_documents" },
  { match: "document.", category: "team_documents" },
  { match: "announcement.", category: "team_announcements" },
  { match: "illustration_uploaded", exact: true, category: "team_admin" },
  { match: "moderation.report", exact: true, category: "team_admin" },
  { match: "application.", category: "team_admin" },
  { match: "admin.", category: "team_admin" },
];

export function teamCategoryForKind(kind: string): TeamPushCategory | null {
  for (const entry of TEAM_KINDS) {
    if (entry.exact ? kind === entry.match : kind.startsWith(entry.match)) return entry.category;
  }
  return null;
}

/** Panel work goes to Team; everything else stays with the reader app. Unknown kinds are editorial. */
export function categoryForKind(kind: string): AnyPushCategory {
  const team = teamCategoryForKind(kind);
  if (team) return team;
  if (kind === "social.follow") return "follows";
  if (kind === "social.like" || kind === "social.repost") return "reactions";
  if (kind === "social.reply" || kind === "social.mention") return "replies";
  if (kind === "social.direct_message") return "messages";
  if (kind === "social.comment") return "replies";
  if (kind === "social.post") return "posts";
  if (kind.startsWith("magazine.")) return "magazine";
  if (kind.startsWith("moderation.")) return "moderation";
  return "editorial";
}

/**
 * Only in-app paths the mobile app knows how to open travel in a push. Anything
 * else (a panel page, an outside address) is dropped and the app opens the inbox.
 */
const PUSHABLE_PATH = /^\/(social\/posts\/[0-9a-f-]{36}|social\/u\/[a-z0-9_.]{1,40}|social\/messages\/[a-z0-9_.]{1,40}|social\/communities\/[a-z0-9-]{1,80}|magazine\/articles\/[a-z0-9-]{1,200}|magazine\/issues\/\d{1,9}(\/oku(\?s=[0-9a-f-]{36})?)?|social\/notifications)$/;

/**
 * Panel pages PostScript Team opens (D-409). The app maps each to its own
 * screen and asks the server again whether the member may see it.
 */
const TEAM_PUSHABLE_PATH =
  /^\/(writer(\/(articles(\/[0-9a-f-]{36})?|topics|agreement|announcements))?|editor(\/(articles(\/[0-9a-f-]{36})?|topics|issues|announcements|mail|media))?|admin(\/(applications|cizimler|audit|announcements|community\/reports|users\/[0-9a-f-]{36}|agreements(\/imza)?|mail))?|cizer(\/cizimler)?)$/;

export function pushableHref(href: string | null | undefined, app: PushApp = "reader"): string | null {
  if (!href) return null;
  return (app === "team" ? TEAM_PUSHABLE_PATH : PUSHABLE_PATH).test(href) ? href : null;
}

/* ------------------------------------------------------------------ */
/* Preferences                                                         */
/* ------------------------------------------------------------------ */

export type PushPreferences = Record<PushCategory, boolean>;

const ALL_ON: PushPreferences = {
  follows: true,
  reactions: true,
  replies: true,
  messages: true,
  moderation: true,
  editorial: true,
  posts: true,
  magazine: true,
};

export async function getPushPreferences(actor: Actor): Promise<PushPreferences> {
  const [row] = await db
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, actor.id))
    .limit(1);
  if (!row) return { ...ALL_ON };
  return {
    follows: row.follows,
    reactions: row.reactions,
    replies: row.replies,
    messages: row.messages,
    moderation: row.moderation,
    editorial: row.editorial,
    posts: row.posts,
    magazine: row.magazine,
  };
}

/** The two D-411 switches are optional: app builds from before them send six keys and keep working. */
const NEWER_CATEGORIES: readonly PushCategory[] = ["posts", "magazine"];

export const pushPreferencesSchema = z.strictObject(
  Object.fromEntries(
    PUSH_CATEGORIES.map((key) => [key, NEWER_CATEGORIES.includes(key) ? z.boolean().optional() : z.boolean()]),
  ) as Record<PushCategory, z.ZodBoolean>,
);

export async function setPushPreferences(actor: Actor, rawInput: unknown): Promise<PushPreferences> {
  const parsed = pushPreferencesSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw badRequest("Bildirim tercihleri geçersiz.", z.flattenError(parsed.error).fieldErrors);
  }
  const now = new Date();
  const values: PushPreferences = { ...(await getPushPreferences(actor)), ...parsed.data };
  // Insert-or-update in two plain statements rather than an upsert: the same
  // code then behaves alike on PGlite and postgres.js (D-078)
  const updated = await db
    .update(notificationPreferences)
    .set({ ...values, updatedAt: now })
    .where(eq(notificationPreferences.userId, actor.id))
    .returning({ userId: notificationPreferences.userId });
  if (updated.length === 0) {
    await db.insert(notificationPreferences).values({ userId: actor.id, ...values });
  }
  // Turning a category off also drops what was still waiting to be sent for it
  const off = PUSH_CATEGORIES.filter((key) => !values[key]);
  if (off.length > 0) {
    await db
      .update(pushDeliveries)
      .set({ status: "failed", lastError: "preference_off", updatedAt: now })
      .where(
        and(
          eq(pushDeliveries.userId, actor.id),
          eq(pushDeliveries.status, "pending"),
          inArray(pushDeliveries.category, off),
        ),
      );
  }
  return values;
}

export type TeamPushPreferences = Record<TeamPushCategory, boolean>;

export const teamPushPreferencesSchema = z.strictObject(
  Object.fromEntries(TEAM_PUSH_CATEGORIES.map((key) => [key, z.boolean()])) as Record<TeamPushCategory, z.ZodBoolean>,
);

/** Team's switches; a missing row means everything on. The reader switches are left alone. */
export async function getTeamPushPreferences(actor: Actor): Promise<TeamPushPreferences> {
  const [row] = await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, actor.id)).limit(1);
  return {
    team_work: row?.teamWork ?? true,
    team_documents: row?.teamDocuments ?? true,
    team_announcements: row?.teamAnnouncements ?? true,
    team_admin: row?.teamAdmin ?? true,
  };
}

export async function setTeamPushPreferences(actor: Actor, rawInput: unknown): Promise<TeamPushPreferences> {
  const parsed = teamPushPreferencesSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw badRequest("Bildirim tercihleri geçersiz.", z.flattenError(parsed.error).fieldErrors);
  }
  const now = new Date();
  const values = {
    teamWork: parsed.data.team_work,
    teamDocuments: parsed.data.team_documents,
    teamAnnouncements: parsed.data.team_announcements,
    teamAdmin: parsed.data.team_admin,
  };
  const updated = await db
    .update(notificationPreferences)
    .set({ ...values, updatedAt: now })
    .where(eq(notificationPreferences.userId, actor.id))
    .returning({ userId: notificationPreferences.userId });
  if (updated.length === 0) await db.insert(notificationPreferences).values({ userId: actor.id, ...values });
  const off = TEAM_PUSH_CATEGORIES.filter((key) => !parsed.data[key]);
  if (off.length > 0) {
    await db
      .update(pushDeliveries)
      .set({ status: "failed", lastError: "preference_off", updatedAt: now })
      .where(and(eq(pushDeliveries.userId, actor.id), eq(pushDeliveries.status, "pending"), inArray(pushDeliveries.category, off)));
  }
  return parsed.data;
}

/* ------------------------------------------------------------------ */
/* Devices                                                             */
/* ------------------------------------------------------------------ */

/** Expo push tokens look like ExponentPushToken[…] or ExpoPushToken[…]. */
export const pushDeviceSchema = z.strictObject({
  token: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/, "Geçersiz bildirim anahtarı."),
  platform: z.enum(["ios", "android"]),
  appVersion: z.string().max(40).nullable().optional(),
  /** Absent from the first reader builds, which therefore register as the reader app. */
  app: z.enum(PUSH_APPS).optional(),
});

/**
 * Registers this installation for the signed-in member. A token seen before
 * (reinstall, account switch on the same phone) moves to the new owner and
 * session: one phone never receives two members' pushes.
 */
export async function registerPushDevice(
  actor: Actor,
  sessionId: string,
  rawInput: unknown,
): Promise<{ id: string }> {
  const parsed = pushDeviceSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw badRequest("Cihaz bilgisi geçersiz.", z.flattenError(parsed.error).fieldErrors);
  }
  const now = new Date();
  const values = {
    userId: actor.id,
    sessionId,
    platform: parsed.data.platform,
    app: parsed.data.app ?? "reader",
    appVersion: parsed.data.appVersion ?? null,
    lastRegisteredAt: now,
    revokedAt: null,
    updatedAt: now,
  };
  const [previous] = await db
    .select({ id: pushDevices.id, userId: pushDevices.userId })
    .from(pushDevices)
    .where(eq(pushDevices.expoToken, parsed.data.token))
    .limit(1);
  if (previous) {
    if (previous.userId !== actor.id) {
      // Another member signed in on this phone: what was still queued for the
      // previous owner must never reach the new one
      await db
        .update(pushDeliveries)
        .set({ status: "failed", lastError: "owner_changed", updatedAt: now })
        .where(
          and(
            eq(pushDeliveries.deviceId, previous.id),
            inArray(pushDeliveries.status, ["pending", "processing"]),
          ),
        );
    }
    await db.update(pushDevices).set(values).where(eq(pushDevices.id, previous.id));
    return { id: previous.id };
  }

  const [created] = await db
    .insert(pushDevices)
    .values({ ...values, expoToken: parsed.data.token })
    .returning({ id: pushDevices.id });
  return { id: created!.id };
}

/** Stops pushes to one token of this member (push permission turned off in the app). */
export async function unregisterPushDevice(actor: Actor, rawToken: unknown): Promise<void> {
  const parsed = pushDeviceSchema.shape.token.safeParse(rawToken);
  if (!parsed.success) throw notFound("Cihaz bulunamadı.");
  await db
    .update(pushDevices)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(pushDevices.expoToken, parsed.data), eq(pushDevices.userId, actor.id)));
}

/** Logout: every device registered through this session goes quiet. */
export async function revokeDevicesOfSession(sessionId: string, ownerId?: string): Promise<void> {
  await db
    .update(pushDevices)
    .set({ revokedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(pushDevices.sessionId, sessionId),
        isNull(pushDevices.revokedAt),
        // A session id from a request body only ever touches the caller's own devices
        ownerId ? eq(pushDevices.userId, ownerId) : undefined,
      ),
    );
}

/* ------------------------------------------------------------------ */
/* Queueing                                                            */
/* ------------------------------------------------------------------ */

export type PushEvent = {
  userId: string;
  /** Unique per event: `n:<notification id>` or `dm:<message id>`. */
  eventKey: string;
  category: AnyPushCategory;
  href: string | null;
  notificationId?: string | null;
  /** An admin broadcast's own text (D-411); never set for member content. */
  body?: string | null;
};

/**
 * Writes one outbox row per live device whose owner wants this category.
 * Runs inside the caller's transaction when given one, so a rolled-back
 * notification never leaves a push behind.
 */
export async function queuePush(event: PushEvent, executor: Executor = db): Promise<number> {
  const devices = await executor
    .select({ id: pushDevices.id })
    .from(pushDevices)
    .innerJoin(sessions, eq(pushDevices.sessionId, sessions.id))
    .where(
      and(
        eq(pushDevices.userId, event.userId),
        // Only the app this kind of event belongs to (D-409)
        eq(pushDevices.app, appForCategory(event.category)),
        isNull(pushDevices.revokedAt),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    );
  if (devices.length === 0) return 0;

  const [prefs] = await executor
    .select()
    .from(notificationPreferences)
    .where(eq(notificationPreferences.userId, event.userId))
    .limit(1);
  if (prefs && !prefs[PREFERENCE_COLUMN[event.category]]) return 0;

  // Checked first and inserted plainly: no ON CONFLICT clause, so PGlite and
  // postgres.js agree (D-078); the unique index is the guarantee behind it
  const already = await executor
    .select({ deviceId: pushDeliveries.deviceId })
    .from(pushDeliveries)
    .where(
      and(
        eq(pushDeliveries.eventKey, event.eventKey),
        inArray(
          pushDeliveries.deviceId,
          devices.map((device) => device.id),
        ),
      ),
    );
  const done = new Set(already.map((row) => row.deviceId));
  const fresh = devices.filter((device) => !done.has(device.id));
  if (fresh.length === 0) return 0;

  await executor.insert(pushDeliveries).values(
    fresh.map((device) => ({
      deviceId: device.id,
      userId: event.userId,
      eventKey: event.eventKey,
      notificationId: event.notificationId ?? null,
      category: event.category,
      title: titleFor(event.category),
      body: event.body ?? null,
      href: pushableHref(event.href, appForCategory(event.category)),
    })),
  );
  return fresh.length;
}

/**
 * The same as `queuePush` for many members at once (D-411): a new issue or a
 * broadcast reaches hundreds of members, and three queries per member would
 * outlast the function. Devices, preferences and earlier rows are each read
 * once for the whole batch.
 */
export async function queuePushBulk(events: PushEvent[], executor: Executor = db): Promise<number> {
  let queued = 0;
  for (let start = 0; start < events.length; start += 500) {
    const chunk = events.slice(start, start + 500);
    const userIds = [...new Set(chunk.map((event) => event.userId))];
    const devices = await executor
      .select({ id: pushDevices.id, userId: pushDevices.userId, app: pushDevices.app })
      .from(pushDevices)
      .innerJoin(sessions, eq(pushDevices.sessionId, sessions.id))
      .where(
        and(
          inArray(pushDevices.userId, userIds),
          isNull(pushDevices.revokedAt),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, new Date()),
        ),
      );
    if (devices.length === 0) continue;
    const prefs = await executor.select().from(notificationPreferences).where(inArray(notificationPreferences.userId, userIds));
    const prefOf = new Map(prefs.map((row) => [row.userId, row]));
    const already = await executor
      .select({ deviceId: pushDeliveries.deviceId, eventKey: pushDeliveries.eventKey })
      .from(pushDeliveries)
      .where(
        and(
          inArray(pushDeliveries.eventKey, chunk.map((event) => event.eventKey)),
          inArray(pushDeliveries.deviceId, devices.map((device) => device.id)),
        ),
      );
    const done = new Set(already.map((row) => `${row.eventKey}|${row.deviceId}`));
    const rows = chunk.flatMap((event) => {
      const app = appForCategory(event.category);
      const pref = prefOf.get(event.userId);
      if (pref && !pref[PREFERENCE_COLUMN[event.category]]) return [];
      return devices
        .filter((device) => device.userId === event.userId && device.app === app && !done.has(`${event.eventKey}|${device.id}`))
        .map((device) => ({
          deviceId: device.id,
          userId: event.userId,
          eventKey: event.eventKey,
          notificationId: event.notificationId ?? null,
          category: event.category,
          title: titleFor(event.category),
          body: event.body ?? null,
          href: pushableHref(event.href, app),
        }));
    });
    if (rows.length > 0) await executor.insert(pushDeliveries).values(rows);
    queued += rows.length;
  }
  return queued;
}

/** Queues and asks for a send once the response is out. Never throws. */
export async function queuePushAndSend(event: PushEvent, executor: Executor = db): Promise<void> {
  try {
    // A savepoint: a failed push query (e.g. before migration 0077 is applied,
    // or a duplicate-key race) must not abort the caller's own transaction,
    // which would otherwise lose the notification or message itself
    const queued = await executor.transaction((tx) => queuePush(event, tx));
    if (queued > 0) await runInBackground(async () => void (await dispatchPendingPushes({ limit: 50 })));
  } catch (error) {
    const reason = (error instanceof Error ? error.message : String(error)).split("\n")[0];
    console.error(`Push queueing failed: ${reason?.slice(0, 200)}`);
  }
}

/* ------------------------------------------------------------------ */
/* Sending                                                             */
/* ------------------------------------------------------------------ */

export type ExpoMessage = {
  to: string;
  title: string;
  body?: string;
  sound: "default";
  /** Android groups notifications by channel; the apps create one per category (D-411). */
  channelId?: string;
  data: { href: string | null; notificationId: string | null; category?: string };
};

/** Expo's per-message answer: ok, or an error with a reason code. */
export type ExpoTicket = { status: "ok"; id?: string } | { status: "error"; message?: string; details?: { error?: string } };

export type PushSender = (messages: ExpoMessage[]) => Promise<ExpoTicket[]>;

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

/** The real sender; only production talks to Expo, everywhere else sends nothing. */
const expoSender: PushSender = async (messages) => {
  if (!isProduction()) return messages.map(() => ({ status: "error", details: { error: "NotProduction" } }));
  const token = env().EXPO_ACCESS_TOKEN;
  const response = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(messages),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Expo push HTTP ${response.status}`);
  const body = (await response.json()) as { data?: ExpoTicket[] };
  return body.data ?? [];
};

let senderOverride: PushSender | null = null;

/** Only for tests. */
export function setPushSender(sender: PushSender | null): void {
  senderOverride = sender;
}

export const PUSH_MAX_ATTEMPTS = 5;
const PUSH_RETRY_MS = [60_000, 300_000, 1_800_000, 7_200_000] as const;
const PUSH_LOCK_MS = 5 * 60_000;

export type PushDispatchResult = { sent: number; retrying: number; failed: number };

/**
 * Sends what is due. Rows are claimed by moving them to `processing` first, so
 * two overlapping runs cannot send the same row; a run that died mid-way frees
 * its rows again after `PUSH_LOCK_MS`.
 */
export async function dispatchPendingPushes({ limit = 100 }: { limit?: number } = {}): Promise<PushDispatchResult> {
  const now = new Date();
  const result: PushDispatchResult = { sent: 0, retrying: 0, failed: 0 };

  const isDue = () =>
    or(
      and(eq(pushDeliveries.status, "pending"), lte(pushDeliveries.nextAttemptAt, now)),
      and(eq(pushDeliveries.status, "processing"), lt(pushDeliveries.updatedAt, new Date(now.getTime() - PUSH_LOCK_MS))),
    );
  const due = await db
    .select({ id: pushDeliveries.id })
    .from(pushDeliveries)
    .where(isDue())
    .orderBy(asc(pushDeliveries.nextAttemptAt))
    .limit(limit);
  if (due.length === 0) return result;

  const claimed = await db
    .update(pushDeliveries)
    .set({ status: "processing", attempts: sql`${pushDeliveries.attempts} + 1`, updatedAt: now })
    .where(
      and(
        inArray(
          pushDeliveries.id,
          due.map((row) => row.id),
        ),
        // The due test again, in the UPDATE itself: Postgres re-checks it on a
        // row another run has just claimed, so only one run gets each row
        isDue(),
      ),
    )
    .returning({
      id: pushDeliveries.id,
      userId: pushDeliveries.userId,
      deviceId: pushDeliveries.deviceId,
      title: pushDeliveries.title,
      body: pushDeliveries.body,
      category: pushDeliveries.category,
      href: pushDeliveries.href,
      notificationId: pushDeliveries.notificationId,
      attempts: pushDeliveries.attempts,
    });
  if (claimed.length === 0) return result;

  // A device signed out since queueing gets nothing
  const devices = await db
    .select({ id: pushDevices.id, token: pushDevices.expoToken, userId: pushDevices.userId, app: pushDevices.app })
    .from(pushDevices)
    // The session must still be the device owner's own
    .innerJoin(sessions, and(eq(pushDevices.sessionId, sessions.id), eq(sessions.userId, pushDevices.userId)))
    .where(
      and(
        inArray(
          pushDevices.id,
          claimed.map((row) => row.deviceId),
        ),
        isNull(pushDevices.revokedAt),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
      ),
    );
  const tokenOf = new Map(devices.map((device) => [device.id, device.token]));
  const ownerOf = new Map(devices.map((device) => [device.id, device.userId]));
  const appOf = new Map(devices.map((device) => [device.id, device.app]));
  // A delivery goes only to a device its own member still holds
  const deliverable = (row: (typeof claimed)[number]) => tokenOf.has(row.deviceId) && ownerOf.get(row.deviceId) === row.userId;

  const sendable = claimed.filter(deliverable);
  const orphaned = claimed.filter((row) => !deliverable(row));
  if (orphaned.length > 0) {
    await db
      .update(pushDeliveries)
      .set({ status: "failed", lastError: "device_inactive", updatedAt: now })
      .where(
        inArray(
          pushDeliveries.id,
          orphaned.map((row) => row.id),
        ),
      );
    result.failed += orphaned.length;
  }

  const sender = senderOverride ?? expoSender;
  // One request never mixes the two apps: they are separate Expo projects, and
  // Expo refuses a batch whose tokens belong to different projects (D-409).
  // Expo also takes at most 100 messages per request.
  const batches: (typeof sendable)[] = [];
  for (const app of PUSH_APPS) {
    const ofApp = sendable.filter((row) => appOf.get(row.deviceId) === app);
    for (let start = 0; start < ofApp.length; start += 100) batches.push(ofApp.slice(start, start + 100));
  }
  for (const batch of batches) {
    let tickets: ExpoTicket[];
    try {
      tickets = await sender(
        batch.map((row) => ({
          to: tokenOf.get(row.deviceId)!,
          title: row.title,
          ...(row.body ? { body: row.body } : {}),
          sound: "default",
          channelId: row.category,
          data: { href: row.href, notificationId: row.notificationId, category: row.category },
        })),
      );
    } catch (error) {
      const reason = (error instanceof Error ? error.message : "send failed").slice(0, 200);
      tickets = batch.map(() => ({ status: "error", message: reason }));
    }

    for (const [index, row] of batch.entries()) {
      const ticket = tickets[index] ?? { status: "error", message: "no ticket" };
      if (ticket.status === "ok") {
        await db
          .update(pushDeliveries)
          .set({ status: "sent", sentAt: new Date(), ticketId: ticket.id ?? null, lastError: null, updatedAt: new Date() })
          .where(eq(pushDeliveries.id, row.id));
        result.sent += 1;
        continue;
      }
      const code = ticket.details?.error ?? "error";
      // A dead token is retired at once; retrying it only costs requests
      if (code === "DeviceNotRegistered") {
        await db
          .update(pushDevices)
          .set({ revokedAt: new Date(), updatedAt: new Date() })
          .where(eq(pushDevices.id, row.deviceId));
      }
      const permanent =
        code === "DeviceNotRegistered" || code === "NotProduction" || code === "InvalidCredentials" || row.attempts >= PUSH_MAX_ATTEMPTS;
      if (permanent) {
        await db
          .update(pushDeliveries)
          .set({ status: "failed", lastError: code.slice(0, 80), updatedAt: new Date() })
          .where(eq(pushDeliveries.id, row.id));
        result.failed += 1;
      } else {
        const delay = PUSH_RETRY_MS[Math.min(row.attempts - 1, PUSH_RETRY_MS.length - 1)]!;
        await db
          .update(pushDeliveries)
          .set({
            status: "pending",
            lastError: code.slice(0, 80),
            nextAttemptAt: new Date(Date.now() + delay),
            updatedAt: new Date(),
          })
          .where(eq(pushDeliveries.id, row.id));
        result.retrying += 1;
      }
    }
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Receipts                                                            */
/* ------------------------------------------------------------------ */

/** Expo's later answer for one ticket: what APNs/FCM made of the message. */
export type ExpoReceipt = { status: "ok" } | { status: "error"; message?: string; details?: { error?: string } };
export type ReceiptFetcher = (ticketIds: string[]) => Promise<Record<string, ExpoReceipt>>;

const EXPO_RECEIPTS_URL = "https://exp.host/--/api/v2/push/getReceipts";
/** Receipts appear after a while and Expo keeps them for a day. */
const RECEIPT_DELAY_MS = 15 * 60_000;
const RECEIPT_TTL_MS = 24 * 3_600_000;

const expoReceipts: ReceiptFetcher = async (ids) => {
  if (!isProduction() || ids.length === 0) return {};
  const token = env().EXPO_ACCESS_TOKEN;
  const response = await fetch(EXPO_RECEIPTS_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ ids }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Expo receipts HTTP ${response.status}`);
  const body = (await response.json()) as { data?: Record<string, ExpoReceipt> };
  return body.data ?? {};
};

let receiptOverride: ReceiptFetcher | null = null;

/** Only for tests. */
export function setReceiptFetcher(fetcher: ReceiptFetcher | null): void {
  receiptOverride = fetcher;
}

export type ReceiptCheckResult = { delivered: number; failed: number; unknown: number };

/**
 * Asks Expo what became of accepted messages. `sent` only means Expo took
 * the message; the receipt says whether Apple/Google did: `delivered`, or
 * `failed` with the reason, and a dead token retires its device. A ticket
 * whose receipt never came within Expo's day is closed as unknown.
 */
export async function checkPushReceipts({ limit = 1000, now = new Date() }: { limit?: number; now?: Date } = {}): Promise<ReceiptCheckResult> {
  const result: ReceiptCheckResult = { delivered: 0, failed: 0, unknown: 0 };
  const rows = await db
    .select({ id: pushDeliveries.id, deviceId: pushDeliveries.deviceId, ticketId: pushDeliveries.ticketId, sentAt: pushDeliveries.sentAt })
    .from(pushDeliveries)
    .where(
      and(
        eq(pushDeliveries.status, "sent"),
        isNull(pushDeliveries.receiptCheckedAt),
        lte(pushDeliveries.sentAt, new Date(now.getTime() - RECEIPT_DELAY_MS)),
      ),
    )
    .orderBy(asc(pushDeliveries.sentAt))
    .limit(limit);
  if (rows.length === 0) return result;

  const ids = rows.flatMap((row) => (row.ticketId ? [row.ticketId] : []));
  const receipts = ids.length > 0 ? await (receiptOverride ?? expoReceipts)(ids) : {};

  for (const row of rows) {
    const receipt = row.ticketId ? receipts[row.ticketId] : undefined;
    if (!receipt) {
      const expired = !row.ticketId || (row.sentAt && now.getTime() - row.sentAt.getTime() > RECEIPT_TTL_MS);
      if (expired) {
        await db.update(pushDeliveries).set({ receiptCheckedAt: now, updatedAt: now }).where(eq(pushDeliveries.id, row.id));
        result.unknown += 1;
      }
      continue;
    }
    if (receipt.status === "ok") {
      await db
        .update(pushDeliveries)
        .set({ status: "delivered", receiptCheckedAt: now, updatedAt: now })
        .where(eq(pushDeliveries.id, row.id));
      result.delivered += 1;
      continue;
    }
    const code = (receipt.details?.error ?? "receipt_error").slice(0, 80);
    if (code === "DeviceNotRegistered") {
      await db.update(pushDevices).set({ revokedAt: now, updatedAt: now }).where(eq(pushDevices.id, row.deviceId));
    }
    await db
      .update(pushDeliveries)
      .set({ status: "failed", lastError: code, receiptCheckedAt: now, updatedAt: now })
      .where(eq(pushDeliveries.id, row.id));
    result.failed += 1;
  }
  return result;
}

/** Postgres "undefined_table", as postgres.js and PGlite report it (possibly wrapped by Drizzle). */
function isMissingTable(error: unknown): boolean {
  const code = (value: unknown) => (value && typeof value === "object" ? (value as { code?: unknown }).code : undefined);
  return code(error) === "42P01" || code((error as { cause?: unknown } | null)?.cause) === "42P01";
}

/**
 * Account deletion: the member's devices, outbox and preferences. Before
 * migration 0077 the tables do not exist, so there is nothing to delete; that
 * one error is tolerated, so deleting an account never breaks on a code-first
 * deploy. Any other error still fails the deletion.
 */
export async function forgetPushData(userId: string): Promise<void> {
  try {
    await db.delete(pushDeliveries).where(eq(pushDeliveries.userId, userId));
    await db.delete(pushDevices).where(eq(pushDevices.userId, userId));
    await db.delete(notificationPreferences).where(eq(notificationPreferences.userId, userId));
  } catch (error) {
    if (!isMissingTable(error)) throw error;
  }
}

export const PUSH_RETENTION_DAYS = 30;

/** Housekeeping: delivered or abandoned rows go after 30 days, retired devices after 90. */
export async function prunePushData(now: Date = new Date()): Promise<number> {
  const deliveries = await db
    .delete(pushDeliveries)
    .where(
      and(
        inArray(pushDeliveries.status, ["sent", "delivered", "failed"]),
        lt(pushDeliveries.updatedAt, new Date(now.getTime() - PUSH_RETENTION_DAYS * 86_400_000)),
      ),
    )
    .returning({ id: pushDeliveries.id });
  const devices = await db
    .delete(pushDevices)
    .where(lt(pushDevices.revokedAt, new Date(now.getTime() - 90 * 86_400_000)))
    .returning({ id: pushDevices.id });
  return deliveries.length + devices.length;
}

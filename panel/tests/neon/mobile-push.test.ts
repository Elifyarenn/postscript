/**
 * Migration 0077 and the push outbox on real PostgreSQL (postgres.js, a Neon
 * branch copied from production). PGlite runs one statement at a time, so
 * worker races, driver-specific SQL and the upgrade of a populated database
 * can only be shown here.
 *
 * NEON_PHASE=pre  — before 0077: records the schema of the existing tables and
 *                   shows the new code does not break notifications.
 * NEON_PHASE=post — after 0077: the schema of the existing tables is unchanged,
 *                   and races, account isolation and cursors hold.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq, inArray, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "@/db/schema";
import { closeDatabase, db, setDatabase, type Database } from "@/db/client";
import { notifications, pushDeliveries, pushDevices, sessions, users } from "@/db/schema";
import { createSessionRecord } from "@/lib/auth/session";
import { setBackgroundRunner } from "@/lib/background";
import { encodeCursor } from "@/lib/page-cursor";
import { listNotifications, notify } from "@/services/notifications";
import {
  checkPushReceipts,
  dispatchPendingPushes,
  prunePushData,
  registerPushDevice,
  setPushSender,
  setReceiptFetcher,
  type ExpoMessage,
} from "@/services/push";
import { listRecentArticles } from "@/services/public";
import { anonymiseUser } from "@/services/users";
import { createUser } from "../helpers/factories";

const URL_ = process.env.NEON_TEST_DATABASE_URL ?? "";
const PHASE = process.env.NEON_PHASE ?? "";
const SNAPSHOT = process.env.NEON_SNAPSHOT_FILE ?? "";
const PRODUCTION_ENDPOINT = "ep-frosty-truth-b1j84um8";
const run = URL_ !== "" && !URL_.includes(PRODUCTION_ENDPOINT);
const RUN_ID = Date.now().toString(36);

let client: postgres.Sql | null = null;

beforeAll(() => {
  if (!run) return;
  // Up to ten connections, so parallel workers really run side by side
  client = postgres(URL_, { max: 10, prepare: false });
  setDatabase(drizzle(client, { schema }) as unknown as Database, async () => {
    await client?.end();
  });
  setBackgroundRunner(async () => {});
});

afterAll(async () => {
  setPushSender(null);
  setReceiptFetcher(null);
  setBackgroundRunner(null);
  if (run) await closeDatabase();
});

const actor = (user: schema.User) => ({ id: user.id, role: user.role, isBanned: false }) as never;

async function testUser(label: string): Promise<schema.User> {
  const user = await createUser({ email: `neon-${RUN_ID}-${label}@example.invalid` });
  await db.update(users).set({ username: `n${RUN_ID}${label}`.slice(0, 30) }).where(eq(users.id, user.id));
  return user;
}

/** Columns, constraints and indexes of every table that existed before 0077. */
async function schemaOfExistingTables(): Promise<string[]> {
  const columns = await db.execute<{ line: string }>(sql`
    select table_name || '.' || column_name || ':' || data_type || ':' || is_nullable || ':' || coalesce(column_default, '') as line
    from information_schema.columns
    where table_schema = 'public' and table_name not in ('push_devices', 'push_deliveries', 'notification_preferences')`);
  const constraints = await db.execute<{ line: string }>(sql`
    select conrelid::regclass::text || ':' || conname || ':' || pg_get_constraintdef(oid) as line
    from pg_constraint
    where connamespace = 'public'::regnamespace
      and conrelid::regclass::text not in ('push_devices', 'push_deliveries', 'notification_preferences')`);
  const indexes = await db.execute<{ line: string }>(sql`
    select tablename || ':' || indexname || ':' || indexdef as line
    from pg_indexes
    where schemaname = 'public' and tablename not in ('push_devices', 'push_deliveries', 'notification_preferences')`);
  return [...columns, ...constraints, ...indexes].map((row) => row.line).sort();
}

describe.runIf(run && PHASE === "pre")("before migration 0077", () => {
  it("is a branch at ledger 76 without the push tables", async () => {
    const [ledger] = await db.execute<{ count: string }>(sql`select count(*)::text as count from drizzle.__drizzle_migrations`);
    expect(ledger!.count).toBe("76");
    const [table] = await db.execute<{ name: string | null }>(sql`select to_regclass('public.push_devices')::text as name`);
    expect(table!.name).toBeNull();
    if (SNAPSHOT) writeFileSync(SNAPSHOT, JSON.stringify(await schemaOfExistingTables()));
  });

  it("still writes a notification inside a transaction when the push tables are missing", async () => {
    const ada = await testUser("pre");
    await db.transaction(async (tx) => {
      await notify({ userId: ada.id, kind: "social.follow", title: "Yeni takipçi", href: null }, tx);
    });
    const rows = await db.select().from(notifications).where(eq(notifications.userId, ada.id));
    expect(rows).toHaveLength(1);
  });

  it("deletes an account and closes its sessions without the push tables", async () => {
    const gone = await testUser("del");
    await createSessionRecord({ userId: gone.id, ip: null, userAgent: "neon-test" });
    await anonymiseUser(gone.id);
    const open = await db.select().from(sessions).where(eq(sessions.userId, gone.id));
    expect(open.length).toBeGreaterThan(0);
    expect(open.every((row) => row.revokedAt !== null)).toBe(true);
  });

  it("lets the push worker fail loudly, for the cron route to report", async () => {
    await expect(dispatchPendingPushes()).rejects.toThrow();
  });
});

describe.runIf(run && PHASE === "post")("after migration 0077", () => {
  it("added only the three push tables; every existing table is exactly as before", async () => {
    const [ledger] = await db.execute<{ count: string }>(sql`select count(*)::text as count from drizzle.__drizzle_migrations`);
    expect(ledger!.count).toBe("77");
    for (const name of ["push_devices", "push_deliveries", "notification_preferences"]) {
      const [row] = await db.execute<{ name: string | null }>(sql`select to_regclass(${`public.${name}`})::text as name`);
      expect(row!.name).toBe(name);
    }
    expect(SNAPSHOT).not.toBe("");
    const before = JSON.parse(readFileSync(SNAPSHOT, "utf8")) as string[];
    expect(await schemaOfExistingTables()).toEqual(before);
  });

  it("sends each delivery exactly once when eight workers race", async () => {
    const ada = await testUser("race");
    const login = await createSessionRecord({ userId: ada.id, ip: null, userAgent: "neon-test" });
    const token = `ExponentPushToken[race${RUN_ID}abcdefgh]`;
    await registerPushDevice(actor(ada), login.sessionId, { token, platform: "ios" });
    for (let index = 0; index < 60; index += 1) {
      await notify({ userId: ada.id, kind: "social.follow", title: `t${index}`, href: null });
    }
    const delivered: ExpoMessage[] = [];
    setPushSender(async (messages) => {
      // A slow provider widens the window in which a second worker could grab the same rows
      await new Promise((resolve) => setTimeout(resolve, 150));
      delivered.push(...messages);
      return messages.map((_, index) => ({ status: "ok" as const, id: `ticket-${RUN_ID}-${delivered.length + index}` }));
    });
    // Rounds of eight parallel workers, each taking at most 20 rows, until the queue is empty
    const results = [];
    for (let round = 0; round < 10; round += 1) {
      const batch = await Promise.all(Array.from({ length: 8 }, () => dispatchPendingPushes({ limit: 20 })));
      results.push(...batch);
      const [left] = await db.execute<{ count: string }>(
        sql`select count(*)::text as count from push_deliveries where user_id = ${ada.id} and status in ('pending', 'processing')`,
      );
      if (left!.count === "0") break;
    }

    const rows = await db
      .select({ status: pushDeliveries.status, attempts: pushDeliveries.attempts })
      .from(pushDeliveries)
      .where(eq(pushDeliveries.userId, ada.id));
    expect(rows).toHaveLength(60);
    expect(rows.every((row) => row.status === "sent")).toBe(true);
    expect(rows.every((row) => row.attempts === 1)).toBe(true);
    expect(delivered).toHaveLength(60);
    expect(new Set(delivered.map((message) => message.data.notificationId)).size).toBe(60);
    expect(results.reduce((sum, result) => sum + result.sent, 0)).toBeLessThanOrEqual(60);
  });

  it("never hands the previous member's queued pushes to the next one on the same phone", async () => {
    const ada = await testUser("ia");
    const zeki = await testUser("iz");
    const token = `ExponentPushToken[iso${RUN_ID}abcdefgh]`;
    const adaLogin = await createSessionRecord({ userId: ada.id, ip: null, userAgent: "neon-test" });
    await registerPushDevice(actor(ada), adaLogin.sessionId, { token, platform: "android" });
    await notify({ userId: ada.id, kind: "dm.message", title: "x", href: null });

    const zekiLogin = await createSessionRecord({ userId: zeki.id, ip: null, userAgent: "neon-test" });
    await registerPushDevice(actor(zeki), zekiLogin.sessionId, { token, platform: "android" });
    await notify({ userId: zeki.id, kind: "social.follow", title: "y", href: null });

    const delivered: ExpoMessage[] = [];
    setPushSender(async (messages) => {
      delivered.push(...messages);
      return messages.map(() => ({ status: "ok" as const, id: `t-${RUN_ID}` }));
    });
    await dispatchPendingPushes({ limit: 500 });

    const adaRows = await db.select().from(pushDeliveries).where(eq(pushDeliveries.userId, ada.id));
    expect(adaRows.map((row) => [row.status, row.lastError])).toEqual([["failed", "owner_changed"]]);
    const zekiRows = await db.select().from(pushDeliveries).where(eq(pushDeliveries.userId, zeki.id));
    expect(zekiRows.map((row) => row.status)).toEqual(["sent"]);
    // Only zeki's own push reached the phone
    expect(delivered).toHaveLength(1);
    expect(delivered[0]!.data.notificationId).toBe(zekiRows[0]!.notificationId);
  });

  it("sends nothing to a phone whose session was revoked or belongs to someone else", async () => {
    const ada = await testUser("ra");
    const login = await createSessionRecord({ userId: ada.id, ip: null, userAgent: "neon-test" });
    const token = `ExponentPushToken[rev${RUN_ID}abcdefgh]`;
    await registerPushDevice(actor(ada), login.sessionId, { token, platform: "ios" });
    await notify({ userId: ada.id, kind: "social.follow", title: "z", href: null });
    await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, login.sessionId));

    const delivered: ExpoMessage[] = [];
    setPushSender(async (messages) => {
      delivered.push(...messages);
      return messages.map(() => ({ status: "ok" as const }));
    });
    await dispatchPendingPushes({ limit: 500 });
    expect(delivered.filter((message) => message.to === token)).toHaveLength(0);
    const [row] = await db.select().from(pushDeliveries).where(eq(pushDeliveries.userId, ada.id));
    expect(row!.lastError).toBe("device_inactive");
  });

  it("reads receipts and prunes with the production driver", async () => {
    const ada = await testUser("rc");
    const login = await createSessionRecord({ userId: ada.id, ip: null, userAgent: "neon-test" });
    await registerPushDevice(actor(ada), login.sessionId, { token: `ExponentPushToken[rc${RUN_ID}abcdefgh]`, platform: "ios" });
    await notify({ userId: ada.id, kind: "social.follow", title: "r", href: null });
    setPushSender(async (messages) => messages.map(() => ({ status: "ok" as const, id: `rc-${RUN_ID}` })));
    await dispatchPendingPushes({ limit: 500 });
    setReceiptFetcher(async (ids) => Object.fromEntries(ids.map((id) => [id, { status: "ok" as const }])));
    const result = await checkPushReceipts({ now: new Date(Date.now() + 20 * 60_000) });
    expect(result.delivered).toBeGreaterThanOrEqual(1);
    const [row] = await db.select().from(pushDeliveries).where(eq(pushDeliveries.userId, ada.id));
    expect(row!.status).toBe("delivered");
    await expect(prunePushData()).resolves.toBeGreaterThanOrEqual(0);
  });

  it("pages notifications through a tie with the keyset cursor on postgres.js", async () => {
    const ada = await testUser("cur");
    for (let index = 0; index < 7; index += 1) {
      await notify({ userId: ada.id, kind: "social.follow", title: `c${index}`, href: null });
    }
    // Microsecond-precise, identical moment for all seven
    await db.execute(sql`update notifications set created_at = '2026-12-01 10:00:00.123456+00' where user_id = ${ada.id}`);
    const first = await listNotifications({ id: ada.id } as never, 5);
    const last = first[first.length - 1]!;
    const second = await listNotifications({ id: ada.id } as never, 5, {
      at: last.createdAt,
      kind: "n",
      id: last.id,
    });
    expect(first).toHaveLength(5);
    expect(second).toHaveLength(2);
    expect(new Set([...first, ...second].map((row) => row.id)).size).toBe(7);
    expect(encodeCursor(last.createdAt, "n", last.id)).toMatch(/~n~/);
  });

  it("pages the real published articles by offset without a repeat or a gap", async () => {
    const all = await listRecentArticles(1000, {});
    const paged: string[] = [];
    for (let offset = 0; offset < all.length + 7; offset += 7) {
      const page = await listRecentArticles(7, {}, offset);
      paged.push(...page.map((row) => row.slug));
      if (page.length < 7) break;
    }
    expect(paged).toEqual(all.map((row) => row.slug));
  });

  it("leaves the test rows easy to find", async () => {
    // Everything this run wrote hangs off users with this run's address; the branch is thrown away
    const mine = await db.select({ id: users.id }).from(users).where(sql`${users.email} like ${`neon-${RUN_ID}-%`}`);
    expect(mine.length).toBeGreaterThan(0);
    const devices = await db
      .select({ id: pushDevices.id })
      .from(pushDevices)
      .where(and(inArray(pushDevices.userId, mine.map((row) => row.id))));
    expect(devices.length).toBeGreaterThan(0);
  });
});

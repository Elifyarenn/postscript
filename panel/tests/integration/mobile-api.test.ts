/**
 * The mobile API (D-406): bearer sessions that share the web's session rules,
 * the push outbox, cursor pages and the DTOs the app receives.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { generateSecret, generateSync } from "otplib";
import { db, type Database } from "@/db/client";
import { contentReports, notifications, posts, pushDeliveries, pushDevices, sessions, type User } from "@/db/schema";
import { createSession } from "@/lib/auth/session";
import { enableTotp } from "@/services/two-factor";
import { followMember, setUsername } from "@/services/social";
import { sendDirectMessage } from "@/services/direct-messages";
import { checkPushReceipts, dispatchPendingPushes, setPushSender, setReceiptFetcher, type ExpoMessage } from "@/services/push";
import { notify } from "@/services/notifications";
import { GET as notificationsRoute } from "@/app/api/mobile/v1/notifications/route";
import { PATCH as patchSettings } from "@/app/api/mobile/v1/me/settings/route";
import { GET as articleRoute } from "@/app/api/mobile/v1/magazine/articles/[slug]/route";
import { articles, issues, users, writerAreas } from "@/db/schema";
import { GET as articleList } from "@/app/api/mobile/v1/magazine/articles/route";
import { GET as communityArticles } from "@/app/api/mobile/v1/communities/[slug]/articles/route";
import { GET as communityRoute } from "@/app/api/mobile/v1/communities/[slug]/route";
import { createCommunity } from "@/services/communities";
import { repostPost } from "@/services/posts";
import { postReposts } from "@/db/schema";
import { testIssueId } from "../helpers/factories";
import { setBackgroundRunner } from "@/lib/background";
import { anonymiseUser } from "@/services/users";
import { POST as login } from "@/app/api/mobile/v1/auth/login/route";
import { POST as twoFactor } from "@/app/api/mobile/v1/auth/two-factor/route";
import { POST as logout } from "@/app/api/mobile/v1/auth/logout/route";
import { GET as me } from "@/app/api/mobile/v1/me/route";
import { GET as feed } from "@/app/api/mobile/v1/feed/route";
import { GET as profile } from "@/app/api/mobile/v1/members/[username]/route";
import { POST as registerDevice } from "@/app/api/mobile/v1/me/push-devices/route";
import { PUT as putPreferences } from "@/app/api/mobile/v1/me/push-preferences/route";
import { GET as moderationQueue } from "@/app/api/mobile/v1/moderation/reports/route";
import { GET as random } from "@/app/api/mobile/v1/magazine/random/route";
import { GET as mediaRoute } from "@/app/api/mobile/v1/media/[id]/route";
import { POST as report } from "@/app/api/mobile/v1/reports/route";
import { optionalMobileAuth } from "@/lib/mobile-api";
import { resetTables, setupTestDatabase, teardownTestDatabase } from "../helpers/db";
import { actorOf, createUser, noMeta, TEST_PASSWORD } from "../helpers/factories";

const jar = vi.hoisted(() => ({ cookies: new Map<string, string>() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.cookies.has(name) ? { name, value: jar.cookies.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.cookies.set(name, value),
    delete: (name: string) => void jar.cookies.delete(name),
  }),
  headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {} }));

let database: Database;
const sent: ExpoMessage[][] = [];

beforeAll(async () => {
  database = await setupTestDatabase();
});

afterAll(async () => {
  setPushSender(null);
  setReceiptFetcher(null);
  setBackgroundRunner(null);
  await teardownTestDatabase();
});

beforeEach(async () => {
  await resetTables(database);
  jar.cookies.clear();
  sent.length = 0;
  setPushSender(async (messages) => {
    sent.push(messages);
    return messages.map(() => ({ status: "ok" as const, id: "ticket" }));
  });
  // Queue only: each test dispatches when it wants to look at the outbox
  setBackgroundRunner(async () => {});
});

const BASE = "http://localhost:3001/api/mobile/v1";

function call(path: string, init: { method?: string; token?: string | null; body?: unknown } = {}): Request {
  return new Request(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "content-type": "application/json",
      "user-agent": "PostScript-Mobile/1.0 (ios)",
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}

const params = <T extends Record<string, string>>(value: T) => ({ params: Promise.resolve(value) });

async function member(username: string, overrides: Parameters<typeof createUser>[0] = {}): Promise<User> {
  const user = await createUser(overrides);
  await setUsername(actorOf(user), { username }, noMeta);
  return user;
}

async function signIn(user: User): Promise<string> {
  const response = await login(call("/auth/login", { method: "POST", body: { email: user.email, password: TEST_PASSWORD } }));
  const body = (await response.json()) as { status: string; token: string };
  expect(response.status).toBe(200);
  expect(body.status).toBe("ok");
  return body.token;
}

const TOKEN = "ExponentPushToken[abcdefghijklmnop]";

describe("bearer sessions (D-406)", () => {
  it("signs in, reads /me with the token and keeps PII to the owner", async () => {
    const user = await member("ada");
    const token = await signIn(user);

    const response = await me(call("/me", { token }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const body = (await response.json()) as { me: { email: string; settings: { username: string } } };
    expect(body.me.email).toBe(user.email);
    expect(body.me.settings.username).toBe("ada");

    // The session is an ordinary row: the web's revocation applies to it
    const rows = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userAgent).toContain("PostScript-Mobile");
  });

  it("ignores the web cookie, so a cross-site page cannot drive the API", async () => {
    const user = await member("ada");
    await createSession({ userId: user.id, ip: noMeta.ip, userAgent: noMeta.userAgent });
    expect(jar.cookies.size).toBe(1);

    const response = await me(call("/me"));
    expect(response.status).toBe(401);
  });

  it("refuses a wrong password without saying whether the address exists", async () => {
    const user = await member("ada");
    const wrong = await login(call("/auth/login", { method: "POST", body: { email: user.email, password: "nope-nope-nope" } }));
    const unknown = await login(call("/auth/login", { method: "POST", body: { email: "x@example.com", password: "nope-nope-nope" } }));
    expect(wrong.status).toBe(unknown.status);
    expect(((await wrong.json()) as { error: { message: string } }).error.message).toBe(
      ((await unknown.json()) as { error: { message: string } }).error.message,
    );
  });

  it("logout revokes the token and silences the device registered with it", async () => {
    const user = await member("ada");
    const token = await signIn(user);
    expect((await registerDevice(call("/me/push-devices", { method: "POST", token, body: { token: TOKEN, platform: "ios" } }))).status).toBe(201);

    expect((await logout(call("/auth/logout", { method: "POST", token }))).status).toBe(200);
    expect((await me(call("/me", { token }))).status).toBe(401);
    const [device] = await db.select().from(pushDevices);
    expect(device!.revokedAt).not.toBeNull();
  });

  it("asks for the code when TOTP is on and spends the challenge once", async () => {
    const user = await member("editor1", { role: "editor", editorStatus: "active" });
    const secret = generateSecret();
    await enableTotp({ userId: user.id, password: TEST_PASSWORD, pendingSecret: secret, code: generateSync({ secret, strategy: "totp" }) }, noMeta);

    const first = await login(call("/auth/login", { method: "POST", body: { email: user.email, password: TEST_PASSWORD } }));
    const { status, challenge } = (await first.json()) as { status: string; challenge: string };
    expect(status).toBe("two_factor");
    expect(first.headers.get("set-cookie")).toBeNull();

    const bad = await twoFactor(call("/auth/two-factor", { method: "POST", body: { challenge, code: "000000" } }));
    expect(bad.status).toBe(400);

    const code = generateSync({ secret, strategy: "totp" });
    const good = await twoFactor(call("/auth/two-factor", { method: "POST", body: { challenge, code } }));
    expect(good.status).toBe(200);
    const again = await twoFactor(call("/auth/two-factor", { method: "POST", body: { challenge, code } }));
    expect(again.status).toBe(400);
  });

  it("treats staff without a second factor as members (D-325)", async () => {
    const admin = await member("boss", { role: "admin" });
    const response = await login(call("/auth/login", { method: "POST", body: { email: admin.email, password: TEST_PASSWORD } }));
    const body = (await response.json()) as { token: string; twoFactorSetupRequired: boolean };
    expect(body.twoFactorSetupRequired).toBe(true);
    expect((await moderationQueue(call("/moderation/reports", { token: body.token }))).status).toBe(403);
  });
});

describe("feed pages", () => {
  it("pages the home feed with a cursor, without overlap", async () => {
    const user = await member("ada");
    const base = Date.now() - 3_600_000;
    await db.insert(posts).values(
      Array.from({ length: 12 }, (_, index) => ({
        authorId: user.id,
        body: `post ${index}`,
        createdAt: new Date(base + index * 60_000),
      })),
    );
    const token = await signIn(user);

    const first = (await (await feed(call("/feed?limit=5", { token }))).json()) as { posts: { id: string }[]; nextCursor: string };
    expect(first.posts).toHaveLength(5);
    const second = (await (await feed(call(`/feed?limit=5&before=${encodeURIComponent(first.nextCursor)}`, { token }))).json()) as {
      posts: { id: string }[];
      nextCursor: string | null;
    };
    expect(second.posts).toHaveLength(5);
    const ids = new Set([...first.posts, ...second.posts].map((post) => post.id));
    expect(ids.size).toBe(10);
  });

  it("answers a malformed cursor with 400", async () => {
    const token = await signIn(await member("ada"));
    expect((await feed(call("/feed?before=yesterday", { token }))).status).toBe(400);
  });
});

describe("profiles", () => {
  it("never carries the e-mail, the legal name or the birth date", async () => {
    const viewer = await member("ada");
    const other = await member("lunae", { displayName: "Gerçek Ad Soyad" });
    const token = await signIn(viewer);
    const response = await profile(call("/members/lunae", { token }), params({ username: "lunae" }));
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(text).not.toContain(other.email);
    expect(text).not.toContain("Gerçek Ad Soyad");
    expect(text).not.toContain("1995-05-05");
    expect(text).not.toContain(other.id);
  });

  it("serves only profile pictures through the mobile media route", async () => {
    const token = await signIn(await member("ada"));
    const response = await mediaRoute(call("/media/00000000-0000-4000-8000-000000000001", { token }), params({ id: "00000000-0000-4000-8000-000000000001" }));
    expect(response.status).toBe(404);
  });
});

describe("push outbox (D-406)", () => {
  async function device(user: User): Promise<string> {
    const token = await signIn(user);
    const response = await registerDevice(call("/me/push-devices", { method: "POST", token, body: { token: TOKEN, platform: "android" } }));
    expect(response.status).toBe(201);
    return token;
  }

  it("queues a follow with a generic title and sends it once", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    await device(ada);

    await followMember(actorOf(lunae), "ada");
    const queued = await db.select().from(pushDeliveries);
    expect(queued).toHaveLength(1);
    expect(queued[0]!.title).toBe("Yeni bir takipçin var");
    expect(queued[0]!.href).toBe("/social/u/lunae");

    const first = await dispatchPendingPushes();
    const second = await dispatchPendingPushes();
    expect(first.sent).toBe(1);
    expect(second.sent).toBe(0);
    expect(sent.flat()).toHaveLength(1);
  });

  it("keeps the words of a direct message off the lock screen", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    await followMember(actorOf(ada), "lunae");
    await followMember(actorOf(lunae), "ada");
    await device(ada);
    await db.delete(pushDeliveries);

    await sendDirectMessage(actorOf(lunae), { username: "ada", body: "çok gizli bir cümle" }, noMeta);
    await dispatchPendingPushes();
    const payload = JSON.stringify(sent.flat());
    expect(payload).not.toContain("çok gizli");
    expect(payload).toContain("Yeni bir mesajın var");
  });

  it("queues nothing for a category the member switched off", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    const token = await device(ada);
    const off = { follows: false, reactions: true, replies: true, messages: true, moderation: true, editorial: true };
    expect((await putPreferences(call("/me/push-preferences", { method: "PUT", token, body: off }))).status).toBe(200);

    await followMember(actorOf(lunae), "ada");
    expect(await db.select().from(pushDeliveries)).toHaveLength(0);
  });

  it("retires a token Expo reports as unregistered", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    await device(ada);
    setPushSender(async (messages) => messages.map(() => ({ status: "error" as const, details: { error: "DeviceNotRegistered" } })));

    await followMember(actorOf(lunae), "ada");
    const result = await dispatchPendingPushes();
    expect(result.failed).toBe(1);
    const [row] = await db.select().from(pushDevices);
    expect(row!.revokedAt).not.toBeNull();
  });

  it("forgets the device when the account is anonymised", async () => {
    const ada = await member("ada");
    await device(ada);
    await anonymiseUser(ada.id);
    expect(await db.select().from(pushDevices)).toHaveLength(0);
  });

  it("keeps the notification when queueing its push fails", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    await device(ada);
    // Stands in for production before migration 0077: the outbox table is missing
    await db.execute(sql`alter table push_deliveries rename to push_deliveries_off`);
    try {
      await followMember(actorOf(lunae), "ada");
    } finally {
      await db.execute(sql`alter table push_deliveries_off rename to push_deliveries`);
    }
    expect(await db.select().from(notifications).where(eq(notifications.userId, ada.id))).toHaveLength(1);
  });

  it("deletes an account and closes its sessions even before migration 0077", async () => {
    const ada = await member("ada");
    await signIn(ada);
    // Stands in for a code-first deploy: the push tables are not there yet
    await db.execute(sql`alter table push_deliveries rename to push_deliveries_off`);
    await db.execute(sql`alter table push_devices rename to push_devices_off`);
    try {
      await anonymiseUser(ada.id);
    } finally {
      await db.execute(sql`alter table push_devices_off rename to push_devices`);
      await db.execute(sql`alter table push_deliveries_off rename to push_deliveries`);
    }
    const open = await db.select().from(sessions).where(eq(sessions.userId, ada.id));
    expect(open.every((row) => row.revokedAt !== null)).toBe(true);
  });

  it("refuses a token that is not an Expo push token", async () => {
    const token = await signIn(await member("ada"));
    const response = await registerDevice(call("/me/push-devices", { method: "POST", token, body: { token: "abc", platform: "ios" } }));
    expect(response.status).toBe(400);
  });
});

describe("Rastgele Oku (D-401)", () => {
  it("answers with a reader target or nothing, never an article page", async () => {
    const response = await random(call("/magazine/random"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ slug: null, issueNumber: null, pageId: null });
  });
});

describe("member reports (D-406)", () => {
  it("reports a member by handle, since profiles carry no id", async () => {
    const ada = await member("ada");
    await member("lunae");
    const token = await signIn(ada);
    const response = await report(
      call("/reports", { method: "POST", token, body: { targetType: "member", targetUsername: "lunae", category: "spam" } }),
    );
    expect(response.status).toBe(200);
    expect(await db.select().from(contentReports)).toHaveLength(1);

    const missing = await report(
      call("/reports", { method: "POST", token, body: { targetType: "member", targetUsername: "nobody", category: "spam" } }),
    );
    expect(missing.status).toBe(404);
  });
});

async function phone(user: User, expoToken = TOKEN): Promise<string> {
  const token = await signIn(user);
  const response = await registerDevice(call("/me/push-devices", { method: "POST", token, body: { token: expoToken, platform: "ios" } }));
  expect(response.status).toBe(201);
  return token;
}

describe("push safety (audit, D-406)", () => {
  it("never delivers the previous owner's queued push after an account switch on the same phone", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    const zeki = await member("zeki");
    await phone(ada);
    await followMember(actorOf(lunae), "ada");
    expect(await db.select().from(pushDeliveries)).toHaveLength(1);

    // zeki signs in on the same phone before the queue ran
    await phone(zeki);
    const result = await dispatchPendingPushes();
    expect(result.sent).toBe(0);
    expect(sent).toHaveLength(0);
    const [row] = await db.select().from(pushDeliveries);
    expect(row!.status).toBe("failed");
    expect(row!.lastError).toBe("owner_changed");
  });

  it("sends a row once when two runs overlap", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    await phone(ada);
    await followMember(actorOf(lunae), "ada");
    const [first, second] = await Promise.all([dispatchPendingPushes(), dispatchPendingPushes()]);
    expect(first.sent + second.sent).toBe(1);
    expect(sent.flat()).toHaveLength(1);
  });

  it("follows Expo receipts: delivered, a dead token retired, an unanswered ticket closed", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    await phone(ada);
    await followMember(actorOf(lunae), "ada");
    await dispatchPendingPushes();
    const [accepted] = await db.select().from(pushDeliveries);
    expect(accepted!.status).toBe("sent");
    expect(accepted!.ticketId).toBe("ticket");

    // Too early: receipts are asked for only after a quarter of an hour
    setReceiptFetcher(async () => ({ ticket: { status: "ok" } }));
    expect((await checkPushReceipts()).delivered).toBe(0);

    const later = new Date(Date.now() + 20 * 60_000);
    setReceiptFetcher(async () => ({ ticket: { status: "error", details: { error: "DeviceNotRegistered" } } }));
    expect((await checkPushReceipts({ now: later })).failed).toBe(1);
    const [failed] = await db.select().from(pushDeliveries);
    expect(failed!.status).toBe("failed");
    expect(failed!.lastError).toBe("DeviceNotRegistered");
    const [device] = await db.select().from(pushDevices);
    expect(device!.revokedAt).not.toBeNull();
  });

  it("marks a delivery delivered when the receipt is ok, and closes one Expo never answered", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    await phone(ada);
    await followMember(actorOf(lunae), "ada");
    await dispatchPendingPushes();
    setReceiptFetcher(async () => ({ ticket: { status: "ok" } }));
    expect((await checkPushReceipts({ now: new Date(Date.now() + 20 * 60_000) })).delivered).toBe(1);
    expect((await db.select().from(pushDeliveries))[0]!.status).toBe("delivered");

    await db.update(pushDeliveries).set({ status: "sent", receiptCheckedAt: null });
    setReceiptFetcher(async () => ({}));
    expect((await checkPushReceipts({ now: new Date(Date.now() + 25 * 3_600_000) })).unknown).toBe(1);
  });
});

describe("cursor pages with equal timestamps (audit)", () => {
  it("returns every notification once even when they share a moment", async () => {
    const ada = await member("ada");
    const token = await signIn(ada);
    for (let index = 0; index < 5; index += 1) {
      await notify({ userId: ada.id, kind: "social.follow", title: `n${index}`, href: null });
    }
    await db.update(notifications).set({ createdAt: new Date("2026-12-01T10:00:00.000Z") });

    const seen: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 5; guard += 1) {
      const path = `/notifications?limit=5${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`;
      // limit has a floor of 5; page by 5 over 7 rows below
      const response = await notificationsRoute(call(path, { token }));
      expect(response.status).toBe(200);
      const body = (await response.json()) as { notifications: { id: string }[]; nextCursor: string | null };
      seen.push(...body.notifications.map((item) => item.id));
      cursor = body.nextCursor;
      if (!cursor) break;
    }
    expect(seen).toHaveLength(5);
    expect(new Set(seen).size).toBe(5);
  });

  it("pages across a tie at the page edge without losing rows", async () => {
    const ada = await member("ada");
    const token = await signIn(ada);
    for (let index = 0; index < 7; index += 1) {
      await notify({ userId: ada.id, kind: "social.follow", title: `n${index}`, href: null });
    }
    // All seven share one microsecond-precise moment
    await db.update(notifications).set({ createdAt: new Date("2026-12-01T10:00:00.123Z") });
    const first = (await (await notificationsRoute(call("/notifications?limit=5", { token }))).json()) as {
      notifications: { id: string }[];
      nextCursor: string;
    };
    expect(first.notifications).toHaveLength(5);
    const second = (await (
      await notificationsRoute(call(`/notifications?limit=5&before=${encodeURIComponent(first.nextCursor)}`, { token }))
    ).json()) as { notifications: { id: string }[]; nextCursor: string | null };
    expect(second.notifications).toHaveLength(2);
    expect(new Set([...first.notifications, ...second.notifications].map((item) => item.id)).size).toBe(7);
    expect(second.nextCursor).toBeNull();
  });

  it("refuses a malformed cursor", async () => {
    const token = await signIn(await member("ada"));
    expect((await notificationsRoute(call("/notifications?before=yesterday", { token }))).status).toBe(400);
  });
});

describe("request bodies and settings (audit)", () => {
  it("refuses an oversized body even without a length header", async () => {
    const token = await signIn(await member("ada"));
    const big = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({ bio: "x".repeat(70_000) })));
        controller.close();
      },
    });
    const request = new Request(`${BASE}/me/settings`, {
      method: "PATCH",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: big,
      // @ts-expect-error Node's fetch needs this for a stream body
      duplex: "half",
    });
    expect(request.headers.get("content-length")).toBeNull();
    expect((await patchSettings(request)).status).toBe(400);
  });

  it("refuses a null body instead of crashing", async () => {
    const token = await signIn(await member("ada"));
    expect((await patchSettings(call("/me/settings", { method: "PATCH", token, body: null }))).status).toBe(400);
  });

  it("saves nothing when one of several settings is invalid", async () => {
    const ada = await member("ada");
    const token = await signIn(ada);
    const response = await patchSettings(
      call("/me/settings", { method: "PATCH", token, body: { bio: "Yeni biyografi", dmPolicy: "herkes-degil" } }),
    );
    expect(response.status).toBe(400);
    const [row] = await db.select({ bio: users.bio }).from(users).where(eq(users.id, ada.id));
    expect(row!.bio).not.toBe("Yeni biyografi");
  });
});

describe("optional sessions (audit)", () => {
  it("treats a banned or unverified member as a visitor, not as a member", async () => {
    const ada = await member("ada");
    const token = await signIn(ada);
    const request = () => call("/magazine/articles/x", { token });
    expect(await optionalMobileAuth(request())).not.toBeNull();

    await db.update(users).set({ isBanned: true }).where(eq(users.id, ada.id));
    expect(await optionalMobileAuth(request())).toBeNull();

    await db.update(users).set({ isBanned: false, emailVerifiedAt: null }).where(eq(users.id, ada.id));
    expect(await optionalMobileAuth(request())).toBeNull();
  });
});

describe("magazine lists (audit)", () => {
  async function publish(count: number, category: string) {
    const issueId = await testIssueId();
    await db.update(issues).set({ status: "published", publishedAt: new Date() }).where(eq(issues.id, issueId));
    const author = await createUser({ role: "writer" });
    const at = new Date("2026-12-01T10:00:00.000Z");
    for (let index = 0; index < count; index += 1) {
      await db.insert(articles).values({
        issueId,
        title: `Yazı ${index}`,
        slug: `yazi-${index}`,
        category,
        status: "published",
        authorId: author.id,
        // A whole issue goes out at one moment
        publishedAt: at,
      });
    }
  }

  it("pages articles by offset without repeats when they share a publish time", async () => {
    await publish(5, "Psikoloji");
    const slugs: string[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const response = await articleList(call(`/magazine/articles?limit=2&offset=${offset}&category=Psikoloji`));
      const body = (await response.json()) as { articles: { slug: string }[]; nextOffset: number | null };
      slugs.push(...body.articles.map((row) => row.slug));
      offset = body.nextOffset;
    }
    expect(slugs).toHaveLength(5);
    expect(new Set(slugs).size).toBe(5);
  });

  it("gives a category community its Dergi Yazıları list, and refuses it elsewhere", async () => {
    await publish(2, "Psikoloji");
    await db.insert(writerAreas).values({ name: "Psikoloji" }).onConflictDoNothing();
    const admin = await createUser({ role: "admin" });
    const category = await createCommunity(actorOf(admin), { name: "Psikoloji" }, noMeta);
    const other = await createCommunity(actorOf(admin), { name: "Kitap Kulübü" }, noMeta);
    const token = await signIn(await member("ada"));

    const head = (await (await communityRoute(call(`/communities/${category.slug}`, { token }), params({ slug: category.slug }))).json()) as {
      isCategory: boolean;
    };
    expect(head.isCategory).toBe(true);
    const list = await communityArticles(call(`/communities/${category.slug}/articles`, { token }), params({ slug: category.slug }));
    expect(list.status).toBe(200);
    expect(((await list.json()) as { articles: unknown[] }).articles).toHaveLength(2);

    const none = await communityArticles(call(`/communities/${other.slug}/articles`, { token }), params({ slug: other.slug }));
    expect(none.status).toBe(404);
  });
});

describe("feed cursor across posts and reposts (audit)", () => {
  it("returns every post and repost once when they share one moment", async () => {
    const ada = await member("ada");
    const lunae = await member("lunae");
    const zeki = await member("zeki");
    await followMember(actorOf(ada), "lunae");
    // Inserted directly: the posting rate limit is not what this test is about
    for (let index = 0; index < 6; index += 1) await db.insert(posts).values({ authorId: lunae.id, body: `gönderi ${index}` });
    const [outside] = await db.insert(posts).values({ authorId: zeki.id, body: "dışarıdan" }).returning();
    await repostPost(actorOf(lunae), outside!.id);
    const moment = new Date("2026-12-01T10:00:00.456Z");
    await db.update(posts).set({ createdAt: moment });
    await db.update(postReposts).set({ createdAt: moment });

    const token = await signIn(ada);
    const ids: string[] = [];
    let cursor: string | null = null;
    for (let guard = 0; guard < 5; guard += 1) {
      const response = await feed(call(`/feed?limit=5${cursor ? `&before=${encodeURIComponent(cursor)}` : ""}`, { token }));
      const body = (await response.json()) as { posts: { id: string }[]; nextCursor: string | null };
      ids.push(...body.posts.map((post) => post.id));
      cursor = body.nextCursor;
      if (!cursor) break;
    }
    // Six of lunae's posts and zeki's post through lunae's repost
    expect(ids).toHaveLength(7);
    expect(new Set(ids).size).toBe(7);
  });
});

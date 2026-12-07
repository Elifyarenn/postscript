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
import { dispatchPendingPushes, setPushSender, type ExpoMessage } from "@/services/push";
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

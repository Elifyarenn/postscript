/**
 * The PostScript Team API (D-409): its own push devices and categories, the
 * bearer bridge into the panel's actions, the read views and their guards.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { generateSecret, generateSync } from "otplib";
import { db, type Database } from "@/db/client";
import { notificationPreferences, pushDeliveries, pushDevices, users, type User } from "@/db/schema";
import { enableTotp } from "@/services/two-factor";
import { setUsername, followMember } from "@/services/social";
import { dispatchPendingPushes, setPushSender, type ExpoMessage, teamCategoryForKind, pushableHref } from "@/services/push";
import { notify, listNotifications } from "@/services/notifications";
import { setBackgroundRunner } from "@/lib/background";
import { runAction } from "@/lib/action";
import { assertCsrf } from "@/lib/csrf";
import { TEAM_ACTIONS } from "@/lib/team-actions";
import { POST as login } from "@/app/api/mobile/v1/auth/login/route";
import { POST as twoFactor } from "@/app/api/mobile/v1/auth/two-factor/route";
import { POST as registerDevice } from "@/app/api/mobile/v1/me/push-devices/route";
import { GET as getPreferences, PUT as putPreferences } from "@/app/api/mobile/v1/me/push-preferences/route";
import { GET as notificationsRoute } from "@/app/api/mobile/v1/notifications/route";
import { GET as view } from "@/app/api/mobile/v1/team/views/[name]/route";
import { POST as action } from "@/app/api/mobile/v1/team/actions/[name]/route";
import { GET as teamFile } from "@/app/api/mobile/v1/team/files/[...path]/route";
import { POST as teamPageUpload } from "@/app/api/mobile/v1/team/issue-pages/[id]/route";
import { resetTables, setupTestDatabase, teardownTestDatabase } from "../helpers/db";
import { actorOf, createUser, noMeta, TEST_PASSWORD } from "../helpers/factories";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }),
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
  sent.length = 0;
  setPushSender(async (messages) => {
    sent.push(messages);
    return messages.map(() => ({ status: "ok" as const, id: "ticket" }));
  });
  setBackgroundRunner(async () => {});
});

const BASE = "http://localhost:3001/api/mobile/v1";
const READER_TOKEN = "ExponentPushToken[readerreaderreader]";
const TEAM_TOKEN = "ExponentPushToken[teamteamteamteam]";

function call(path: string, init: { method?: string; token?: string | null; body?: unknown } = {}): Request {
  return new Request(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: {
      "content-type": "application/json",
      "user-agent": "PostScript-Team/1.0 (android)",
      ...(init.token ? { authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
}
const params = (name: string) => ({ params: Promise.resolve({ name }) });

async function signIn(user: User): Promise<string> {
  const response = await login(call("/auth/login", { method: "POST", body: { email: user.email, password: TEST_PASSWORD } }));
  const body = (await response.json()) as { status: string; token?: string; challenge?: string };
  if (body.status === "ok") return body.token!;
  const secret = (user as User & { secret?: string }).secret!;
  const done = await twoFactor(call("/auth/two-factor", { method: "POST", body: { challenge: body.challenge, code: generateSync({ secret, strategy: "totp" }) } }));
  expect(done.status).toBe(200);
  return ((await done.json()) as { token: string }).token;
}

/** A staff account with its second factor set up, as the panel requires (D-048). */
async function staff(overrides: Parameters<typeof createUser>[0]): Promise<User & { secret: string }> {
  const user = await createUser(overrides);
  const secret = generateSecret();
  await enableTotp({ userId: user.id, password: TEST_PASSWORD, pendingSecret: secret, code: generateSync({ secret, strategy: "totp" }) }, noMeta);
  return { ...user, secret };
}

async function device(token: string, pushToken: string, app?: "team" | "reader") {
  const response = await registerDevice(
    call("/me/push-devices", { method: "POST", token, body: { token: pushToken, platform: "android", ...(app ? { app } : {}) } }),
  );
  expect(response.status).toBe(201);
}

describe("push separation (D-409)", () => {
  it("routes team work to the Team app and social pushes to the reader app, in separate batches", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    await setUsername(actorOf(writer), { username: "ada" }, noMeta);
    const fan = await createUser();
    await setUsername(actorOf(fan), { username: "lunae" }, noMeta);
    const token = await signIn(writer);
    await device(token, READER_TOKEN);
    await device(token, TEAM_TOKEN, "team");

    await notify({ userId: writer.id, kind: "topic.decided", title: "Konunuz kabul edildi", href: "/writer/topics" });
    await followMember(actorOf(fan), "ada");

    const queued = await db.select({ title: pushDeliveries.title, href: pushDeliveries.href, deviceId: pushDeliveries.deviceId }).from(pushDeliveries);
    const devices = await db.select({ id: pushDevices.id, app: pushDevices.app }).from(pushDevices);
    const appOf = new Map(devices.map((row) => [row.id, row.app]));
    expect(queued.map((row) => [appOf.get(row.deviceId), row.title, row.href]).sort()).toEqual(
      [
        ["reader", "Yeni bir takipçin var", "/social/u/lunae"],
        ["team", "Ekip panelinde yeni bir iş var", "/writer/topics"],
      ].sort(),
    );

    await dispatchPendingPushes();
    // Expo refuses a batch that mixes two projects' tokens
    expect(sent).toHaveLength(2);
    for (const batch of sent) expect(new Set(batch.map((message) => message.to)).size).toBe(1);
  });

  it("keeps the team switches apart from the reader's", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    const token = await signIn(writer);
    await device(token, TEAM_TOKEN, "team");

    const off = { team_work: false, team_documents: true, team_announcements: true, team_admin: true };
    expect((await putPreferences(call("/me/push-preferences?app=team", { method: "PUT", token, body: off }))).status).toBe(200);
    const team = (await (await getPreferences(call("/me/push-preferences?app=team", { token }))).json()) as { preferences: Record<string, boolean> };
    expect(team.preferences.team_work).toBe(false);
    const [row] = await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, writer.id));
    expect(row!.follows).toBe(true);

    await notify({ userId: writer.id, kind: "article.editor_revision_requested", title: "Revizyon", href: "/writer/articles" });
    expect(await db.select().from(pushDeliveries)).toHaveLength(0);
  });

  it("classifies kinds and only links team pushes into panel paths", () => {
    expect(teamCategoryForKind("article_review_assigned")).toBe("team_work");
    expect(teamCategoryForKind("signed_contract.integrity_failed")).toBe("team_documents");
    expect(teamCategoryForKind("moderation.report")).toBe("team_admin");
    expect(teamCategoryForKind("follow")).toBeNull();
    expect(pushableHref("/editor/articles/0b7c6a52-1f4e-4c39-9d6e-6a1d2b3c4d5e", "team")).toBe("/editor/articles/0b7c6a52-1f4e-4c39-9d6e-6a1d2b3c4d5e");
    expect(pushableHref("/editor/articles/0b7c6a52-1f4e-4c39-9d6e-6a1d2b3c4d5e", "reader")).toBeNull();
    expect(pushableHref("https://evil.example/writer", "team")).toBeNull();
  });

  it("shows the Team inbox only its own kinds", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    await notify({ userId: writer.id, kind: "topic.decided", title: "Konu", href: "/writer/topics" });
    await notify({ userId: writer.id, kind: "follow", title: "Takip", href: "/social/u/x" });
    expect(await listNotifications(actorOf(writer), 20, null, "team")).toHaveLength(1);
    const token = await signIn(writer);
    const body = (await (await notificationsRoute(call("/notifications?app=team", { token }))).json()) as { notifications: unknown[] };
    expect(body.notifications).toHaveLength(1);
  });
});

describe("Team capabilities and views (D-409)", () => {
  it("answers 401 without a token and 404 for a view that does not exist", async () => {
    expect((await view(call("/team/views/team.me"), params("team.me"))).status).toBe(401);
    const token = await signIn(await createUser());
    expect((await view(call("/team/views/nope", { token }), params("nope"))).status).toBe(404);
  });

  it("gives a reader no team door and staff without 2FA only the setup prompt", async () => {
    const reader = await signIn(await createUser());
    const readerMe = (await (await view(call("/team/views/team.me", { token: reader }), params("team.me"))).json()) as { hasTeamAccess: boolean };
    expect(readerMe.hasTeamAccess).toBe(false);

    const admin = await signIn(await createUser({ role: "admin" }));
    const adminMe = (await (await view(call("/team/views/team.me", { token: admin }), params("team.me"))).json()) as {
      hasTeamAccess: boolean;
      twoFactorSetupRequired: boolean;
    };
    expect(adminMe).toMatchObject({ hasTeamAccess: false, twoFactorSetupRequired: true });
    expect((await view(call("/team/views/admin.overview", { token: admin }), params("admin.overview"))).status).toBe(403);
  });

  it("opens the panels a role holds and nothing above it", async () => {
    const writer = await signIn(await createUser({ role: "writer", writerStatus: "active" }));
    const me = (await (await view(call("/team/views/team.me", { token: writer }), params("team.me"))).json()) as { panels: Record<string, boolean> };
    expect(me.panels).toEqual({ writer: true, illustrator: false, editor: false, admin: false });
    expect((await view(call("/team/views/writer.overview", { token: writer }), params("writer.overview"))).status).toBe(200);
    expect((await view(call("/team/views/editor.overview", { token: writer }), params("editor.overview"))).status).toBe(403);

    const admin = await signIn(await staff({ role: "admin" }));
    const overview = await view(call("/team/views/admin.overview", { token: admin }), params("admin.overview"));
    expect(overview.status).toBe(200);
    const users = (await (await view(call("/team/views/admin.users", { token: admin }), params("admin.users"))).json()) as { users: unknown[] };
    expect(users.users.length).toBeGreaterThan(0);
  });

  it("lets only the admins and the main editor write announcements; other editors read them (D-414)", async () => {
    const run = async (token: string, name: string, body: Record<string, unknown>) =>
      action(call(`/team/actions/${name}`, { method: "POST", token, body }), params(name));
    const draft = { title: "Dönem duyurusu", bodyMarkdown: "Konu dönemi başladı.", audience: "all_staff", severity: "info" };

    const editor = await signIn(await staff({ role: "editor", editorStatus: "active" }));
    const list = await view(call("/team/views/editor.announcements", { token: editor }), params("editor.announcements"));
    expect(list.status).toBe(200);
    expect(((await list.json()) as { canManage: boolean }).canManage).toBe(false);
    expect((await run(editor, "editor.createAnnouncement", draft)).status).toBe(403);

    const mainUser = await staff({ role: "editor", editorStatus: "active" });
    await db.update(users).set({ isMainEditor: true }).where(eq(users.id, mainUser.id));
    const main = await signIn(mainUser);
    const me = (await (await view(call("/team/views/team.me", { token: main }), params("team.me"))).json()) as { can: { manageAnnouncements: boolean } };
    expect(me.can.manageAnnouncements).toBe(true);
    expect((await run(main, "editor.createAnnouncement", draft)).status).toBe(200);
    const managed = (await (await view(call("/team/views/editor.announcements", { token: main }), params("editor.announcements"))).json()) as {
      canManage: boolean;
      announcements: { id: string; title: string }[];
    };
    expect(managed.canManage).toBe(true);
    const id = managed.announcements[0]!.id;

    // A plain editor can neither edit, publish nor delete it
    for (const name of ["editor.updateAnnouncement", "editor.publishAnnouncement", "editor.deleteAnnouncement"]) {
      expect((await run(editor, name, { ...draft, announcementId: id })).status).toBe(403);
    }
    expect((await run(main, "editor.updateAnnouncement", { ...draft, title: "Dönem duyurusu (güncel)", announcementId: id })).status).toBe(200);
    expect((await run(main, "editor.publishAnnouncement", { announcementId: id })).status).toBe(200);
    // Published wording is kept as read: it is deleted and replaced, not edited
    expect((await run(main, "editor.updateAnnouncement", { ...draft, announcementId: id })).status).toBe(409);
    expect((await run(main, "editor.deleteAnnouncement", { announcementId: id })).status).toBe(200);
    const after = (await (await view(call("/team/views/editor.announcements", { token: editor }), params("editor.announcements"))).json()) as { announcements: unknown[] };
    expect(after.announcements).toHaveLength(0);

    const admin = await signIn(await staff({ role: "admin" }));
    expect((await run(admin, "admin.createAnnouncement", draft)).status).toBe(200);
    expect((await run(admin, "editor.createAnnouncement", draft)).status).toBe(200);

    const writer = await signIn(await createUser({ role: "writer", writerStatus: "active" }));
    expect((await view(call("/team/views/editor.announcements", { token: writer }), params("editor.announcements"))).status).toBe(403);
    expect((await run(writer, "editor.createAnnouncement", draft)).status).toBe(403);
  });

  it("never sends an account's secrets to the admin card", async () => {
    const target = await createUser();
    const admin = await signIn(await staff({ role: "admin" }));
    const response = await view(call(`/team/views/admin.user?id=${target.id}`, { token: admin }), params("admin.user"));
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain("passwordHash");
    expect(text).not.toContain("totpSecret");
  });
});

describe("Team actions through the bearer bridge (D-409)", () => {
  it("runs the panel's own action with the bearer session and no CSRF token", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    const token = await signIn(writer);
    const response = await action(
      call("/team/actions/account.updateProfile", { method: "POST", token, body: { displayName: "Yeni Ad" } }),
      params("account.updateProfile"),
    );
    expect(response.status).toBe(200);
    expect(((await response.json()) as { ok: boolean }).ok).toBe(true);
    const [row] = await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, writer.id));
    expect(row!.displayName).toBe("Yeni Ad");
  });

  it("answers with the real status when the panel refuses", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    const victim = await createUser();
    const token = await signIn(writer);
    const response = await action(
      call("/team/actions/admin.setBanned", { method: "POST", token, body: { userId: victim.id, banned: true } }),
      params("admin.setBanned"),
    );
    expect(response.status).toBe(403);
    const [row] = await db.select({ isBanned: users.isBanned }).from(users).where(eq(users.id, victim.id));
    expect(row!.isBanned).toBe(false);
    expect((await action(call("/team/actions/x.y", { method: "POST", token, body: {} }), params("x.y"))).status).toBe(404);
    expect((await action(call("/team/actions/toString", { method: "POST", token, body: {} }), params("toString"))).status).toBe(404);
  });

  it("leaves the web's CSRF check untouched outside a Team request", async () => {
    await expect(assertCsrf("anything")).rejects.toThrow();
    const state = await runAction(async () => {
      throw new Error("boom");
    });
    expect(state?.error).toBeTruthy();
  });

  it("lists every exported panel action", () => {
    expect(Object.keys(TEAM_ACTIONS)).toEqual(expect.arrayContaining(["writer.submitTopic", "editor.transitionArticle", "admin.changeRole", "cizer.uploadIllustration", "account.enableTwoFactor"]));
  });
});

describe("Team private files and guides (D-409)", () => {
  const file = (path: string, token?: string) => teamFile(call(`/team/files/${path}`, { token }), { params: Promise.resolve({ path: path.split("/") }) });
  const someId = "00000000-0000-4000-8000-000000000000";

  it("opens only the four file shapes, and only with a session", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active", emailVerified: true });
    const token = await signIn(writer);
    expect((await file(`contributor-document/${someId}`)).status).toBe(401);
    expect((await file(`passwords/${someId}`, token)).status).toBe(404);
    expect((await file("licence/not-a-uuid", token)).status).toBe(404);
    expect((await file(`toString/${someId}`, token)).status).toBe(404);
    expect((await file(`licence/${someId}/extra`, token)).status).toBe(404);
    expect((await file(`licence/${someId}`, token)).status).toBe(404);
    expect((await file("export/passwords.csv", token)).status).toBe(404);
    expect((await file("export/audit.csv")).status).toBe(401);
    expect([403, 404]).toContain((await file("export/audit.csv", token)).status);
    expect([403, 404]).toContain((await file("export/team-memberships.json", token)).status);
  });

  it("checks page pictures and page uploads like the panel does", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active", emailVerified: true });
    const token = await signIn(writer);
    expect((await file(`issue-page/${someId}`, token)).status).toBe(404);
    expect((await file(`issue-page/${someId}/${someId}`, token)).status).toBe(404);
    const upload = (id: string, bearer?: string) => {
      const form = new FormData();
      form.append("file", new File([new Uint8Array([1, 2, 3])], "sayfa.png", { type: "image/png" }));
      return teamPageUpload(
        new Request(`${BASE}/team/issue-pages/${id}`, { method: "POST", headers: bearer ? { authorization: `Bearer ${bearer}` } : {}, body: form }),
        { params: Promise.resolve({ id }) },
      );
    };
    expect((await upload(someId)).status).toBe(401);
    expect((await upload("not-a-uuid", token)).status).toBe(404);
    expect((await upload(someId, token)).status).toBe(403);
  });

  it("lets an admin download the audit export", async () => {
    const admin = await staff({ role: "admin", emailVerified: true });
    const token = await signIn(admin);
    const response = await file("export/audit.csv", token);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("csv");
  });

  it("shows a writer only the writer guide", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active", emailVerified: true });
    const token = await signIn(writer);
    const response = await view(call("/team/views/guide?key=admin", { token }), params("guide"));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { keys: { key: string }[]; key: string };
    expect(body.keys.map((row) => row.key)).toEqual(["writer"]);
    expect(body.key).toBe("writer");
  });
});

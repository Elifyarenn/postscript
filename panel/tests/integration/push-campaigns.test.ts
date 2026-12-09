/**
 * D-411: admin broadcasts (now, planned, edited, cancelled, never twice),
 * the app each recipient hears them in, and the automatic fan-outs.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db, type Database } from "@/db/client";
import { issues, notifications, pushDeliveries, pushDevices, sessions, topicProposals, type User } from "@/db/schema";
import { setBackgroundRunner } from "@/lib/background";
import { setPushSender, type ExpoMessage } from "@/services/push";
import {
  cancelPushCampaign,
  createPushCampaign,
  dispatchDueCampaigns,
  pushCampaignOverview,
  savePushTemplate,
  updatePushCampaign,
} from "@/services/push-campaigns";
import { notifyIssuePublished, remindTopicLastDay } from "@/services/auto-notify";
import { resetTables, setupTestDatabase, teardownTestDatabase } from "../helpers/db";
import { actorOf, adminActor, createUser, noMeta } from "../helpers/factories";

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
  // Background work runs in place, so the test sees its result
  setBackgroundRunner(async (task) => task());
});

async function device(user: User, app: "reader" | "team"): Promise<void> {
  const [session] = await db
    .insert(sessions)
    .values({ userId: user.id, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 86_400_000) })
    .returning({ id: sessions.id });
  await db.insert(pushDevices).values({
    userId: user.id,
    sessionId: session!.id,
    expoToken: `ExponentPushToken[${app}${user.id.replaceAll("-", "").slice(0, 16)}]`,
    platform: "android",
    app,
  });
}

async function inbox(user: User) {
  return db.select().from(notifications).where(eq(notifications.userId, user.id));
}

describe("admin broadcasts", () => {
  it("sends now: team members in Team, others in PostScript, with the text on the push", async () => {
    const admin = adminActor((await createUser({ role: "admin" })).id);
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    const reader = await createUser();
    await device(writer, "team");
    await device(writer, "reader");
    await device(reader, "reader");

    const campaign = await createPushCampaign(admin, { body: "Toplantı yarın 18.00'de", groups: ["writers"], userIds: [reader.id] }, noMeta);
    expect(campaign.status).toBe("sent");
    expect(campaign.recipientCount).toBe(2);

    const rows = await db.select({ userId: pushDeliveries.userId, body: pushDeliveries.body, deviceId: pushDeliveries.deviceId }).from(pushDeliveries);
    expect(rows).toHaveLength(2);
    const devices = await db.select({ id: pushDevices.id, app: pushDevices.app, userId: pushDevices.userId }).from(pushDevices);
    const appOf = (deviceId: string) => devices.find((d) => d.id === deviceId)!.app;
    expect(appOf(rows.find((r) => r.userId === writer.id)!.deviceId)).toBe("team");
    expect(appOf(rows.find((r) => r.userId === reader.id)!.deviceId)).toBe("reader");
    expect(sent.flat().every((message) => message.body === "Toplantı yarın 18.00'de")).toBe(true);
  });

  it("plans, edits, cancels, and sends a planned one only once", async () => {
    const admin = adminActor((await createUser({ role: "admin" })).id);
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    const soon = new Date(Date.now() + 3_600_000);

    const planned = await createPushCampaign(admin, { body: "İlk metin", groups: ["team"], scheduledAt: soon.toISOString() }, noMeta);
    expect(planned.status).toBe("scheduled");
    expect(await inbox(writer)).toHaveLength(0);

    await updatePushCampaign(admin, planned.id, { body: "Yeni metin", groups: ["team"], scheduledAt: soon.toISOString() }, noMeta);
    expect(await dispatchDueCampaigns(new Date())).toBe(0);

    const later = new Date(soon.getTime() + 60_000);
    expect(await dispatchDueCampaigns(later)).toBe(1);
    expect(await dispatchDueCampaigns(later)).toBe(0);
    const rows = await inbox(writer);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.body).toBe("Yeni metin");
    await expect(updatePushCampaign(admin, planned.id, { body: "x", groups: ["team"], scheduledAt: soon.toISOString() }, noMeta)).rejects.toMatchObject({ status: 409 });

    const other = await createPushCampaign(admin, { body: "İptal", groups: ["team"], scheduledAt: soon.toISOString() }, noMeta);
    await cancelPushCampaign(admin, other.id, noMeta);
    expect(await dispatchDueCampaigns(later)).toBe(0);

    const overview = await pushCampaignOverview(admin, null);
    expect(overview.scheduled).toHaveLength(0);
    expect(overview.history.map((row) => row.status).sort()).toEqual(["cancelled", "sent"]);
  });

  it("is admin only, refuses a past time and an empty audience, keeps editable templates", async () => {
    const writer = await createUser({ role: "writer", writerStatus: "active" });
    const admin = adminActor((await createUser({ role: "admin" })).id);
    await expect(createPushCampaign(actorOf(writer), { body: "x", groups: ["team"] }, noMeta)).rejects.toMatchObject({ status: 403 });
    await expect(createPushCampaign(admin, { body: "x", groups: [] }, noMeta)).rejects.toMatchObject({ status: 400 });
    await expect(
      createPushCampaign(admin, { body: "x", groups: ["team"], scheduledAt: new Date(Date.now() - 3_600_000).toISOString() }, noMeta),
    ).rejects.toMatchObject({ status: 400 });

    const template = await savePushTemplate(admin, { name: "Hatırlatma", body: "Teslim tarihini unutmayın" }, noMeta);
    await savePushTemplate(admin, { id: template.id, name: "Hatırlatma", body: "Teslim yarın" }, noMeta);
    expect((await pushCampaignOverview(admin, null)).templates).toEqual([{ id: template.id, name: "Hatırlatma", body: "Teslim yarın" }]);
  });
});

describe("automatic notifications", () => {
  it("tells every member once when an issue is published", async () => {
    const reader = await createUser();
    await device(reader, "reader");
    const [issue] = await db.insert(issues).values({ number: 77, title: "Test", status: "published", adminOnly: false }).returning();
    await notifyIssuePublished(issue!.id);
    await notifyIssuePublished(issue!.id);
    const rows = await inbox(reader);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.kind).toBe("magazine.issue_published");
    expect(await db.select().from(pushDeliveries)).toHaveLength(1);
  });

  it("reminds only the writers without a topic in the topic window's last day", async () => {
    const done = await createUser({ role: "writer", writerStatus: "active" });
    const waiting = await createUser({ role: "writer", writerStatus: "active" });
    const now = new Date();
    const [issue] = await db
      .insert(issues)
      .values({
        number: 78,
        title: "Test",
        status: "planning",
        topicOpensAt: new Date(now.getTime() - 86_400_000),
        topicClosesAt: new Date(now.getTime() + 3_600_000),
      })
      .returning();
    await db.insert(topicProposals).values({ issueId: issue!.id, authorId: done.id, title: "Konu", description: "Açıklama", category: "Bilim" });

    expect(await remindTopicLastDay(now)).toBe(1);
    expect(await remindTopicLastDay(now)).toBe(0);
    expect(await db.select().from(notifications).where(and(eq(notifications.userId, waiting.id), eq(notifications.kind, "issue.topic_last_day")))).toHaveLength(1);
    expect(await inbox(done)).toHaveLength(0);
  });
});

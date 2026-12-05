/**
 * How the manor game is played (D-396): a number per step and day, a first
 * time told apart, the team left out, and every ending and room of the story
 * listed against the counts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { db, type Database } from "@/db/client";
import { manorGameCounts } from "@/db/schema";
import { isAppError } from "@/lib/errors";
import { manorStory } from "@/services/manor-game";
import { manorGameReport, recordManorStep } from "@/services/manor-game-stats";
import { resetTables, setupTestDatabase, teardownTestDatabase } from "../helpers/db";
import { actorOf, createUser } from "../helpers/factories";

let database: Database;
beforeAll(async () => {
  database = await setupTestDatabase();
});
afterAll(async () => {
  await teardownTestDatabase();
});
beforeEach(async () => {
  await resetTables(database);
});

const monday = new Date("2026-12-07T10:00:00Z");
const tuesday = new Date("2026-12-08T10:00:00Z");

describe("counting the manor game", () => {
  it("adds one per step to that day's number and counts a first time apart", async () => {
    await recordManorStep(null, { kind: "start", key: "", first: true }, monday);
    await Promise.all([
      recordManorStep(null, { kind: "start", key: "", first: false }, monday),
      recordManorStep(null, { kind: "start", key: "", first: true }, monday),
    ]);
    await recordManorStep(null, { kind: "start", key: "", first: false }, tuesday);

    const rows = await db.select().from(manorGameCounts);
    const byDay = Object.fromEntries(rows.map((row) => [row.day, { total: row.total, firsts: row.firsts }]));
    expect(byDay).toEqual({ "2026-12-07": { total: 3, firsts: 2 }, "2026-12-08": { total: 1, firsts: 0 } });
  });

  it("leaves the team's plays out and counts a member's", async () => {
    const editor = actorOf(await createUser({ role: "editor" }));
    const member = actorOf(await createUser({ role: "user" }));
    expect(await recordManorStep(editor, { kind: "start", key: "", first: true }, monday)).toEqual({ counted: false });
    expect(await recordManorStep(member, { kind: "start", key: "", first: true }, monday)).toEqual({ counted: true });
    const rows = await db.select().from(manorGameCounts);
    expect(rows.map((row) => row.total)).toEqual([1]);
  });

  it("stores nothing about the player: only kind, key, day and the two numbers", async () => {
    await recordManorStep(null, { kind: "lore", key: "", first: false }, monday);
    const [row] = await db.select().from(manorGameCounts);
    expect(Object.keys(row!).sort()).toEqual(["day", "firsts", "key", "kind", "total"]);
  });
});

describe("the admins' report", () => {
  it("lays the counts against every ending and room of the story", async () => {
    const story = manorStory();
    const [first, second] = Object.keys(story.endings);
    const room = Object.keys(story.scenes).find((id) => id !== story.startId)!;

    for (const first of [true, true, false]) await recordManorStep(null, { kind: "start", key: "", first }, monday);
    await recordManorStep(null, { kind: "scene", key: room, first: false }, monday);
    await recordManorStep(null, { kind: "ending", key: first!, first: true }, monday);
    await recordManorStep(null, { kind: "ending", key: first!, first: false }, tuesday);
    await recordManorStep(null, { kind: "ending", key: second!, first: true }, tuesday);
    await recordManorStep(null, { kind: "lore", key: "", first: false }, tuesday);

    const admin = actorOf(await createUser({ role: "admin" }));
    const report = await manorGameReport(admin, tuesday);

    expect(report).toMatchObject({ plays: 3, players: 2, finished: 3, lore: 1, last7Plays: 3 });
    expect(report.endings).toHaveLength(Object.keys(story.endings).length);
    expect(report.endings[0]).toMatchObject({ id: first, total: 2, people: 1, share: 66.7 });
    expect(report.endings.find((ending) => ending.id === second)).toMatchObject({ total: 1, people: 1 });
    expect(report.endings.filter((ending) => ending.total === 0)).toHaveLength(Object.keys(story.endings).length - 2);

    expect(report.scenes).toHaveLength(Object.keys(story.scenes).length);
    expect(report.scenes.find((scene) => scene.id === story.startId)?.arrivals).toBe(3);
    expect(report.scenes.find((scene) => scene.id === room)?.arrivals).toBe(1);

    expect(report.days).toEqual([
      { day: "2026-12-08", plays: 0, finished: 2 },
      { day: "2026-12-07", plays: 3, finished: 1 },
    ]);
  });

  it("is for the admins only", async () => {
    const editor = actorOf(await createUser({ role: "editor" }));
    const error = await manorGameReport(editor).then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(isAppError(error) && error.status).toBe(403);
  });
});

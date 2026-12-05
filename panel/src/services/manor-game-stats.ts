import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db/client";
import { manorGameCounts } from "@/db/schema";
import { canAccessAdminPanel, canAccessEditorPanel, type Actor } from "@/lib/auth/rbac";
import { forbidden } from "@/lib/errors";
import { manorStory } from "./manor-game";
import { turkeyDay } from "./issue-views";

/**
 * How the manor game is played (D-396).
 *
 * The same kind of counter as the issue's readings (D-344): a number per step
 * and day, nothing about the player. "How many people" comes from the
 * player's own browser, which keeps whether it entered before and which
 * endings it reached. A start carries only "first time"; a choice carries the
 * endings reached before, read here to tell a first ending and never stored.
 * The team's own plays are left out, because
 * they open the game far more often than a reader does.
 */

export type ManorStep = {
  kind: (typeof manorGameCounts.$inferInsert)["kind"];
  /** The room's or the ending's id; empty for a start and the lore. */
  key: string;
  /** The browser marked this as its first time (a first start, a first time at that ending). */
  first: boolean;
};

export async function recordManorStep(
  actor: Actor | null,
  step: ManorStep,
  now: Date = new Date(),
): Promise<{ counted: boolean }> {
  if (actor && canAccessEditorPanel(actor)) return { counted: false };

  // One statement, so two players at once both count (the D-344 pattern). No
  // number travels as a parameter into the arithmetic (D-078): a first time
  // and a repeat are two fixed expressions
  await db
    .insert(manorGameCounts)
    .values({ kind: step.kind, key: step.key, day: turkeyDay(now), total: 1, firsts: step.first ? 1 : 0 })
    .onConflictDoUpdate({
      target: [manorGameCounts.kind, manorGameCounts.key, manorGameCounts.day],
      set: step.first
        ? { total: sql`${manorGameCounts.total} + 1`, firsts: sql`${manorGameCounts.firsts} + 1` }
        : { total: sql`${manorGameCounts.total} + 1` },
    });
  return { counted: true };
}

type CountRow = typeof manorGameCounts.$inferSelect;

export type ManorEndingStat = {
  id: string;
  title: string;
  /** The ending's first closing line, so the admin sees whether it is a way out. */
  verdict: string;
  total: number;
  /** Browsers that reached it for the first time: about how many people. */
  people: number;
  /** Of every ending reached, the part that was this one (0–100). */
  share: number;
};

export type ManorSceneStat = { id: string; title: string; arrivals: number };

export type ManorGameReport = {
  plays: number;
  players: number;
  /** Plays that reached an ending (an ending is the last step of a play). */
  finished: number;
  lore: number;
  last7Plays: number;
  last30Plays: number;
  endings: ManorEndingStat[];
  scenes: ManorSceneStat[];
  days: { day: string; plays: number; finished: number }[];
};

/**
 * The counts laid against the story, for the admins. Every ending and room of
 * the text is listed, a never-reached one with zero, so a dead end shows. The
 * sums are taken here, so no date passes through SQL (D-078).
 */
export function buildManorGameReport(rows: CountRow[], now: Date = new Date()): ManorGameReport {
  const story = manorStory();
  const today = turkeyDay(now);
  const since7 = turkeyDay(new Date(now.getTime() - 6 * 86_400_000));
  const since30 = turkeyDay(new Date(now.getTime() - 29 * 86_400_000));

  const sum = (kind: CountRow["kind"], key: string | null, field: "total" | "firsts", since = "") =>
    rows
      .filter((row) => row.kind === kind && (key === null || row.key === key) && row.day >= since && row.day <= today)
      .reduce((total, row) => total + row[field], 0);

  const finished = sum("ending", null, "total");
  const endings = Object.values(story.endings)
    .map((ending) => {
      const total = sum("ending", ending.id, "total");
      return {
        id: ending.id,
        title: ending.title,
        verdict: ending.verdict[0] ?? "",
        total,
        people: sum("ending", ending.id, "firsts"),
        share: finished > 0 ? Math.round((total / finished) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => b.total - a.total || a.title.localeCompare(b.title, "tr"));

  // The entrance is reached by every start; the rest in the text's order
  const scenes = Object.values(story.scenes).map((scene) => ({
    id: scene.id,
    title: scene.title,
    arrivals: scene.id === story.startId ? sum("start", null, "total") : sum("scene", scene.id, "total"),
  }));

  const dayKeys = [...new Set(rows.filter((row) => row.kind === "start" || row.kind === "ending").map((row) => row.day))]
    // YYYY-MM-DD sorts as text
    .sort((a, b) => b.localeCompare(a));
  const days = dayKeys.map((day) => ({
    day,
    plays: rows.filter((row) => row.kind === "start" && row.day === day).reduce((total, row) => total + row.total, 0),
    finished: rows.filter((row) => row.kind === "ending" && row.day === day).reduce((total, row) => total + row.total, 0),
  }));

  return {
    plays: sum("start", null, "total"),
    players: sum("start", null, "firsts"),
    finished,
    lore: sum("lore", null, "total"),
    last7Plays: sum("start", null, "total", since7),
    last30Plays: sum("start", null, "total", since30),
    endings,
    scenes,
    days,
  };
}

export async function manorGameReport(actor: Actor, now: Date = new Date()): Promise<ManorGameReport> {
  if (!canAccessAdminPanel(actor)) throw forbidden();
  return buildManorGameReport(await db.select().from(manorGameCounts), now);
}

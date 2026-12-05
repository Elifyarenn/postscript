"use server";

/**
 * The manor game's steps (D-263). They change nothing, but they are the only
 * way the story reaches the browser, so each one checks the same door as the
 * page: while the game is a closed preview, calling an action directly
 * without the preview right gets a refusal, not a scene. Once a published
 * issue carries the game's page it is open to every reader (D-389).
 *
 * An open game's steps are counted (D-396): after the answer is sent, so a
 * count never slows a scene or breaks one. A closed preview is not counted.
 */
import { z } from "zod";
import { requireManorGamePreview } from "@/lib/auth/session";
import { readerSession } from "@/lib/auth/guard";
import { runInBackground } from "@/lib/background";
import { isAppError } from "@/lib/errors";
import { manorChoose, manorLore, manorStart, type ManorSceneView } from "@/services/manor-game";
import { manorGameIsPublic } from "@/services/issue-pages";
import { recordManorStep, type ManorStep } from "@/services/manor-game-stats";

export type ManorResult<T> = { ok: true; value: T } | { ok: false; error: string };

const choiceInput = z.strictObject({
  sceneId: z.string().trim().min(1).max(96),
  letter: z.string().regex(/^[A-Z]$/),
  /** The endings this browser reached before, so a first time can be told (D-396). */
  seenEndings: z.array(z.string().max(96)).max(64).optional(),
});

async function run<T>(body: () => T, count?: (value: T) => ManorStep): Promise<ManorResult<T>> {
  try {
    const open = await manorGameIsPublic();
    if (!open) await requireManorGamePreview();
    const value = body();
    if (open && count) {
      const step = count(value);
      await runInBackground(async () => {
        const context = await readerSession();
        await recordManorStep(context ? { ...context.user } : null, step);
      });
    }
    return { ok: true, value };
  } catch (error) {
    if (isAppError(error)) return { ok: false, error: error.message };
    console.error("Manor game action failed:", error);
    return { ok: false, error: "Malikânenin kapıları şu an açılmıyor." };
  }
}

const enterInput = z.strictObject({ firstVisit: z.boolean().optional() }).optional();

export async function enterManorAction(input?: { firstVisit?: boolean }): Promise<ManorResult<ManorSceneView>> {
  const parsed = enterInput.safeParse(input);
  const first = parsed.success && parsed.data?.firstVisit === true;
  return run(manorStart, () => ({ kind: "start", key: "", first }));
}

export async function chooseManorAction(input: {
  sceneId: string;
  letter: string;
  seenEndings?: string[];
}): Promise<ManorResult<ManorSceneView>> {
  const parsed = choiceInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Bu kapı malikânede yok." };
  const seen = parsed.data.seenEndings ?? [];
  return run(
    () => manorChoose(parsed.data.sceneId, parsed.data.letter),
    (next) =>
      next.kind === "ending"
        ? { kind: "ending", key: next.id, first: !seen.includes(next.id) }
        : { kind: "scene", key: next.id, first: false },
  );
}

export async function readManorLoreAction(): Promise<ManorResult<ReturnType<typeof manorLore>>> {
  return run(manorLore, () => ({ kind: "lore", key: "", first: false }));
}

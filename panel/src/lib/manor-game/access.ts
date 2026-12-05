/**
 * When the manor game stops being a closed preview (D-389).
 *
 * The game is a page of an issue now, so it opens with that issue: once an
 * issue the public may read carries a game page, the game is the public's
 * too, signed in or not. Until then only the preview accounts reach it
 * (D-263). Asking the same door as the reader (`mayReadIssue`) keeps the two
 * from disagreeing: unpublishing the issue closes the game again.
 */
import type { Issue } from "@/db/schema";
import { mayReadIssue } from "@/lib/issue-access";
import { pageGame, type PageBlock } from "@/lib/issue-blocks";

export type GamePageRow = Pick<Issue, "status" | "adminOnly"> & { blocks: PageBlock[] };

export function manorGameIsOpen(rows: GamePageRow[]): boolean {
  return rows.some((row) => mayReadIssue(null, row) && pageGame(row.blocks) === "manor");
}

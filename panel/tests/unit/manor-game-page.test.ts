// The game's page in an issue and when it opens the game to everyone (D-389)
import { describe, expect, it } from "vitest";
import { blockIsReady, pageGame, parseBlocks } from "@/lib/issue-blocks";
import { manorGameIsOpen, type GamePageRow } from "@/lib/manor-game/access";

const gameBlocks = parseBlocks([{ kind: "game" }]);

function row(over: Partial<GamePageRow>): GamePageRow {
  return { status: "published", adminOnly: false, blocks: gameBlocks, ...over };
}

describe("game block", () => {
  it("parses with the manor game as its default and is ready as it stands", () => {
    expect(gameBlocks).toEqual([{ kind: "game", game: "manor" }]);
    expect(blockIsReady(gameBlocks[0]!)).toBe(true);
    expect(pageGame(gameBlocks)).toBe("manor");
  });

  it("drops a game nobody wrote", () => {
    expect(parseBlocks([{ kind: "game", game: "chess" }])).toEqual([]);
  });

  it("is not a game page without the block", () => {
    expect(pageGame(parseBlocks([{ kind: "playlist" }]))).toBeNull();
  });
});

describe("manorGameIsOpen", () => {
  it("opens once a published issue carries the game page", () => {
    expect(manorGameIsOpen([row({})])).toBe(true);
  });

  it("stays a preview while the issue is not published", () => {
    expect(manorGameIsOpen([row({ status: "planning" })])).toBe(false);
  });

  it("stays a preview on the admins' working copy, even when published", () => {
    expect(manorGameIsOpen([row({ adminOnly: true })])).toBe(false);
  });

  it("needs the game page itself, not just a published issue", () => {
    expect(manorGameIsOpen([row({ blocks: parseBlocks([{ kind: "playlist" }]) })])).toBe(false);
    expect(manorGameIsOpen([])).toBe(false);
  });
});

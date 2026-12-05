import { describe, expect, it } from "vitest";
import { parseManorProgress, withEnding } from "@/lib/manor-game/progress";

// D-396: whatever the browser has stored reads safely
describe("parseManorProgress", () => {
  it("reads nothing as a first visit", () => {
    expect(parseManorProgress(null)).toEqual({ played: false, endings: [] });
  });

  it("reads what the game wrote", () => {
    expect(parseManorProgress('{"played":true,"endings":["son-1","son-2"]}')).toEqual({
      played: true,
      endings: ["son-1", "son-2"],
    });
  });

  it("drops anything broken or written by hand", () => {
    expect(parseManorProgress("not json")).toEqual({ played: false, endings: [] });
    expect(parseManorProgress('{"played":"yes","endings":[1,"son-1",null]}')).toEqual({
      played: false,
      endings: ["son-1"],
    });
    expect(parseManorProgress('{"endings":"son-1"}').endings).toEqual([]);
    expect(parseManorProgress(JSON.stringify({ played: true, endings: Array(100).fill("x") })).endings).toHaveLength(64);
  });
});

describe("withEnding", () => {
  it("adds an ending once", () => {
    const once = withEnding({ played: true, endings: [] }, "son-1");
    expect(once.endings).toEqual(["son-1"]);
    expect(withEnding(once, "son-1")).toBe(once);
  });
});

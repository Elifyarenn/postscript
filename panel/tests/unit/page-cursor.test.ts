import { describe, expect, it } from "vitest";
import { compareEntries, encodeCursor, parseCursor } from "@/lib/page-cursor";

const ID = "3f2b8c1e-1d2a-4c5b-9e8f-0a1b2c3d4e5f";

describe("page cursor (D-406)", () => {
  it("round-trips a composite cursor", () => {
    const at = new Date("2026-12-01T10:00:00.123Z");
    expect(parseCursor(encodeCursor(at, "p", ID))).toEqual({ at, kind: "p", id: ID });
  });

  it("still reads a bare ISO time from older app builds", () => {
    expect(parseCursor("2026-12-01T10:00:00.000Z")).toEqual({ at: new Date("2026-12-01T10:00:00.000Z"), kind: null, id: null });
  });

  it("is null when absent and undefined when malformed", () => {
    expect(parseCursor(null)).toBeNull();
    expect(parseCursor("yesterday")).toBeUndefined();
    expect(parseCursor(`2026-12-01T10:00:00Z~P~${ID}`)).toBeUndefined();
    expect(parseCursor("2026-12-01T10:00:00Z~p~1; drop table x")).toBeUndefined();
  });

  it("orders merged rows newest first, then kind, then id, all descending", () => {
    const at = new Date("2026-12-01T10:00:00Z");
    const rows = [
      { at, kind: "p", id: "a" },
      { at, kind: "r", id: "a" },
      { at: new Date("2026-12-01T11:00:00Z"), kind: "p", id: "z" },
      { at, kind: "p", id: "b" },
    ];
    expect(rows.sort(compareEntries).map((row) => `${row.kind}${row.id}`)).toEqual(["pz", "ra", "pb", "pa"]);
  });
});

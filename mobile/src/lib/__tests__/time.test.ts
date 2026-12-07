import { relativeTime } from "../time";

describe("relativeTime", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  it("counts minutes, hours and days, then falls back to a date", () => {
    expect(relativeTime("2026-12-07T11:59:30Z", now)).toBe("şimdi");
    expect(relativeTime("2026-12-07T11:15:00Z", now)).toBe("45 dk");
    expect(relativeTime("2026-12-07T07:00:00Z", now)).toBe("5 sa");
    expect(relativeTime("2026-12-04T12:00:00Z", now)).toBe("3 g");
    expect(relativeTime("2026-11-01T12:00:00Z", now)).toMatch(/2026/);
  });
  it("is empty for missing or broken input", () => {
    expect(relativeTime(null, now)).toBe("");
    expect(relativeTime("nope", now)).toBe("");
  });
});

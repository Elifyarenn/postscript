// The front page banner's issue (D-390)
import { describe, expect, it } from "vitest";
import { pickBannerIssue } from "@/lib/home-issue";

const one = { number: 1, title: "Obsession" };
const two = { number: 2, title: "Gotizm" };

describe("pickBannerIssue", () => {
  it("announces the issue being made while it is not out", () => {
    expect(pickBannerIssue(one, two, true)).toEqual({ issue: two, upcoming: true });
  });

  it("gives the banner back to the newest issue once it is published", () => {
    // Publishing issue 2 moves the active issue on to 3, or to none at all
    expect(pickBannerIssue(two, null, false)).toEqual({ issue: two, upcoming: false });
  });

  it("keeps the newest issue on the banner while the next one has no pages yet", () => {
    const three = { number: 3, title: "" };
    expect(pickBannerIssue(two, three, false)).toEqual({ issue: two, upcoming: false });
  });

  it("ignores an active issue behind what readers already have", () => {
    expect(pickBannerIssue(two, one, true)).toEqual({ issue: two, upcoming: false });
  });

  it("announces the first issue before anything is published", () => {
    expect(pickBannerIssue(undefined, one, true)).toEqual({ issue: one, upcoming: true });
    expect(pickBannerIssue(undefined, null, false)).toBeNull();
  });
});

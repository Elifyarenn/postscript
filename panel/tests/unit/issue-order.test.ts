// Which articles hold a place in their issue's contents (D-391)
import { describe, expect, it } from "vitest";
import { holdsIssuePlace } from "@/lib/issue-order";

describe("holdsIssuePlace", () => {
  it("leaves archived and withdrawn articles out of the issue's order", () => {
    expect(holdsIssuePlace("archived")).toBe(false);
    expect(holdsIssuePlace("withdrawn")).toBe(false);
  });

  it("keeps every article still on its way to, or in, the issue", () => {
    for (const status of ["draft", "in_review", "ready_for_publishing", "scheduled", "published"] as const) {
      expect(holdsIssuePlace(status)).toBe(true);
    }
  });
});

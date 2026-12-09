import { isNewer } from "../version";

describe("isNewer (D-413)", () => {
  it("compares versions part by part, not as text", () => {
    expect(isNewer("1.2.10", "1.2.9")).toBe(true);
    expect(isNewer("1.0.0", "1.0.0")).toBe(false);
    expect(isNewer("1.0", "1.0.1")).toBe(false);
    expect(isNewer("2.0.0", "1.9.9")).toBe(true);
  });
});

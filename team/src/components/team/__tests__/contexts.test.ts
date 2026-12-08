import { dutiesOf } from "../contexts";
import type { TeamMe } from "@/api/types";

function team(overrides: { role: string; writerStatus?: string | null; panels: Partial<TeamMe["panels"]> }): TeamMe {
  return {
    me: { role: overrides.role, writerStatus: overrides.writerStatus ?? null },
    panels: { writer: false, editor: false, admin: false, illustrator: false, ...overrides.panels },
  } as unknown as TeamMe;
}

describe("dutiesOf", () => {
  it("gives an admin the admin and writer duties", () => {
    expect(dutiesOf(team({ role: "admin", panels: { admin: true, editor: true, writer: true } }))).toEqual(["admin", "writer"]);
  });

  it("gives a hybrid editor both desks", () => {
    expect(dutiesOf(team({ role: "editor", writerStatus: "active", panels: { editor: true, writer: true } }))).toEqual(["editor", "writer"]);
  });

  it("gives an illustrator only the drawing desk", () => {
    expect(dutiesOf(team({ role: "user", panels: { illustrator: true } }))).toEqual(["illustrator"]);
  });
});

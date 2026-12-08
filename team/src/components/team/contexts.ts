/** The duties a person may switch between on the tabs, from the server's `team.me`. */
import type { TeamMe } from "@/api/types";

export type Duty = "writer" | "editor" | "admin" | "illustrator";

export const DUTY_LABEL: Record<Duty, string> = { writer: "Yazar", editor: "Editör", admin: "Yönetici", illustrator: "Tasarımcı" };

export function dutiesOf(team: TeamMe): Duty[] {
  const duties: Duty[] = [];
  if (team.panels.admin) duties.push("admin");
  if (team.panels.editor && team.me.role === "editor") duties.push("editor");
  if (team.panels.writer && (team.me.writerStatus !== null || team.panels.admin)) duties.push("writer");
  if (team.panels.illustrator) duties.push("illustrator");
  return duties;
}

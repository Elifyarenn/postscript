/**
 * PostScript Team's read side (D-409): the data each panel page loads, as
 * JSON. Every view runs the page's own guard first, then the page's own
 * service calls, so the app sees exactly what the web page would show the
 * same account, and nothing more.
 */
import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { users, type Role } from "@/db/schema";
import { assertSessionRole, type AuthContext, type SessionUser } from "@/lib/auth/session";
import { canAccessEditorPanel, canAccessIllustratorPanel, type Actor } from "@/lib/auth/rbac";
import { AppError, forbidden } from "@/lib/errors";
import { periodState, submissionPeriod, topicPeriod, type IssuePeriods } from "@/lib/issue-periods";
import type { RequestMeta } from "@/services/auth";

export type ViewContext = {
  context: AuthContext;
  user: SessionUser;
  actor: Actor;
  query: URLSearchParams;
  meta: RequestMeta;
};

export type TeamView = (c: ViewContext) => Promise<unknown>;

/** `guardPanel(minimum)`: the role, the operational checks and, for staff, the second factor. */
export function panel(c: ViewContext, minimum: Role): SessionUser {
  return assertSessionRole(c.context, minimum).user;
}

/** `guardWriterInnerPages`: an active writer with no announcement waiting for acknowledgement. */
export async function writerInner(c: ViewContext): Promise<SessionUser> {
  const user = panel(c, "writer");
  if (canAccessEditorPanel(user)) return user;
  if (user.writerStatus === "suspended") throw forbidden("Yazarlığınız askıya alınmış; yalnızca duyurular ve sözleşmeniz açık.");
  const { pendingAcknowledgements } = await import("@/services/announcements");
  if ((await pendingAcknowledgements({ ...user })).length > 0) {
    throw new AppError("announcement_required", "Devam etmeden önce onay bekleyen duyuruyu okuyup onaylayın.");
  }
  return user;
}

/** `guardAdminWithinEditor`: the editorial pages only the admins open. */
export function adminWithinEditor(c: ViewContext): SessionUser {
  const user = panel(c, "editor");
  if (user.role !== "admin") throw forbidden();
  return user;
}

/** `guardIllustratorPanel`: the çizer mark, read from the account on every request. */
export async function illustrator(c: ViewContext): Promise<SessionUser> {
  const [row] = await db.select({ isIllustrator: users.isIllustrator }).from(users).where(eq(users.id, c.user.id)).limit(1);
  if (!canAccessIllustratorPanel(c.user, row?.isIllustrator === true)) throw forbidden();
  return c.user;
}

/** An issue's two windows with their state now, so the app need not repeat the rules. */
export function periodsOf(issue: IssuePeriods, now = new Date()) {
  const topic = topicPeriod(issue);
  const submission = submissionPeriod(issue);
  return {
    topic: { ...topic, state: periodState(topic, now) },
    submission: { ...submission, state: periodState(submission, now) },
  };
}

export function param(c: ViewContext, name: string): string | null {
  const value = c.query.get(name);
  return value === null || value.trim() === "" ? null : value.trim();
}

export function requiredParam(c: ViewContext, name: string): string {
  const value = param(c, name);
  if (value === null) throw new AppError("bad_request", `"${name}" eksik.`);
  return value;
}

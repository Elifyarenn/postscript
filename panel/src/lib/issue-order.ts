/**
 * The articles that hold no place in their issue's contents (D-391): taken
 * off the air (archived) or withdrawn by the magazine. They stay attached to
 * the issue (`articles.issue_id` is NOT NULL, D-261) and keep their history,
 * but the order of the issue skips them.
 */
import type { ArticleStatus } from "@/db/schema";

export const OUT_OF_ISSUE_ORDER = ["archived", "withdrawn"] as const satisfies readonly ArticleStatus[];

export function holdsIssuePlace(status: ArticleStatus): boolean {
  return !(OUT_OF_ISSUE_ORDER as readonly ArticleStatus[]).includes(status);
}

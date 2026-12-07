import { notFound } from "next/navigation";
import type { SessionUser } from "@/lib/auth/session";
import { isAppError } from "@/lib/errors";
import { readIssuePages } from "@/services/issue-pages";
import { toReaderPages } from "@/services/reader-pages";
import { MagazineReader } from "@/components/magazine-reader";

/**
 * The magazine reader (D-234, D-240).
 *
 * Whether this reader may be opened at all is decided in `readIssuePages`, not
 * here: a published issue is open to everyone (D-257), an unpublished issue
 * answers 404 to everyone outside the panel, and
 * the working issue answers 404 to everyone but an admin. The pictures are
 * fetched through the page's own guarded route, so they are as closed as the
 * issue is.
 *
 * Markdown belongs to the older template pages and is turned into sanitised
 * HTML here, on the server, so the browser carries no parser.
 */
export async function ReaderView({
  number,
  user,
  startPageId,
}: {
  number: string;
  /** null for the cached copy visitors without a session get (D-354). */
  user: SessionUser | null;
  /** `?s=`: the page a link opens at; the cached copy has none. */
  startPageId: string | null;
}) {

  const parsed = Number(number);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 2_147_483_647) notFound();

  const reader = await readIssuePages(user ? { ...user } : null, parsed).catch((error: unknown) => {
    if (isAppError(error) && error.status === 404) notFound();
    throw error;
  });

  const pages = await toReaderPages(reader);

  return (
    <MagazineReader
      issueNumber={reader.issue.number}
      issueTitle={reader.issue.title}
      theme={reader.issue.theme}
      pages={pages}
      quizzes={reader.quizzes}
      manorCover={reader.manorCover}
      preview={reader.preview}
      adminOnly={reader.issue.adminOnly}
      startPageId={startPageId}
      backHref={`/magazine/issues/${reader.issue.number}`}
    />
  );
}

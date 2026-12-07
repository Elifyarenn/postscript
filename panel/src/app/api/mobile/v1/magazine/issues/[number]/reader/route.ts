/**
 * GET /api/mobile/v1/magazine/issues/:number/reader — the reader's pages,
 * built by the same door (`readIssuePages`) and assembly (`toReaderPages`) as
 * the web reader. The app reads as an anonymous visitor: staff previews stay
 * on the web panel, so the mobile copy of an issue is always the public one.
 */
import { handle, type Params } from "@/lib/mobile-api";
import { publicJson } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { readIssuePages } from "@/services/issue-pages";
import { toReaderPages } from "@/services/reader-pages";

export async function GET(request: Request, { params }: Params<"number">) {
  return handle(async () => {
    const number = Number((await params).number);
    if (!Number.isInteger(number) || number < 1 || number > 2_147_483_647) throw notFound("Sayı bulunamadı.");
    const reader = await readIssuePages(null, number);
    if (reader.preview) throw notFound("Sayı bulunamadı.");
    const pages = await toReaderPages(reader);
    return publicJson(
      {
        issue: { number: reader.issue.number, title: reader.issue.title, theme: reader.issue.theme, blurb: reader.issue.blurb },
        pages,
        quizzes: reader.quizzes,
      },
      request,
      { maxAge: 300, staleWhileRevalidate: 3600 },
    );
  });
}

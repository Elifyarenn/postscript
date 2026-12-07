/** POST / DELETE /api/mobile/v1/magazine/articles/:slug/bookmark */
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { notFound } from "@/lib/errors";
import { bookmarkArticle, removeBookmark } from "@/services/social";
import { publishedArticleIdBySlug } from "@/services/public";

async function run(request: Request, params: Params<"slug">["params"], on: boolean) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { slug } = await params;
    const articleId = await publishedArticleIdBySlug(slug);
    if (!articleId) throw notFound("Yazı bulunamadı.");
    await (on ? bookmarkArticle : removeBookmark)({ ...user }, articleId);
    return privateJson({ ok: true });
  });
}

export async function POST(request: Request, { params }: Params<"slug">) {
  return run(request, params, true);
}

export async function DELETE(request: Request, { params }: Params<"slug">) {
  return run(request, params, false);
}

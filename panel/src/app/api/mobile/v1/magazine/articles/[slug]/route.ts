/**
 * GET /api/mobile/v1/magazine/articles/:slug — the public article; with a
 * session also the comments (members' names stay with members, D-257) and
 * whether it is bookmarked. Withdrawn is 410, anything unpublished 404.
 */
import { handle, optionalMobileAuth, privateJson, type Params } from "@/lib/mobile-api";
import { getPublicArticle, publishedArticleIdBySlug } from "@/services/public";
import { listCommentsForArticle } from "@/services/community";
import { isArticleBookmarked } from "@/services/social";

export async function GET(request: Request, { params }: Params<"slug">) {
  return handle(async () => {
    const { slug } = await params;
    // Throws 410 for a withdrawn article and 404 for anything else unpublished
    const article = await getPublicArticle(slug);
    const context = await optionalMobileAuth(request);
    const articleId = context ? await publishedArticleIdBySlug(slug) : null;
    const [comments, bookmarked] =
      context && articleId
        ? await Promise.all([listCommentsForArticle(articleId), isArticleBookmarked({ ...context.user }, articleId)])
        : [null, false];
    // The list's name falls back to the real name for members with neither a pen
    // name nor a handle; the API never returns real names, so "Üye" stands in
    const safeComments = comments?.map((comment) => ({
      ...comment,
      authorName: comment.authorPenName ?? (comment.authorUsername ? `@${comment.authorUsername}` : comment.authorName ? "Üye" : null),
    }));
    return privateJson({ article, comments: safeComments ?? null, bookmarked, signedIn: context !== null });
  });
}

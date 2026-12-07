/**
 * GET /api/mobile/v1/communities/:slug/articles — a category community's
 * "Dergi Yazıları" tab (D-405): that category's readable articles, by the
 * same name match and visibility rules as the web. Not a category: 404.
 */
import { handle, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { notFound } from "@/lib/errors";
import { getCommunity } from "@/services/communities";
import { isCategoryCommunity, listCategoryArticles } from "@/services/article-profiles";

export async function GET(request: Request, { params }: Params<"slug">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { slug } = await params;
    const community = await getCommunity({ ...user }, slug);
    if (!(await isCategoryCommunity(community.name))) throw notFound("Bu toplulukta dergi yazıları sekmesi yok.");
    return privateJson({ articles: await listCategoryArticles(community.name) });
  });
}

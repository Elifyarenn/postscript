/**
 * GET /api/mobile/v1/communities/:slug?before= — a community and a page of its
 * posts. An archived community answers with `archived: true` and no posts.
 * `isCategory` says whether the "Dergi Yazıları" tab exists (D-405); its list
 * is GET …/articles.
 */
import { cursorParam, handle, intParam, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { getCommunity } from "@/services/communities";
import { isCategoryCommunity } from "@/services/article-profiles";
import { listCommunityPostsPage } from "@/services/posts";
import { toPostDto } from "@/services/mobile";

export async function GET(request: Request, { params }: Params<"slug">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { slug } = await params;
    const community = await getCommunity({ ...user }, slug);
    const isCategory = await isCategoryCommunity(community.name);
    if (community.archived) return privateJson({ community, isCategory, posts: [], nextCursor: null });
    const limit = intParam(request, "limit", 20, 5, 50);
    const page = await listCommunityPostsPage({ ...user }, community.id, limit, cursorParam(request));
    return privateJson({ community, isCategory, posts: page.posts.map(toPostDto), nextCursor: page.nextCursor });
  });
}

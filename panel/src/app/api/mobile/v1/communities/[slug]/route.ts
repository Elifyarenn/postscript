/**
 * GET /api/mobile/v1/communities/:slug?before= — a community and a page of its
 * posts. An archived community answers with `archived: true` and no posts.
 */
import { cursorParam, handle, intParam, privateJson, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { getCommunity } from "@/services/communities";
import { listCommunityPosts } from "@/services/posts";
import { toPostDto } from "@/services/mobile";

export async function GET(request: Request, { params }: Params<"slug">) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const { slug } = await params;
    const community = await getCommunity({ ...user }, slug);
    if (community.archived) return privateJson({ community, posts: [], nextCursor: null });
    const limit = intParam(request, "limit", 20, 5, 50);
    const posts = await listCommunityPosts({ ...user }, community.id, limit, cursorParam(request));
    const last = posts[posts.length - 1];
    return privateJson({
      community,
      posts: posts.map(toPostDto),
      nextCursor: posts.length === limit && last ? new Date(last.createdAt).toISOString() : null,
    });
  });
}

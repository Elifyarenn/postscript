/**
 * GET /api/mobile/v1/explore — the ranked posts of all time (likes,
 * then reposts, then recency; a plain rule, not a recommendation), member
 * suggestions and the open communities.
 */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listExplorePosts, suggestMembers } from "@/services/posts";
import { listCommunities } from "@/services/communities";
import { toPostDto } from "@/services/mobile";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const actor = { ...user };
    const [posts, suggestions, communities] = await Promise.all([
      listExplorePosts(actor, 30, { windowDays: null }),
      suggestMembers(actor, 8),
      listCommunities(actor),
    ]);
    return privateJson({ posts: posts.map(toPostDto), suggestions, communities });
  });
}

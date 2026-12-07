/** GET /api/mobile/v1/feed?before= — the home feed, a page at a time; suggestions on the first page. */
import { cursorParam, handle, intParam, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listHomeFeedPage, suggestMembers } from "@/services/posts";
import { toPostDto } from "@/services/mobile";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const before = cursorParam(request);
    const limit = intParam(request, "limit", 20, 5, 50);
    const [page, suggestions] = await Promise.all([
      listHomeFeedPage({ ...user }, limit, before),
      before ? Promise.resolve([]) : suggestMembers({ ...user }, 5),
    ]);
    return privateJson({ posts: page.posts.map(toPostDto), nextCursor: page.nextCursor, suggestions });
  });
}

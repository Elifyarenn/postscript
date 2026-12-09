/**
 * GET /api/mobile/v1/search?q= — one search over article titles, members and
 * posts (D-412). Articles are public; members and posts follow their own
 * lists' rules (a signed-in member who may use the community), so a guest or
 * an account without a username gets articles only.
 */
import { handle, optionalMobileAuth, privateJson } from "@/lib/mobile-api";
import { listRecentArticles } from "@/services/public";
import { searchMembers } from "@/services/social";
import { searchPosts } from "@/services/posts";
import { toPostDto } from "@/services/mobile";

/** A community refusal (no username, banned) means "no community results", not a failed search. */
async function orNothing<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch {
    return [];
  }
}

export async function GET(request: Request) {
  return handle(async () => {
    const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 40);
    if (query.length < 2) return privateJson({ articles: [], members: [], posts: [] });
    const auth = await optionalMobileAuth(request);
    const actor = auth ? { ...auth.user } : null;
    const [articles, members, posts] = await Promise.all([
      listRecentArticles(10, { query }, 0),
      actor ? orNothing(() => searchMembers(actor, query, 10)) : Promise.resolve([]),
      actor ? orNothing(() => searchPosts(actor, query, 20)) : Promise.resolve([]),
    ]);
    return privateJson({ articles, members, posts: posts.map(toPostDto) });
  });
}

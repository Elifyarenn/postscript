/** GET /api/mobile/v1/me/bookmarks — saved articles and saved posts, two separate lists. */
import { handle, privateJson, requireMobileAuth } from "@/lib/mobile-api";
import { listBookmarkedArticles } from "@/services/social";
import { listBookmarkedPosts } from "@/services/posts";
import { toPostDto } from "@/services/mobile";

export async function GET(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    const [articles, posts] = await Promise.all([listBookmarkedArticles({ ...user }), listBookmarkedPosts({ ...user })]);
    return privateJson({ articles, posts: posts.map(toPostDto) });
  });
}

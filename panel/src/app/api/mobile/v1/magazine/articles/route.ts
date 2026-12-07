/** GET /api/mobile/v1/magazine/articles?query=&category=&limit= — published articles, newest first. */
import { handle, intParam } from "@/lib/mobile-api";
import { publicJson } from "@/lib/api";
import { listRecentArticles } from "@/services/public";

export async function GET(request: Request) {
  return handle(async () => {
    const search = new URL(request.url).searchParams;
    const filter: Record<string, string> = {};
    const query = search.get("query")?.trim();
    const category = search.get("category")?.trim();
    if (query) filter.query = query;
    if (category) filter.category = category;
    const articles = await listRecentArticles(intParam(request, "limit", 20, 1, 50), filter);
    return publicJson({ articles }, request);
  });
}

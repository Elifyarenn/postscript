/**
 * GET /api/mobile/v1/magazine/articles?query=&category=&limit=&offset= —
 * published articles, newest first, a page at a time with the filters kept.
 * `nextOffset` is null on the last page.
 */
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
    const limit = intParam(request, "limit", 20, 1, 50);
    const offset = intParam(request, "offset", 0, 0, 100_000);
    const articles = await listRecentArticles(limit, filter, offset);
    return publicJson({ articles, nextOffset: articles.length === limit ? offset + limit : null }, request);
  });
}

/**
 * GET /api/mobile/v1/magazine/random?exclude=slug,slug — "Rastgele Oku": the
 * same pick as the web button (D-401, D-402), answered as the reader page it
 * opens, never as an article to open on its own.
 */
import { NextResponse } from "next/server";
import { handle } from "@/lib/mobile-api";
import { pickRandomArticle } from "@/services/public";

const READER_HREF = /^\/magazine\/issues\/(\d+)\/oku\?s=([0-9a-f-]{36})$/;

export async function GET(request: Request) {
  return handle(async () => {
    const raw = new URL(request.url).searchParams.get("exclude") ?? "";
    const exclude = raw
      .split(",")
      .map((slug) => slug.trim())
      .filter((slug) => /^[a-z0-9-]{1,200}$/.test(slug))
      .slice(0, 20);
    const picked = await pickRandomArticle(exclude);
    const match = picked ? READER_HREF.exec(picked.href) : null;
    return NextResponse.json(
      picked && match
        ? { slug: picked.slug, issueNumber: Number(match[1]), pageId: match[2] }
        : { slug: null, issueNumber: null, pageId: null },
      { headers: { "cache-control": "no-store" } },
    );
  });
}

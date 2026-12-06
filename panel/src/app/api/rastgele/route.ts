import { NextResponse } from "next/server";
import { pickRandomArticle } from "@/services/public";

/**
 * GET /api/rastgele?haric=slug,slug — one published article at random, as the
 * address of the magazine page it starts on (D-401). A public read: slugs and
 * reader addresses are on the public pages already. `haric` carries what this
 * tab was just given, so a second press brings something else.
 */
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("haric") ?? "";
  const exclude = raw
    .split(",")
    .map((slug) => slug.trim())
    .filter((slug) => /^[a-z0-9-]{1,200}$/.test(slug))
    .slice(0, 20);

  const picked = await pickRandomArticle(exclude);
  return NextResponse.json(picked ?? { slug: null, href: "/magazine/issues" }, {
    headers: { "cache-control": "no-store" },
  });
}

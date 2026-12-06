import { env } from "@/lib/env";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/seo";
import { listFeedArticles } from "@/services/public";

// Drawn on request, never at build time: the build has no database
export const dynamic = "force-dynamic";

/** Text and attribute content for XML: the five characters that would end a tag or an entity. */
function xml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * GET /rss.xml — the published web articles, newest first (D-401). A public
 * read, like the sitemap: the same read model as the reading screen, so a
 * scheduled article or the admins' working issue never appears. Pen names only.
 * Kept on the CDN for a quarter of an hour, so a feed reader polling every
 * minute does not wake the database.
 */
export async function GET() {
  const base = env().SITE_URL.replace(/\/+$/, "");
  const items = await listFeedArticles(30);

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel>
<title>${xml(SITE_NAME)}</title>
<link>${base}/</link>
<description>${xml(SITE_DESCRIPTION)}</description>
<language>tr</language>
<atom:link href="${base}/rss.xml" rel="self" type="application/rss+xml"/>
${items
  .map((item) => {
    const url = `${base}/magazine/articles/${encodeURIComponent(item.slug)}`;
    return `<item>
<title>${xml(item.title)}</title>
<link>${url}</link>
<guid isPermaLink="true">${url}</guid>
${item.publishedAt ? `<pubDate>${item.publishedAt.toUTCString()}</pubDate>` : ""}
${item.authorName ? `<dc:creator>${xml(item.authorName)}</dc:creator>` : ""}
${item.category ? `<category>${xml(item.category)}</category>` : ""}
<description>${xml(item.excerpt)}</description>
</item>`;
  })
  .join("\n")}
</channel>
</rss>
`;

  return new Response(body, {
    headers: {
      "content-type": "application/rss+xml; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=900",
    },
  });
}

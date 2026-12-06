/**
 * Which page of an issue carries which article, and the days a run of
 * articles goes out on (D-401). Pure, so the rules are unit tested; the
 * service reads and writes the rows.
 *
 * An article and its page share no key: the page knows its contents title,
 * the article its own title. The two were typed by different people, so they
 * differ in case (Turkish İ/ı), quote marks and a trailing full stop, never in
 * words. They are compared with all of that taken out.
 */

/** Statuses of an article that is on its way out or already out; a draft or an archived copy is never linked. */
export const LINKABLE_STATUSES = ["accepted", "awaiting_rights", "ready_for_publishing", "scheduled", "published"] as const;

export function normalizeTitle(title: string): string {
  return title
    .toLocaleLowerCase("tr-TR")
    // An English capital I lowers to a dotless ı in Turkish; "CORALINE" and "Coraline" are one title
    .replace(/ı/g, "i")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

type PageLike = { id: string; position: number; tocTitle: string | null; articleId: string | null };
type ArticleLike = { id: string; title: string; status: string };

export type PageArticleMatch = {
  /** Pages to point at an article: only pages that point at none yet. */
  links: { pageId: string; articleId: string }[];
  /** Articles of the issue that no page carries (a web-only article, or a renamed one). */
  unmatched: ArticleLike[];
  /** Titles two live articles share; neither is linked, a person has to choose. */
  ambiguous: string[];
};

export function matchPagesToArticles(pages: PageLike[], articles: ArticleLike[]): PageArticleMatch {
  const linkable = articles.filter((article) => (LINKABLE_STATUSES as readonly string[]).includes(article.status));

  const byTitle = new Map<string, ArticleLike[]>();
  for (const article of linkable) {
    const key = normalizeTitle(article.title);
    if (!key) continue;
    byTitle.set(key, [...(byTitle.get(key) ?? []), article]);
  }

  const ambiguous = [...byTitle.values()].filter((group) => group.length > 1).map((group) => group[0]!.title);
  // An article already linked by hand keeps its page and is not linked twice
  const alreadyLinked = new Set(pages.map((page) => page.articleId).filter((id): id is string => id !== null));

  const links: { pageId: string; articleId: string }[] = [];
  const linked = new Set<string>(alreadyLinked);
  // The first page carrying the title is where the article starts
  for (const page of [...pages].sort((a, b) => a.position - b.position)) {
    if (page.articleId || !page.tocTitle) continue;
    const group = byTitle.get(normalizeTitle(page.tocTitle));
    if (!group || group.length !== 1) continue;
    const article = group[0]!;
    if (linked.has(article.id)) continue;
    links.push({ pageId: page.id, articleId: article.id });
    linked.add(article.id);
  }

  const ambiguousKeys = new Set(ambiguous.map(normalizeTitle));
  return {
    links,
    unmatched: linkable.filter((article) => !linked.has(article.id) && !ambiguousKeys.has(normalizeTitle(article.title))),
    ambiguous,
  };
}

/** Turkey keeps UTC+3 all year (no daylight saving since 2016). */
const TURKEY_OFFSET_MS = 3 * 60 * 60_000;

/** "YYYY-MM-DD" in Turkey's calendar for an instant. */
export function turkeyDay(instant: Date): string {
  return new Date(instant.getTime() + TURKEY_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Midnight of a Turkish calendar day, as an instant. The daily run starts at
 * 03:00 UTC (06:00 in Turkey; on Hobby within that hour), so an article timed
 * at midnight is out on the morning of its day.
 */
export function turkeyMidnight(day: string): Date {
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, date) - TURKEY_OFFSET_MS);
}

export function isCalendarDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return turkeyDay(turkeyMidnight(value)) === value;
}

/**
 * `count` consecutive free days from `firstDay`, one article each, stepping
 * over days that already have an article timed (from any issue), so the
 * magazine never puts out two on one day.
 */
export function dailySlots(firstDay: string, count: number, taken: ReadonlySet<string>): string[] {
  const slots: string[] = [];
  let at = turkeyMidnight(firstDay).getTime();
  while (slots.length < count) {
    const day = turkeyDay(new Date(at));
    if (!taken.has(day)) slots.push(day);
    at += 24 * 60 * 60_000;
  }
  return slots;
}

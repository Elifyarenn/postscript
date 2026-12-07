/**
 * The magazine's data hooks. Public payloads are remembered on the device
 * after each good answer, and shown again (marked stale) only when the server
 * cannot be reached: a 404 or 410 must never be papered over with an old copy.
 */
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api, isApiError } from "@/api/client";
import type {
  ArticleCard,
  ArticleResponse,
  AuthorPage,
  IssueCard,
  IssueContents,
  ReaderPayload,
} from "@/api/magazine-types";
import { recallPublic, rememberPublic } from "@/lib/storage";
import { loadDownloadedIssue } from "@/lib/offline-store";
import { useSession } from "@/lib/session";

export type Cached<T> = { value: T; staleSince: string | null };

async function withOfflineCopy<T>(cacheName: string, load: () => Promise<T>): Promise<Cached<T>> {
  try {
    const value = await load();
    void rememberPublic(cacheName, value);
    return { value, staleSince: null };
  } catch (error) {
    if (isApiError(error) && (error.code === "network" || error.code === "timeout")) {
      const copy = await recallPublic<T>(cacheName);
      if (copy) return { value: copy.data, staleSince: copy.savedAt };
    }
    throw error;
  }
}

export function useIssues() {
  return useQuery({
    queryKey: ["magazine", "issues"],
    queryFn: () => withOfflineCopy("issues", async () => (await api<{ issues: IssueCard[] }>("/magazine/issues")).issues),
    staleTime: 5 * 60_000,
  });
}

export type ArticlePage = { articles: ArticleCard[]; nextOffset: number | null; staleSince: string | null };

const ARTICLE_PAGE = 20;

/**
 * The article list a page at a time (`offset` / `nextOffset`), with the search
 * and category kept on every page. Only the unfiltered first page is kept for
 * offline reading; a search is a moment's question.
 */
export function useArticlePages(filter: { query?: string; category?: string }) {
  const cacheable = !filter.query && !filter.category;
  return useInfiniteQuery({
    queryKey: ["magazine", "article-pages", filter.category ?? "", filter.query ?? ""],
    queryFn: async ({ pageParam }): Promise<ArticlePage> => {
      const load = () =>
        api<{ articles: ArticleCard[]; nextOffset: number | null }>("/magazine/articles", {
          query: { query: filter.query, category: filter.category, limit: ARTICLE_PAGE, offset: pageParam },
        });
      if (cacheable && pageParam === 0) {
        const cached = await withOfflineCopy("articles.page0", load);
        return { ...cached.value, staleSince: cached.staleSince };
      }
      return { ...(await load()), staleSince: null };
    },
    initialPageParam: 0,
    // An offline copy of page one has no trustworthy continuation
    getNextPageParam: (last) => (last.staleSince ? undefined : (last.nextOffset ?? undefined)),
    staleTime: 60_000,
  });
}

/** The pages as one list; an article that moved between pages appears once. */
export function flattenArticlePages(pages: readonly { articles: readonly ArticleCard[] }[] | undefined): ArticleCard[] {
  const seen = new Set<string>();
  const list: ArticleCard[] = [];
  for (const page of pages ?? []) {
    for (const article of page.articles) {
      if (seen.has(article.slug)) continue;
      seen.add(article.slug);
      list.push(article);
    }
  }
  return list;
}

export function useCategories() {
  return useQuery({
    queryKey: ["magazine", "categories"],
    queryFn: () =>
      withOfflineCopy(
        "categories",
        async () => (await api<{ categories: { category: string; count: number }[] }>("/magazine/categories")).categories,
      ),
    staleTime: 10 * 60_000,
  });
}

export function useIssue(number: number) {
  return useQuery({
    queryKey: ["magazine", "issue", number],
    queryFn: () => withOfflineCopy(`issue.${number}`, async () => (await api<{ issue: IssueContents }>(`/magazine/issues/${number}`)).issue),
    enabled: Number.isInteger(number) && number > 0,
    staleTime: 5 * 60_000,
  });
}

export function useReader(number: number) {
  return useQuery({
    queryKey: ["magazine", "reader", number],
    queryFn: async (): Promise<Cached<ReaderPayload> & { downloaded?: boolean }> => {
      // A downloaded issue reads from this phone, pictures included
      const saved = await loadDownloadedIssue(number);
      if (saved) return { value: saved.payload, staleSince: null, downloaded: true };
      return withOfflineCopy(`reader.${number}`, () => api<ReaderPayload>(`/magazine/issues/${number}/reader`));
    },
    enabled: Number.isInteger(number) && number > 0,
    staleTime: 5 * 60_000,
  });
}

export function useAuthor(slug: string) {
  return useQuery({
    queryKey: ["magazine", "author", slug],
    queryFn: () => withOfflineCopy(`author.${slug}`, async () => (await api<{ author: AuthorPage }>(`/magazine/authors/${encodeURIComponent(slug)}`)).author),
    enabled: slug.length > 0,
  });
}

/**
 * The article. Signed in, the answer also carries comments and the bookmark,
 * which are private: only the public part is kept for offline reading.
 */
export function useArticle(slug: string) {
  const { signedIn } = useSession();
  return useQuery({
    queryKey: ["magazine", "article", slug, signedIn],
    queryFn: async (): Promise<Cached<ArticleResponse>> => {
      try {
        const value = await api<ArticleResponse>(`/magazine/articles/${encodeURIComponent(slug)}`);
        void rememberPublic(`article.${slug}`, value.article);
        return { value, staleSince: null };
      } catch (error) {
        if (isApiError(error) && (error.code === "network" || error.code === "timeout")) {
          const copy = await recallPublic<ArticleResponse["article"]>(`article.${slug}`);
          if (copy) return { value: { article: copy.data, comments: null, bookmarked: false, signedIn }, staleSince: copy.savedAt };
        }
        throw error;
      }
    },
    enabled: slug.length > 0,
  });
}

/** The panel path of an issue's cover picture (its first page, D-400). */
export function coverPath(issue: Pick<IssueCard, "coverPageId" | "coverPageMediaId">): string | null {
  return issue.coverPageId && issue.coverPageMediaId
    ? `/api/issue-pages/${issue.coverPageId}/media/${issue.coverPageMediaId}?w=720`
    : null;
}

/**
 * The magazine's data hooks. Public payloads are remembered on the device
 * after each good answer, and shown again (marked stale) only when the server
 * cannot be reached: a 404 or 410 must never be papered over with an old copy.
 */
import { useQuery } from "@tanstack/react-query";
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

export function useArticles(filter: { query?: string; category?: string; limit: number }) {
  const key = `${filter.category ?? ""}|${filter.query ?? ""}|${filter.limit}`;
  // Only the unfiltered list is worth keeping offline; a search is a moment's question
  const cacheable = !filter.query && !filter.category;
  return useQuery({
    queryKey: ["magazine", "articles", key],
    queryFn: async () => {
      const load = async () =>
        (
          await api<{ articles: ArticleCard[] }>("/magazine/articles", {
            query: { query: filter.query, category: filter.category, limit: filter.limit },
          })
        ).articles;
      return cacheable ? withOfflineCopy("articles", load) : { value: await load(), staleSince: null };
    },
    placeholderData: (previous) => previous,
    staleTime: 60_000,
  });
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
    queryFn: () => withOfflineCopy(`reader.${number}`, () => api<ReaderPayload>(`/magazine/issues/${number}/reader`)),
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

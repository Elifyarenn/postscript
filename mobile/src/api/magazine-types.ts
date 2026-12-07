/**
 * The magazine endpoints' real shapes, read from panel/src/services/public.ts,
 * reader-pages.ts, lib/issue-hotspots.ts and lib/issue-quiz.ts. Several of the
 * loose guesses in types.ts differ (authorName vs author, hotspot fields, quiz
 * option `text`), so the magazine screens use these.
 */

export type ArticleCard = {
  title: string;
  slug: string;
  summary: string | null;
  category: string | null;
  publishedAt: string | null;
  issueNumber: number | null;
  authorSlug: string | null;
  authorName: string | null;
  /** `/magazine/issues/N/oku?s=pageId` when a page of the issue carries the article. */
  readerHref: string | null;
  /** `/social/u/<username>` when the byline is tied to a community profile (D-405). */
  authorHref: string | null;
};

export type IssueCard = {
  number: number;
  title: string;
  theme: string | null;
  blurb: string | null;
  publishedAt: string | null;
  coverKey: string | null;
  /** The issue's first page is its cover as the reader shows it (D-400). */
  coverPageId: string | null;
  coverPageMediaId: string | null;
};

export type IssueContentsRow = {
  title: string;
  slug: string;
  summary: string | null;
  order: number | null;
  publishedAt: string | null;
  author: string | null;
  authorSlug: string | null;
  authorHref: string | null;
};

export type IssueContents = {
  number: number;
  title: string;
  theme: string | null;
  publishedAt: string | null;
  articles: IssueContentsRow[];
};

export type PublicAuthor = {
  name: string;
  slug: string | null;
  bio: string | null;
  socialLinks: Record<string, string> | null;
};

export type AuthorPage = PublicAuthor & {
  articles: { title: string; slug: string; publishedAt: string | null; issueNumber: number | null }[];
};

export type ArticleBody = {
  title: string;
  slug: string;
  summary: string | null;
  reader: { href: string; pageId: string; mediaId: string | null } | null;
  issueTitle: string | null;
  html: string;
  referencesHtml: string;
  category: string | null;
  publishedAt: string | null;
  updatedAt: string;
  issueNumber: number | null;
  authorHref: string | null;
  author: PublicAuthor | null;
};

export type Comment = {
  id: string;
  body: string;
  createdAt: string;
  authorName?: string | null;
  authorUsername?: string | null;
  authorPenName?: string | null;
  authorRole?: string | null;
  [extra: string]: unknown;
};

export type ArticleResponse = {
  article: ArticleBody;
  comments: Comment[] | null;
  bookmarked: boolean;
  signedIn: boolean;
};

export type Hotspot = {
  id: string;
  kind: "link" | "page" | "info" | "quiz";
  name: string | null;
  ariaLabel: string | null;
  showMarker: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  url: string | null;
  openInNewTab: boolean;
  targetPageId: string | null;
  infoTitle: string | null;
  infoBody: string | null;
  infoImageUrl: string | null;
  quizId: string | null;
  ready?: boolean;
};

export type PageBlock =
  | { kind: "zoom"; mediaId: string | null; caption: string }
  | { kind: "gallery"; mediaIds: string[]; caption: string }
  | { kind: "aside"; title: string; body: string }
  | { kind: "quote"; text: string; source: string }
  | { kind: "related"; articleId: string | null }
  | { kind: "media"; url: string; media: "audio" | "video"; title: string }
  | { kind: "playlist" }
  | { kind: "quiz"; question: string; options: string[]; answer: number | null; explanation: string }
  | { kind: "test"; quizId: string | null }
  | { kind: "game"; game: string };

export type ReaderPageData = {
  id: string;
  position: number;
  template: string;
  templateLabel: string;
  bleed: boolean;
  inContents: boolean;
  tocTitle: string | null;
  heading: string | null;
  standfirst: string | null;
  byline: string | null;
  bodyHtml: string | null;
  caption: string | null;
  section: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  label: string | null;
  transcript: string | null;
  blocks: PageBlock[];
  hotspots: Hotspot[];
  article: { title: string; slug: string | null; authorName: string | null; bodyHtml: string | null } | null;
  mediaUrls: Record<string, string>;
  extras: {
    picks: { kind: string; title: string; credit: string; year: number; text: string }[];
    playlist: { name: string | null; tracks: { title: string; artist: string; duration: string }[] } | null;
  } | null;
};

export type Quiz = {
  id: string;
  kind: "knowledge" | "scored" | "persona";
  title: string;
  intro: string | null;
  questions: { id: string; text: string; options: { id: string; text: string }[] }[];
};

export type QuizResult =
  | {
      kind: "knowledge";
      correctCount: number;
      total: number;
      answers: { questionId: string; chosenId: string | null; correctId: string | null; isCorrect: boolean; explanation: string | null }[];
    }
  | { kind: "scored"; score: number; total: number; answered: number; outcome: { title: string; body: string | null } | null }
  | { kind: "persona"; total: number; answered: number; outcome: { title: string; body: string | null } | null };

export type ReaderPayload = {
  issue: { number: number; title: string; theme: string | null; blurb: string | null };
  pages: ReaderPageData[];
  quizzes: Quiz[];
};

export type RandomTarget = { slug: string | null; issueNumber: number | null; pageId: string | null };

export type ReaderPosition = { pageId: string; index: number; at: string };

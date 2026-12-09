/**
 * The JSON shapes of /api/mobile/v1 (panel/src/app/api/mobile/v1/**). Dates
 * arrive as ISO strings. These mirror the panel services; when a service
 * changes its return type, change it here too.
 */

export type Role = "user" | "writer" | "editor" | "admin";
export type DmPolicy = "everyone" | "following" | "nobody";

export type ApiErrorBody = {
  error: { code: string; message: string; fields?: Record<string, string[]> };
};

export type MemberSettings = {
  username: string | null;
  penName: string | null;
  dmPolicy: DmPolicy;
  readReceipts: boolean;
  anonBoxEnabled: boolean;
  bio: string | null;
  interests: string[];
  avatarUrl: string | null;
  headerUrl: string | null;
};

export type Me = {
  email: string;
  displayName: string;
  role: Role;
  isMainEditor: boolean;
  isBanned: boolean;
  emailVerified: boolean;
  hasBirthDate: boolean;
  totpEnabled: boolean;
  twoFactorSetupRequired: boolean;
  canModerate: boolean;
  deletionRequestedAt: string | null;
  kvkk: { version: number; title: string; needsNotice: boolean } | null;
  settings: MemberSettings;
  unread: { notifications: number; conversations: number };
};

export type LoginResult =
  | { status: "two_factor"; challenge: string }
  | { status: "ok"; token: string; expiresAt: string; twoFactorSetupRequired: boolean; me: Me };

export type PostAuthor = { username: string; role: Role; isMainEditor: boolean; avatarUrl: string | null };

export type Post = {
  id: string;
  body: string;
  createdAt: string;
  author: PostAuthor;
  replyTo: { id: string; author: PostAuthor | null } | null;
  community: { slug: string; name: string } | null;
  likeCount: number;
  replyCount: number;
  repostCount: number;
  viewerLiked: boolean;
  viewerReposted: boolean;
  viewerBookmarked: boolean;
  isOwn: boolean;
  repostedBy: PostAuthor | null;
};

export type MemberListItem = { username: string; role: Role; isMainEditor: boolean; avatarUrl: string | null };

export type FeedPage = { posts: Post[]; nextCursor: string | null; suggestions: MemberListItem[] };

export type Community = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  memberCount: number;
  isMember: boolean;
  archived: boolean;
};

export type ExploreResponse = { posts: Post[]; suggestions: MemberListItem[]; communities: Community[] };

export type Profile = {
  username: string;
  role: Role;
  isMainEditor: boolean;
  bio: string | null;
  anonBoxEnabled: boolean;
  avatarUrl: string | null;
  headerUrl: string | null;
  joinedAt: string;
  followerCount: number;
  followingCount: number;
  postCount: number;
  isSelf: boolean;
  viewerFollows: boolean;
  followsViewer: boolean;
  viewerBlocked: boolean;
};

export type ProfileArticle = {
  title: string;
  slug: string;
  category: string | null;
  issueNumber: number;
  issueTitle: string;
};

export type ProfileResponse = { profile: Profile; articles: ProfileArticle[] };
export type ProfileTab = "posts" | "replies" | "favorites";
export type ProfilePostsResponse = { posts: Post[]; page: number; pageCount: number };

export type Thread = { post: Post; parent: Post | null; replies: Post[] };

export type ConversationSummary = {
  conversationId: string;
  other: { username: string | null; role: Role; isMainEditor: boolean; avatarUrl: string | null };
  lastMessage: { body: string; createdAt: string; isOwn: boolean };
  unread: number;
};

export type ConversationMessage = {
  id: string;
  body: string;
  createdAt: string;
  isOwn: boolean;
  readByOther: boolean;
};

export type ConversationView = {
  other: { username: string; role: Role; isMainEditor: boolean; bio: string | null; avatarUrl: string | null };
  conversationId: string | null;
  messages: ConversationMessage[];
  canSend: boolean;
  problem: string | null;
  iBlocked: boolean;
};

export type NotificationItem = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationsPage = { notifications: NotificationItem[]; unread: number; nextCursor: string | null };

export type ReportTarget = "post" | "comment" | "direct_message" | "anon_message" | "member";

export type PushCategory = "follows" | "reactions" | "replies" | "messages" | "moderation" | "editorial" | "posts" | "magazine";
export type PushPreferences = Record<PushCategory, boolean>;

export type SessionItem = {
  id: string;
  userAgent: string | null;
  ipHint: string | null;
  lastSeenAt: string;
  createdAt: string;
  current: boolean;
};

/* Magazine ---------------------------------------------------------- */

export type PublicAuthorRef = { name: string; slug: string | null } | null;

export type ArticleListItem = {
  title: string;
  slug: string;
  summary: string | null;
  category: string | null;
  publishedAt: string | null;
  issueNumber: number | null;
  author: string | null;
  authorSlug: string | null;
  [extra: string]: unknown;
};

export type IssueListItem = {
  number: number;
  title: string;
  theme: string | null;
  blurb: string | null;
  publishedAt: string | null;
  coverKey: string | null;
  [extra: string]: unknown;
};

export type IssueDetail = {
  number: number;
  title: string;
  theme: string | null;
  publishedAt: string | null;
  articles: {
    title: string;
    slug: string;
    summary: string | null;
    order: number | null;
    publishedAt: string | null;
    author: string | null;
    authorSlug: string | null;
  }[];
  [extra: string]: unknown;
};

export type StartPage = { href: string; pageId: string; mediaId: string | null };

export type ArticleDetail = {
  title: string;
  slug: string;
  summary: string | null;
  reader: StartPage | null;
  issueTitle: string | null;
  html: string;
  referencesHtml: string;
  category: string | null;
  publishedAt: string | null;
  updatedAt: string;
  issueNumber: number | null;
  author: { name: string; slug: string | null; bio?: string | null; [extra: string]: unknown } | null;
};

export type ArticleComment = {
  id: string;
  body: string;
  createdAt: string;
  authorName: string | null;
  authorRole: Role | null;
  authorIsMainEditor: boolean | null;
  authorPenName: string | null;
  authorPenNameSlug: string | null;
  authorUsername: string | null;
};

export type ArticleResponse = {
  article: ArticleDetail;
  comments: ArticleComment[] | null;
  bookmarked: boolean;
  signedIn: boolean;
};

export type CategoryCount = { category: string; count: number };

export type HotspotKind = "link" | "page" | "info" | "quiz";

export type ReaderHotspot = {
  id?: string;
  kind: HotspotKind;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string | null;
  url?: string | null;
  targetPageId?: string | null;
  text?: string | null;
  quizId?: string | null;
  [extra: string]: unknown;
};

export type PageBlock = { kind: string; [extra: string]: unknown };

export type ReaderPage = {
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
  hotspots: ReaderHotspot[];
  article: { title: string; slug: string | null; authorName: string | null; bodyHtml: string | null } | null;
  mediaUrls: Record<string, string>;
  extras: {
    picks: { kind: string; title: string; credit: string; year: number; text: string }[];
    playlist: { name: string | null; tracks: { title: string; artist: string; duration: string }[] } | null;
  } | null;
};

export type QuizOption = { id: string; label: string; [extra: string]: unknown };
export type QuizQuestion = { id: string; prompt: string; options: QuizOption[]; [extra: string]: unknown };
export type ReaderQuiz = {
  id: string;
  kind: "knowledge" | "scored" | "persona";
  title: string;
  intro: string | null;
  questions: QuizQuestion[];
  [extra: string]: unknown;
};

export type ReaderResponse = {
  issue: { number: number; title: string; theme: string | null; blurb: string | null };
  pages: ReaderPage[];
  quizzes: ReaderQuiz[];
};

export type RandomPick = { slug: string | null; issueNumber: number | null; pageId: string | null };

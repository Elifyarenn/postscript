/**
 * Community shapes that types.ts does not carry, read from the panel services
 * (services/reports.ts, social.ts, anon-box.ts, direct-messages.ts).
 */
import type { MemberListItem, Role } from "./types";

export const MAX_POST_LENGTH = 250;
export const MAX_DIRECT_MESSAGE_LENGTH = 2000;
export const MAX_ANON_MESSAGE_LENGTH = 2000;
export const MAX_REPORT_REASON = 1000;
export const MEMBER_SEARCH_MIN = 2;
export const MEMBER_SEARCH_MAX = 40;

export type CreatedPost = { id: string };

export type BookmarkedArticle = {
  articleId: string;
  title: string;
  slug: string;
  summary: string | null;
  publishedAt: string | null;
  savedAt: string;
};

export type MembersResponse = { members: MemberListItem[] };

export type AnonState = { canSend: boolean; problem: string | null };

export type ReportCategory =
  | "harassment"
  | "hate"
  | "personal_data"
  | "copyright"
  | "spam"
  | "illegal"
  | "impersonation"
  | "other";

/** Same order and wording as panel/src/lib/reports.ts, so a reporter recognises the rules. */
export const REPORT_CATEGORIES: { value: ReportCategory; label: string }[] = [
  { value: "harassment", label: "Hakaret, tehdit veya taciz" },
  { value: "hate", label: "Nefret söylemi veya ayrımcılık" },
  { value: "personal_data", label: "Kişisel bilgilerin izinsiz paylaşımı" },
  { value: "copyright", label: "Bir eserin izinsiz kullanımı" },
  { value: "spam", label: "Reklam veya spam" },
  { value: "illegal", label: "Suç teşkil eden içerik" },
  { value: "impersonation", label: "Başkası adına davranma" },
  { value: "other", label: "Diğer" },
];

export const REPORT_TARGET_LABELS: Record<string, string> = {
  post: "Gönderi",
  comment: "Yorum",
  direct_message: "Özel mesaj",
  anon_message: "Anonim mesaj",
  member: "Hesap",
};

export type ReportResult = { duplicate: boolean; message: string };

export type ModerationReport = {
  id: string;
  targetType: string;
  targetId: string;
  category: ReportCategory;
  reason: string | null;
  snapshot: string;
  status: "open" | "removed" | "dismissed";
  createdAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
  reporterName: string | null;
  reporterUsername: string | null;
  ownerName: string | null;
  ownerUsername: string | null;
  overdue: boolean;
  clock: { state: "ok" | "urgent" | "overdue"; label: string };
};

export type ConversationOther = { username: string; role: Role; isMainEditor: boolean; bio: string | null; avatarUrl: string | null };

/** View payloads the Team screens read; only the fields the screens use. */
import type { ArticleStatus } from "@/api/types";

export type PeriodState = "unset" | "upcoming" | "open" | "closed";
export type Period = { opensAt: string | null; closesAt: string | null; state: PeriodState };
export type Periods = { topic: Period; submission: Period };
export type IssueOption = { id: string; number: number; title: string | null; status: string; closed?: boolean };

export type Proposal = {
  id: string;
  title: string;
  description: string;
  category: string | null;
  status: "submitted" | "revision_requested" | "accepted" | "rejected";
  version: number;
  editorNote: string | null;
  decidedAt: string | null;
  submittedAt: string | null;
  articleId: string | null;
  createdAt: string;
  events: { id?: string; kind?: string; note?: string | null; createdAt?: string }[];
};

export type IssueCard = {
  issue: { id: string; number: number; title: string | null; status: string };
  periods: Periods;
  stage: string;
  stageText: string;
  areas: string[];
  openAreas: string[];
  canProposeMore: boolean;
  mayResubmit: boolean;
  inProgress: boolean;
  proposals: Proposal[];
  articles: { id: string; title: string; status: ArticleStatus; issueId: string }[];
};

export type WriterArticleRow = {
  id: string;
  title: string;
  status: ArticleStatus;
  category: string | null;
  dueDate: string | null;
  issueId: string;
  publishedAt: string | null;
  updatedAt: string;
  wordCount: number;
  editable?: boolean;
  openComments?: number;
};

export type Announcement = {
  id: string;
  title: string;
  bodyMarkdown: string;
  severity?: string;
  requiresAcknowledgement: boolean;
  acknowledgedAt: string | null;
  publishedAt: string | null;
  pinned?: boolean;
};

export type EditorArticleRow = {
  id: string;
  title: string;
  status: ArticleStatus;
  category: string | null;
  authorName?: string | null;
  authorPenName?: string | null;
  updatedAt: string;
  wordCount?: number;
  editor?: { kind?: string; name?: string | null; displayName?: string | null } | null;
};

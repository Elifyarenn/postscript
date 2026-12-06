/**
 * Article state machine (§8).
 *
 * This module is pure: it decides whether a transition is legal given the
 * article's surroundings, and knows nothing about the database. The service
 * layer calls it before every status change, so hiding a button in the browser
 * is never what keeps an article from being published.
 */
import type { ArticleStatus } from "@/db/schema";

/** Every legal edge in the graph. Anything not listed here is a 409. */
const TRANSITIONS: Record<ArticleStatus, readonly ArticleStatus[]> = {
  draft: ["in_review", "archived"],
  // The staged editorial chain (D-059, names per D-066): the writer submits,
  // the category editor approves, the main editor approves, and the admin
  // accepts the article into the publication flow. Each reviewer can also
  // send it back.
  in_review: ["pending_admin_approval", "revision_requested", "draft"],
  // `in_review` from here is the main editor asking the category editor for a
  // revision (D-331); `revision_requested` still asks the author
  pending_admin_approval: ["ready_for_publishing", "revision_requested", "in_review", "draft"],
  // The admin may also schedule or publish straight from the queue (D-397).
  // The per-work rights form is gone (D-403): nothing enters `accepted` or
  // `awaiting_rights` any more; the enum values stay for the old rows
  ready_for_publishing: ["scheduled", "published", "revision_requested", "draft"],
  revision_requested: ["in_review", "draft"],
  accepted: ["awaiting_rights", "draft"],
  awaiting_rights: ["scheduled", "published", "revision_requested"],
  scheduled: ["published", "awaiting_rights"],
  published: ["archived", "withdrawn"],
  archived: ["published"],
  withdrawn: [], // terminal
};

export type TransitionContext = {
  /** False when any attached media row has no license_type (§8, last rule). */
  allMediaLicensed: boolean;
  /** `withdrawn_reason` is mandatory when withdrawing. */
  withdrawnReason?: string | null;
  /** The reviewer's note; mandatory when the main editor rejects (D-318). */
  note?: string | null;
};

export type TransitionCheck = { ok: true } | { ok: false; reason: string };

export function allowedTargets(from: ArticleStatus): readonly ArticleStatus[] {
  return TRANSITIONS[from];
}

/**
 * The main editor's rejection (D-318) is the existing edge back to `draft`
 * from their own stage rather than a status of its own: the article returns
 * to the author, who is told why, and no enum migration is needed.
 */
export function isRejection(from: ArticleStatus, to: ArticleStatus): boolean {
  return from === "pending_admin_approval" && to === "draft";
}

/**
 * The main editor's revision request to the category editor (D-331): the
 * article goes back one stage, to the category editor's desk, not to the
 * author. Read from the edge, so the history needs no extra column.
 */
export function isEditorRevisionRequest(from: ArticleStatus, to: ArticleStatus): boolean {
  return from === "pending_admin_approval" && to === "in_review";
}

/** Who a revision request is addressed to, read from the edge (D-331). */
export function revisionTarget(from: ArticleStatus, to: ArticleStatus): "author" | "category_editor" | null {
  if (to === "revision_requested") return "author";
  if (isEditorRevisionRequest(from, to)) return "category_editor";
  return null;
}

export function isKnownTransition(from: ArticleStatus, to: ArticleStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/**
 * The single authority on status changes. Edge legality first, then the
 * business guards that the specification attaches to particular edges.
 */
export function checkTransition(
  from: ArticleStatus,
  to: ArticleStatus,
  context: TransitionContext,
): TransitionCheck {
  if (from === to) {
    return { ok: false, reason: `Makale zaten "${from}" durumunda.` };
  }
  if (!isKnownTransition(from, to)) {
    return { ok: false, reason: `"${from}" durumundan "${to}" durumuna geçilemez.` };
  }

  // The author's consent comes from the signed author contract, not a per-work
  // form (D-403); what still stops publishing is an unlicensed picture
  if ((to === "scheduled" || to === "published") && !context.allMediaLicensed) {
    return {
      ok: false,
      reason: "Makaleye bağlı her görselin lisans bilgisi girilmeden yayına alınamaz.",
    };
  }

  if (to === "withdrawn" && !context.withdrawnReason?.trim()) {
    return { ok: false, reason: "Geri çekme gerekçesi zorunludur." };
  }

  // The category editor is told what to change; an empty request tells nothing
  if (isEditorRevisionRequest(from, to) && !context.note?.trim()) {
    return { ok: false, reason: "Kategori editöründen revizyon isterken açıklama zorunludur." };
  }

  // A rejection without a reason leaves the author nothing to act on
  if (isRejection(from, to) && !context.note?.trim()) {
    return { ok: false, reason: "Ret gerekçesi zorunludur; yazara iletilir." };
  }

  return { ok: true };
}

/** Statuses the public API is allowed to serve. */
export function isPubliclyVisible(status: ArticleStatus): boolean {
  return status === "published";
}

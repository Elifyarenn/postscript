/**
 * The transition buttons in the panel's own words (status-panel.tsx, D-059,
 * D-318, D-331). The targets themselves always come from the server.
 */
const LABELS: Record<string, string> = {
  draft: "Taslağa Dön",
  in_review: "İncelemeye Gönder",
  pending_admin_approval: "Onayla ve Ana Editöre Gönder",
  ready_for_publishing: "Onayla",
  accepted: "Kabul Et",
  revision_requested: "Revizyon İste",
  scheduled: "Yayına Al",
  published: "Hemen Yayınla",
  archived: "Arşivle",
  withdrawn: "Geri Çek",
};

export function isRejection(from: string, to: string): boolean {
  return from === "pending_admin_approval" && to === "draft";
}

export function isEditorRevisionRequest(from: string, to: string): boolean {
  return from === "pending_admin_approval" && to === "in_review";
}

export function transitionLabel(from: string, to: string): string {
  if (isRejection(from, to)) return "Reddet";
  if (isEditorRevisionRequest(from, to)) return "Kategori editöründen revizyon iste";
  if (to === "revision_requested" && from === "pending_admin_approval") return "Yazardan revizyon iste";
  return LABELS[to] ?? to;
}

/** A note the panel refuses the step without; others take an optional one. */
export function noteRequired(from: string, to: string): boolean {
  return isRejection(from, to) || isEditorRevisionRequest(from, to);
}

/** Steps that change what readers see or cannot be taken back: asked twice. */
export function isWeighty(to: string): boolean {
  return to === "published" || to === "scheduled" || to === "withdrawn" || to === "archived";
}

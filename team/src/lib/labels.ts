/** The panel's status words (panel/src/components/ui.tsx STATUS_LABELS), so both say the same. */
export const STATUS_LABELS: Record<string, string> = {
  draft: "Taslak",
  in_review: "İncelemede",
  pending_admin_approval: "Ana editör onayında",
  ready_for_publishing: "Yayın kuyruğunda",
  revision_requested: "Revizyon istendi",
  accepted: "Kabul edildi",
  awaiting_rights: "Devir formu bekleniyor",
  scheduled: "Yayına planlandı",
  published: "Yayınlandı",
  archived: "Arşivlendi",
  withdrawn: "Geri çekildi",
  editor_writer: "Editor & Yazar",
  planning: "Planlanıyor",
  in_production: "Üretimde",
  pending: "Bekliyor",
  signed: "İmzalandı",
  declined: "Reddedildi",
  revoked: "İptal edildi",
  pending_agreement: "Sözleşme bekliyor",
  active: "Aktif",
  suspended: "Askıda",
  user: "Kullanıcı",
  writer: "Yazar",
  illustrator: "Tasarımcı",
  authorized: "Yetkili",
  editor: "Editör",
  main_editor: "Ana editör",
  admin: "Yönetici",
  community_admin: "Topluluk yöneticisi",
  not_run: "Kontrol edilmedi",
  clean: "Temiz",
  flagged: "İşaretlendi",
  submitted: "Başvuru alındı",
  editor_approved: "Editör onayı geçti",
  admin_approved: "Sözleşme hazır",
  editor_rejected: "Editör reddetti",
  admin_rejected: "Yönetim reddetti",
  info: "Bilgilendirme",
  important: "Önemli",
  critical: "Kritik",
  period_unset: "Tarih yok",
  period_upcoming: "Yakında",
  period_open: "Açık",
  period_closed: "Süre doldu",
  topic_missing: "Konu bekleniyor",
  topic_submitted: "Değerlendiriliyor",
  topic_revision_requested: "Değişiklik istendi",
  topic_accepted: "Kabul edildi",
  topic_rejected: "Reddedildi",
  topic_writing: "Yazım aşamasında",
  topic_delivered: "Teslim edildi",
};

/** States of other records the app shows (documents, signed copies, checks, mail, issues). */
const OTHER_LABELS: Record<string, string> = {
  prepared: "Hazırlandı",
  needs_review: "İnceleme gerekiyor",
  pending: "Bekliyor",
  approved: "Onaylandı",
  rejected: "Reddedildi",
  not_run: "Kontrol edilmedi",
  clean: "Temiz",
  flagged: "İşaretlendi",
  processing: "Gönderiliyor",
  sent: "Gönderildi",
  failed: "Başarısız",
  open: "Açık",
  closed: "Kapalı",
  info: "Bilgi",
  important: "Önemli",
  critical: "Kritik",
};

export function statusLabel(status: string | null | undefined): string {
  if (!status) return "—";
  return STATUS_LABELS[status] ?? OTHER_LABELS[status] ?? status;
}

/** Topic decisions and windows share words with article states, so they are prefixed (D-261). */
export function periodLabel(state: string): string {
  return statusLabel(`period_${state}`);
}

export const TOPIC_STATUS_LABELS: Record<string, string> = {
  submitted: "Değerlendirme bekliyor",
  revision_requested: "Değişiklik istendi",
  accepted: "Kabul edildi",
  rejected: "Reddedildi",
};

export const ROLE_LABELS: Record<string, string> = { user: "Kullanıcı", writer: "Yazar", editor: "Editör", admin: "Yönetici" };

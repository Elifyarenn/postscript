import Link from "next/link";
import { guardAdminWithinEditor } from "@/lib/auth/guard";
import { listIssueArticles, listIssues } from "@/services/issues";
import { listMedia } from "@/services/media";
import { countIssueMailRecipients } from "@/services/issue-published-mail";
import { activeIssueSource, getActiveIssue } from "@/services/active-issue";
import { isIssueClosed } from "@/lib/active-issue";
import { readCsrfToken } from "@/lib/csrf";
import { PanelForm } from "@/components/form";
import {
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { formatDate } from "@/lib/utils";
import { toTurkeyLocalInput } from "@/lib/issue-periods";
import { PeriodFields } from "@/components/period-fields";
import { IssueWindows } from "@/components/issue-windows";
import { IssueOrder } from "./issue-order";
import {
  createIssueAction,
  reorderIssueArticlesAction,
  setActiveIssueAction,
  queueIssuePublishedMailAction,
  linkIssueArticlesAction,
  publishIssueArticlesAction,
  scheduleIssueArticlesAction,
  setIssueStatusAction,
  updateIssueAction,
} from "../actions";

export const metadata = { title: "Sayılar" };

export default async function EditorIssuesPage() {
  const { user } = await guardAdminWithinEditor();
  const actor = { ...user };
  const csrfToken = (await readCsrfToken()) ?? "";

  const issues = await listIssues(actor);
  const covers = await listMedia(actor, 100);
  const contents = await Promise.all(
    issues.map(async (issue) => ({ issue, articles: await listIssueArticles(issue.id) })),
  );

  const [activeIssue, activeSource] = await Promise.all([getActiveIssue(), activeIssueSource()]);
  // Only counted when there is a published issue to announce
  const mailRecipients = issues.some((issue) => issue.status === "published") ? await countIssueMailRecipients(actor) : 0;
  const openIssues = issues.filter((issue) => !isIssueClosed(issue));

  const nextNumber = (issues[0]?.number ?? 0) + 1;
  const now = new Date();

  return (
    <>
      <PageHeader
        title="Sayılar"
        description="Sayı planlama, konu ve yazı kabul dönemleri, kapak, sıralama ve yayın. Saatler Türkiye saatidir."
      />

      <div className="space-y-6">
        {/* The one place the active issue is set (D-330) */}
        <Card>
          <h2 className="mb-1 font-serif text-lg">Aktif sayı</h2>
          <p className="mb-4 text-sm text-muted">
            {activeIssue
              ? `Şu an Sayı ${activeIssue.number} · ${activeIssue.title}${activeSource === "automatic" ? " (yayımlanmamış en küçük numaralı sayı olarak kendiliğinden seçildi)" : ""}. `
              : "Açık sayı yok. "}
            Yazarların yeni yazıları yalnızca aktif sayıya bağlanır; yazı listeleri de bu sayıyla açılır.
            Yayımlanmış bir sayıya yazı eklenemez ve taşınamaz.
          </p>
          {openIssues.length === 0 ? (
            <EmptyState>Aktif yapılabilecek açık sayı yok.</EmptyState>
          ) : (
            <PanelForm action={setActiveIssueAction} csrfToken={csrfToken} submitLabel="Aktif sayı yap" submitVariant="secondary">
              <Field label="Sayı" htmlFor="active-issue">
                <Select id="active-issue" name="issueId" required defaultValue={activeIssue?.id ?? ""}>
                  {openIssues.map((issue) => (
                    <option key={issue.id} value={issue.id}>
                      Sayı {issue.number} · {issue.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </PanelForm>
          )}
        </Card>

        <Card>
          <h2 className="mb-4 font-serif text-lg">Yeni sayı</h2>

          <PanelForm action={createIssueAction} csrfToken={csrfToken} submitLabel="Sayı oluştur">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Numara" htmlFor="number">
                  <Input
                    id="number"
                    name="number"
                    type="number"
                    min={1}
                    defaultValue={nextNumber}
                    required
                  />
                </Field>

                <Field label="Başlık" htmlFor="title">
                  <Input id="title" name="title" required />
                </Field>

                <Field label="Tema" htmlFor="theme">
                  <Input id="theme" name="theme" />
                </Field>

                <Field label="Planlanan yayın tarihi" htmlFor="plannedPublishDate">
                  <Input id="plannedPublishDate" name="plannedPublishDate" type="date" />
                </Field>
              </div>

              {/* The paragraph the magazines design prints on the issue card (D-148) */}
              <Field label="Tanıtım yazısı" htmlFor="blurb">
                <Textarea id="blurb" name="blurb" rows={3} maxLength={600} />
              </Field>

              {/* Applied by the clock, not by a switch (D-261) */}
              <PeriodFields
                label="Konu belirleme dönemi"
                idPrefix="new-topic"
                opensName="topicOpensAt"
                closesName="topicClosesAt"
                opensDefault=""
                closesDefault=""
              />
              <PeriodFields
                label="Yazı kabul dönemi"
                idPrefix="new-submission"
                opensName="submissionOpensAt"
                closesName="submissionClosesAt"
                opensDefault=""
                closesDefault=""
              />
          </PanelForm>
        </Card>

        {contents.length === 0 ? (
          <EmptyState>Henüz sayı yok.</EmptyState>
        ) : (
          contents.map(({ issue, articles }) => (
            <Card key={issue.id}>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-serif text-lg">
                  Sayı {issue.number} · {issue.title}
                  {/* Said out loud wherever the issue appears, so nobody has
                      to remember which one is the working copy (D-240) */}
                  {issue.adminOnly && (
                    <span className="ml-2 rounded border border-warning/50 bg-warning/10 px-1.5 py-0.5 text-xs font-normal text-warning">
                      Yalnızca iki admin — örnek sayı
                    </span>
                  )}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={issue.status} />
                  {/* Where the issue is laid out page by page (D-234) */}
                  <Link
                    href={`/editor/issues/${issue.id}/sayfalar`}
                    className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper"
                  >
                    Sayfalar
                  </Link>
                  <Link
                    href={`/magazine/issues/${issue.number}/oku`}
                    className="rounded-md border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-paper"
                  >
                    Okuyucuda önizle
                  </Link>
                </div>
              </div>

              <div className="mb-5">
                <IssueWindows issue={issue} now={now} />
                <p className="mt-2 text-xs">
                  <Link href={`/editor/topics?sayi=${issue.number}`} className="text-accent underline">
                    Bu sayının konu önerileri
                  </Link>
                </p>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <div>
                  <h3 className="mb-3 text-sm font-medium">Bilgiler</h3>

                  <PanelForm
                    action={updateIssueAction}
                    csrfToken={csrfToken}
                    submitLabel="Kaydet"
                    submitVariant="secondary"
                  >
                      <>
                        <input type="hidden" name="issueId" value={issue.id} />

                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Numara" htmlFor={`number-${issue.id}`}>
                            <Input
                              id={`number-${issue.id}`}
                              name="number"
                              type="number"
                              min={1}
                              defaultValue={issue.number}
                              required
                            />
                          </Field>

                          <Field label="Başlık" htmlFor={`title-${issue.id}`}>
                            <Input
                              id={`title-${issue.id}`}
                              name="title"
                              defaultValue={issue.title}
                              required
                            />
                          </Field>
                        </div>

                        <Field label="Tema" htmlFor={`theme-${issue.id}`}>
                          <Input
                            id={`theme-${issue.id}`}
                            name="theme"
                            defaultValue={issue.theme ?? ""}
                          />
                        </Field>

                        <Field label="Tanıtım yazısı" htmlFor={`blurb-${issue.id}`}>
                          <Textarea
                            id={`blurb-${issue.id}`}
                            name="blurb"
                            rows={3}
                            maxLength={600}
                            defaultValue={issue.blurb ?? ""}
                          />
                        </Field>

                        <Field label="Kapak görseli" htmlFor={`cover-${issue.id}`}>
                          <Select
                            id={`cover-${issue.id}`}
                            name="coverMediaId"
                            defaultValue={issue.coverMediaId ?? ""}
                          >
                            <option value="">Kapak yok</option>
                            {covers.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.altText ?? item.storageKey}
                              </option>
                            ))}
                          </Select>
                        </Field>

                        <Field label="Planlanan yayın" htmlFor={`planned-${issue.id}`}>
                          <Input
                            id={`planned-${issue.id}`}
                            name="plannedPublishDate"
                            type="date"
                            defaultValue={issue.plannedPublishDate ?? ""}
                          />
                        </Field>

                        <PeriodFields
                          label="Konu belirleme dönemi"
                          idPrefix={`topic-${issue.id}`}
                          opensName="topicOpensAt"
                          closesName="topicClosesAt"
                          opensDefault={toTurkeyLocalInput(issue.topicOpensAt)}
                          closesDefault={toTurkeyLocalInput(issue.topicClosesAt)}
                        />
                        <PeriodFields
                          label="Yazı kabul dönemi"
                          idPrefix={`submission-${issue.id}`}
                          opensName="submissionOpensAt"
                          closesName="submissionClosesAt"
                          opensDefault={toTurkeyLocalInput(issue.submissionOpensAt)}
                          closesDefault={toTurkeyLocalInput(issue.submissionClosesAt)}
                        />
                      </>
                  </PanelForm>

                  <div className="mt-5 border-t border-line pt-4">
                    <PanelForm
                      action={setIssueStatusAction}
                      csrfToken={csrfToken}
                      submitLabel="Durumu değiştir"
                      submitVariant="secondary"
                    >
                        <>
                          <input type="hidden" name="issueId" value={issue.id} />
                          <Field label="Durum" htmlFor={`status-${issue.id}`}>
                            <Select
                              id={`status-${issue.id}`}
                              name="status"
                              defaultValue={issue.status}
                            >
                              <option value="planning">Planlanıyor</option>
                              <option value="in_production">Üretimde</option>
                              <option value="published">Yayınlandı</option>
                              <option value="archived">Arşivlendi</option>
                            </Select>
                          </Field>
                        </>
                    </PanelForm>
                  </div>

                  {issue.publishedAt && (
                    <p className="mt-3 text-xs text-muted">
                      Yayın tarihi: {formatDate(issue.publishedAt)}
                    </p>
                  )}

                  {/* Offered only once the issue is live, so the link opens (D-398) */}
                  {issue.status === "published" && (
                    <div className="mt-5 border-t border-line pt-4">
                      <h4 className="mb-1 text-sm font-medium">Yayında e-postası</h4>
                      <p className="mb-3 text-xs text-muted">
                        &ldquo;Sayı {issue.number} yayında&rdquo; e-postasını e-postası doğrulanmış, yasaklı
                        olmayan tüm üyelere ({mailRecipients} kişi) kuyruktan gönderir. Tekrar basarsanız
                        yalnızca henüz almamış olanlara gider.
                      </p>
                      <PanelForm
                        action={queueIssuePublishedMailAction}
                        csrfToken={csrfToken}
                        submitLabel="Yayında e-postasını gönder"
                        submitVariant="secondary"
                      >
                        <input type="hidden" name="issueId" value={issue.id} />
                      </PanelForm>
                    </div>
                  )}

                  {/* The issue's articles on the web, each tied to its page (D-401) */}
                  {issue.status === "published" && !issue.adminOnly && (
                    <div className="mt-5 space-y-4 border-t border-line pt-4">
                      <div>
                        <h4 className="mb-1 text-sm font-medium">Web yazıları</h4>
                        <p className="mb-3 text-xs text-muted">
                          Yayına hazır: {articles.filter((row) => row.status === "ready_for_publishing").length} ·
                          zamanlanmış: {articles.filter((row) => row.status === "scheduled").length} · yayında:{" "}
                          {articles.filter((row) => row.status === "published").length}. Eşleştirme, içindekiler
                          başlığı yazının başlığıyla aynı olan sayfayı yazıya bağlar ve metin katmanı boş tasarım
                          sayfasına yazının metnini ekler; elle girilmiş bağlantı ve metne dokunmaz.
                        </p>
                        <PanelForm
                          action={linkIssueArticlesAction}
                          csrfToken={csrfToken}
                          submitLabel="Yazıları sayfalarla eşleştir"
                          submitVariant="secondary"
                        >
                          <input type="hidden" name="issueId" value={issue.id} />
                        </PanelForm>
                      </div>
                      <PanelForm
                        action={publishIssueArticlesAction}
                        csrfToken={csrfToken}
                        submitLabel="Yayına hazır yazıların hepsini şimdi yayımla"
                        submitVariant="secondary"
                      >
                        <input type="hidden" name="issueId" value={issue.id} />
                      </PanelForm>
                      <PanelForm
                        action={scheduleIssueArticlesAction}
                        csrfToken={csrfToken}
                        submitLabel="Günde bir yazı olarak zamanla"
                        submitVariant="secondary"
                      >
                        <>
                          <input type="hidden" name="issueId" value={issue.id} />
                          <Field
                            label="İlk yazının günü"
                            htmlFor={`first-day-${issue.id}`}
                            hint="Sayfa sırasıyla her gün bir yazı; başka yazı zamanlanmış günler atlanır. Yazı o günün sabahki günlük çalışmada yayımlanır."
                          >
                            <Input id={`first-day-${issue.id}`} name="firstDay" type="date" required />
                          </Field>
                        </>
                      </PanelForm>
                    </div>
                  )}
                </div>

                <div>
                  <h3 className="mb-3 text-sm font-medium">İçindekiler</h3>
                  <IssueOrder
                    action={reorderIssueArticlesAction}
                    csrfToken={csrfToken}
                    issueId={issue.id}
                    articles={articles.map((article) => ({
                      id: article.id,
                      title: article.title,
                      status: article.status,
                    }))}
                  />
                </div>
              </div>
            </Card>
          ))
        )}
      </div>
    </>
  );
}

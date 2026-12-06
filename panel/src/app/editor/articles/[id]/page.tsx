import { editorGuideKey, guideHref, type GuideKey } from "@/lib/panel-guides/help";
import { GuideHint } from "@/components/panel-guide";
import Link from "next/link";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { guardPanel } from "@/lib/auth/guard";
import { canReassignReviewEditor, REASSIGNABLE_STATUSES } from "@/lib/auth/rbac";
import { getEditorAssignment } from "@/services/editor-categories";
import {
  allowedTargetsForActor,
  assertCanReadArticle,
  findArticleById,
  listArticleVersions,
  listComments,
  listReviewEditors,
} from "@/services/articles";
import { listIssues } from "@/services/issues";
import { findLiveApproval } from "@/services/rights";
import { listArticleHistory } from "@/services/article-history";
import { articleProfileOf } from "@/services/article-profiles";
import { isArticleWithoutTopic } from "@/services/topics";
import { allMediaLicensed } from "@/services/media";
import { readCsrfToken } from "@/lib/csrf";
import { renderMarkdown } from "@/lib/markdown";
import { ActionButton, PanelForm } from "@/components/form";
import { ArticleBodyTextarea } from "@/components/article-body-textarea";
import { countWords, formatWordCount } from "@/lib/word-count";
import { isIssueClosed } from "@/lib/active-issue";
import {
  Alert,
  Card,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  Table,
  Td,
  Textarea,
  Th,
} from "@/components/ui";
import { formatDate, formatDateTime } from "@/lib/utils";
import { StatusPanel } from "./status-panel";
import { ArticleHistoryCard } from "@/components/article-history";
import {
  addCommentAction,
  assignArticleProfileAction,
  assignReviewEditorAction,
  resolveCommentAction,
  setPlagiarismAction,
  transitionArticleAction,
  updateArticleAction,
} from "../../actions";

export const metadata = { title: "Makale" };

// Where each reader's guide explains the status buttons (D-384)
const STATUS_SECTION: Record<GuideKey, string> = {
  admin: "yayin-akisi",
  mainEditor: "ana-editor-onayi",
  editor: "onay",
  writer: "gonderdikten-sonra",
  illustrator: "baslarken",
};

export default async function EditorArticleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { user } = await guardPanel("editor");
  const guideKey = editorGuideKey(user);
  const actor = { ...user };
  const isAdmin = user.role === "admin";
  const { id } = await params;
  const csrfToken = (await readCsrfToken()) ?? "";

  const article = await findArticleById(id);
  // A category editor may only open articles in their own areas (D-059)
  await assertCanReadArticle(actor, article);
  const targets = await allowedTargetsForActor(actor, article);
  // Sending the article to another editor (D-376): the admin's and the main editor's
  const reassigns = canReassignReviewEditor(actor, await getEditorAssignment(actor.id));
  const reviewEditors = reassigns ? await listReviewEditors(actor) : [];
  const profileHandle = isAdmin ? await articleProfileOf(article.id) : null;
  const [reviewEditor] = article.reviewEditorId
    ? await db.select({ displayName: users.displayName }).from(users).where(eq(users.id, article.reviewEditorId)).limit(1)
    : [];

  // The media card is gone from this page (D-080), but the licence check stays:
  // media attached earlier still blocks publishing until it is licensed.
  const [grant, versions, comments, issues, writers, licensed, history] =
    await Promise.all([
      findLiveApproval(article.id),
      listArticleVersions(actor, article.id),
      listComments(actor, article.id),
      isAdmin
        ? listIssues(actor)
        : Promise.resolve([]),
      db
        .select({ id: users.id, displayName: users.displayName, penName: users.penName })
        .from(users)
        .where(and(inArray(users.role, ["writer", "editor", "admin"]), isNull(users.deletedAt)))
        .orderBy(users.displayName),
      allMediaLicensed(article.id),
      listArticleHistory(actor, article.id),
    ]);

  const [preview, referencesPreview] = await Promise.all([
    renderMarkdown(article.bodyMarkdown),
    renderMarkdown(article.referencesMarkdown),
  ]);
  const withoutTopic = await isArticleWithoutTopic(article);

  // The main editor's open request to the category editor: the last status
  // change, while the article is still on the category editor's desk (D-331)
  const lastChange = [...history].reverse().find((step) => step.toStatus !== null);
  const editorRequest =
    article.status === "in_review" &&
    lastChange?.fromStatus === "pending_admin_approval" &&
    lastChange.toStatus === "in_review"
      ? lastChange
      : null;

  return (
    <>
      <PageHeader
        title={article.title}
        // The stored body's count; the form below counts live while typing (D-330)
        description={`/${article.slug} · ${formatWordCount(countWords(article.bodyMarkdown))}`}
        actions={<StatusBadge status={article.status} />}
      />

      <div className="space-y-6">
        {withoutTopic && (
          <Alert tone="warning" title="Konusu kabul edilmemiş yazı">
            Bu yazı için kabul edilmiş bir konu önerisi yok; yazar konusuz yazdı (D-338).
          </Alert>
        )}
        {editorRequest && (
          <Alert tone="warning" title="Ana editör kategori editöründen revizyon istedi">
            <p className="whitespace-pre-wrap">{editorRequest.note ?? "—"}</p>
            <p className="mt-1 text-xs">
              {editorRequest.actor} · {formatDateTime(editorRequest.at)} · Talep kategori editörüne
              yöneltildi; yazar bilgilendirilmedi. Metni düzenleyip yeniden &ldquo;Onayla ve Ana Editöre
              Gönder&rdquo; ile ya da yazardan revizyon isteyerek ilerleyebilirsiniz.
            </p>
          </Alert>
        )}

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-lg">Durum</h2>
            <GuideHint href={guideHref(guideKey, STATUS_SECTION[guideKey])}>Hangi düğme ne yapar?</GuideHint>
          </div>

          {!licensed && (
            <div className="mb-4">
              <Alert tone="warning">
                Bağlı görsellerden birinin lisans bilgisi eksik. Bu makale yayına alınamaz.
              </Alert>
            </div>
          )}

          {grant && (
            <div className="mb-4">
              <Alert tone={grant.status === "signed" ? "success" : "warning"}>
                Eser Onayı: <strong>{grant.status}</strong>
                {grant.signedAt && ` · onay: ${formatDateTime(grant.signedAt)}`}
                {grant.bylineChoice &&
                  ` · yayın adı: ${grant.bylineChoice === "pen_name" ? "mahlas" : "gerçek ad"}`}
                {grant.declinedReason && ` · ret gerekçesi: ${grant.declinedReason}`}
              </Alert>
            </div>
          )}

          <StatusPanel
            action={transitionArticleAction}
            csrfToken={csrfToken}
            articleId={article.id}
            currentStatus={article.status}
            targets={targets}
          />
        </Card>

        {isAdmin && (
          <Card>
            <h2 className="mb-1 font-serif text-lg">Profil ataması</h2>
            <p className="mb-4 text-sm text-muted">
              {profileHandle
                ? `Yayımlanınca @${profileHandle} profilinde görünür. Yazar künyesi değişmez.`
                : "Bir üye profiline atanmamış. Yazar künyesi değişmez; atama yayını engellemez."}
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <PanelForm
                action={assignArticleProfileAction}
                csrfToken={csrfToken}
                submitLabel={profileHandle ? "Atamayı değiştir" : "Profile ata"}
                submitVariant="secondary"
              >
                <>
                  <input type="hidden" name="articleId" value={article.id} />
                  <Field label="Üyenin kullanıcı adı" htmlFor="profileUsername">
                    <Input id="profileUsername" name="username" defaultValue={profileHandle ?? ""} placeholder="kullaniciadi" required />
                  </Field>
                </>
              </PanelForm>
              {profileHandle && (
                <ActionButton
                  action={assignArticleProfileAction}
                  csrfToken={csrfToken}
                  label="Atamayı kaldır"
                  fields={{ articleId: article.id, username: "" }}
                />
              )}
            </div>
          </Card>
        )}

        {(reviewEditor || reassigns) && (
          <Card>
            <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-lg">İnceleyen editör</h2>
              {/* Handing over is the main editor's; the admin reads it in the main editor's guide */}
              <GuideHint href={guideKey === "editor" ? guideHref("editor", "gonderilen") : guideHref("mainEditor", "devretme")}>
                Yardım: başka editöre göndermek
              </GuideHint>
            </div>
            <p className="mb-4 text-sm text-muted">
              {reviewEditor
                ? `Bu yazı ${reviewEditor.displayName} adlı editöre gönderildi; kategori aşamasını o yürütür, alanın kategori editörü görmez.`
                : "Yazı, kategorisinin editöründe."}
            </p>
            {reassigns &&
              (REASSIGNABLE_STATUSES.includes(article.status) ? (
                <div className="flex flex-wrap items-end gap-3">
                  <PanelForm
                    action={assignReviewEditorAction}
                    csrfToken={csrfToken}
                    submitLabel="Bu editöre gönder"
                    submitVariant="secondary"
                  >
                    <>
                      <input type="hidden" name="articleId" value={article.id} />
                      <Field label="Başka editöre gönder" htmlFor="editorId">
                        <Select id="editorId" name="editorId" defaultValue="" required>
                          <option value="" disabled>
                            Editör seçin
                          </option>
                          {reviewEditors
                            .filter((editor) => editor.id !== article.authorId && editor.id !== article.reviewEditorId)
                            .map((editor) => (
                              <option key={editor.id} value={editor.id}>
                                {editor.displayName}
                              </option>
                            ))}
                        </Select>
                      </Field>
                    </>
                  </PanelForm>
                  {reviewEditor && (
                    <ActionButton
                      action={assignReviewEditorAction}
                      csrfToken={csrfToken}
                      label="Kategori editörüne geri ver"
                      fields={{ articleId: article.id, editorId: "" }}
                    />
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted">Yazı kategori aşamasını geçti; artık başka editöre gönderilemez.</p>
              ))}
          </Card>
        )}

        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-lg">Makale</h2>
            <GuideHint href={guideHref(guideKey, guideKey === "admin" ? "yayin-akisi" : "makale")}>
              Düzeltme mi, içerik değişikliği mi?
            </GuideHint>
          </div>

          <PanelForm action={updateArticleAction} csrfToken={csrfToken} submitLabel="Kaydet" warnUnsaved>
              <>
                <input type="hidden" name="articleId" value={article.id} />
                {/* A save from a page drawn before the writer's last save is refused (D-361) */}
                <input type="hidden" name="expectedUpdatedAt" value={article.updatedAt.toISOString()} />

                <Field label="Başlık" htmlFor="title">
                  <Input id="title" name="title" defaultValue={article.title} required />
                </Field>

                <Field label="Özet" htmlFor="summary">
                  <Input id="summary" name="summary" defaultValue={article.summary ?? ""} />
                </Field>

                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Yazar" htmlFor="authorId">
                    <Select id="authorId" name="authorId" defaultValue={article.authorId ?? ""}>
                      <option value="">Atanmadı</option>
                      {writers.map((writer) => (
                        <option key={writer.id} value={writer.id}>
                          {writer.penName ?? writer.displayName}
                        </option>
                      ))}
                    </Select>
                  </Field>

                  {isAdmin && (
                    <Field label="Sayı" htmlFor="issueId">
                      <Select id="issueId" name="issueId" defaultValue={article.issueId ?? ""}>
                        <option value="">Atanmadı</option>
                        {/* A published issue takes no moved article; its own stays listed (D-330) */}
                        {issues
                          .filter((issue) => issue.id === article.issueId || !isIssueClosed(issue))
                          .map((issue) => (
                          <option key={issue.id} value={issue.id}>
                            Sayı {issue.number} · {issue.title}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}

                  <Field label="Kategori" htmlFor="category">
                    <Input id="category" name="category" defaultValue={article.category ?? ""} />
                  </Field>

                  <Field label="Teslim tarihi" htmlFor="dueDate">
                    <Input
                      id="dueDate"
                      name="dueDate"
                      type="date"
                      defaultValue={article.dueDate ?? ""}
                    />
                  </Field>
                </div>

                <Field label="Gövde (markdown)" htmlFor="bodyMarkdown">
                  <ArticleBodyTextarea
                    id="bodyMarkdown"
                    name="bodyMarkdown"
                    rows={16}
                    defaultValue={article.bodyMarkdown}
                  />
                </Field>

                <Field label="Kaynakça (isteğe bağlı)" htmlFor="referencesMarkdown" hint="Yazar da yazıyı gönderdikten sonra düzenleyebilir. Değişiklik yazarın onayını yeniden açmaz.">
                  <Textarea
                    id="referencesMarkdown"
                    name="referencesMarkdown"
                    rows={6}
                    maxLength={20000}
                    defaultValue={article.referencesMarkdown}
                                     />
                </Field>

                <Field
                  label="Değişiklik notu"
                  htmlFor="changeNote"
                  hint="Gövde değiştiyse sürüm geçmişine yazılır."
                >
                  <Input id="changeNote" name="changeNote" />
                </Field>

                <Field
                  label="Değişikliğin türü"
                  htmlFor="changeKind"
                  hint="İçerik değişikliği yazarın onayını iptal eder ve yeni Eser Onayı ister (Sözleşme m. 6.3)."
                >
                  <Select id="changeKind" name="changeKind" defaultValue="correction">
                    <option value="correction">
                      Düzeltme — yazım, noktalama, dil, biçim (m. 4.2 kapsamında)
                    </option>
                    <option value="content_change">
                      İçerik değişikliği — anlam, üslup veya yapı değişti
                    </option>
                  </Select>
                </Field>
              </>
          </PanelForm>
        </Card>

        <Card>
          <h2 className="mb-4 font-serif text-lg">Önizleme</h2>
          <div className="prose-panel text-sm" dangerouslySetInnerHTML={{ __html: preview }} />
          {referencesPreview && (
            <>
              <h3 className="mb-2 mt-6 font-serif text-base">Kaynakça</h3>
              <div className="prose-panel text-sm" dangerouslySetInnerHTML={{ __html: referencesPreview }} />
            </>
          )}
        </Card>

        <Card>
          <h2 className="mb-4 font-serif text-lg">İntihal kontrolü</h2>

          <PanelForm
            action={setPlagiarismAction}
            csrfToken={csrfToken}
            submitLabel="Kaydet"
            submitVariant="secondary"
          >
              <>
                <input type="hidden" name="articleId" value={article.id} />
                <Field label="Durum" htmlFor="plagiarismStatus">
                  <Select
                    id="plagiarismStatus"
                    name="status"
                    defaultValue={article.plagiarismCheckStatus}
                  >
                    <option value="not_run">Kontrol edilmedi</option>
                    <option value="clean">Temiz</option>
                    <option value="flagged">İşaretlendi</option>
                  </Select>
                </Field>
                <Field label="Not" htmlFor="plagiarismNote">
                  <Textarea
                    id="plagiarismNote"
                    name="note"
                    defaultValue={article.plagiarismNote ?? ""}
                  />
                </Field>
              </>
          </PanelForm>
        </Card>

        <Card>
          <h2 className="mb-4 font-serif text-lg">Editöryal notlar</h2>

          {comments.length === 0 ? (
            <EmptyState>Not yok.</EmptyState>
          ) : (
            <ul className="mb-5 space-y-2.5 text-sm">
              {comments.map((comment) => (
                <li key={comment.id} className="rounded-md bg-paper px-3 py-2">
                  <p className="whitespace-pre-wrap">{comment.body}</p>
                  <p className="mt-1 flex items-center gap-3 text-xs text-muted">
                    <span>
                      {comment.authorName ?? "Editör"} · {formatDate(comment.createdAt)}
                    </span>
                    {comment.resolvedAt ? (
                      <span className="text-accent">çözüldü</span>
                    ) : (
                      <ActionButton
                        action={resolveCommentAction}
                        csrfToken={csrfToken}
                        label="Çözüldü"
                        fields={{ commentId: comment.id, articleId: article.id }}
                      />
                    )}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <PanelForm
            action={addCommentAction}
            csrfToken={csrfToken}
            submitLabel="Not ekle"
            submitVariant="secondary"
          >
              <>
                <input type="hidden" name="articleId" value={article.id} />
                <Field label="Yeni not" htmlFor="body">
                  <Textarea id="body" name="body" required minLength={2} />
                </Field>
              </>
          </PanelForm>
        </Card>

        <ArticleHistoryCard steps={history} />

        <Card>
          <h2 className="mb-4 font-serif text-lg">Sürüm geçmişi</h2>

          {versions.length === 0 ? (
            <EmptyState>Sürüm kaydı yok.</EmptyState>
          ) : (
            <Table>
              <thead>
                <tr>
                  <Th>Sürüm</Th>
                  <Th>Tarih</Th>
                  <Th>Not</Th>
                </tr>
              </thead>
              <tbody>
                {versions.map((version) => (
                  <tr key={version.id}>
                    <Td>
                      <Link
                        href={`/editor/articles/${article.id}/versions/${version.version}`}
                        className="text-accent underline"
                      >
                        v{version.version}
                      </Link>
                      {version.isPublishedSnapshot && (
                        <span className="ml-2 text-xs text-accent">yayın</span>
                      )}
                    </Td>
                    <Td className="text-xs">{formatDateTime(version.createdAt)}</Td>
                    <Td className="text-xs">{version.changeNote ?? "—"}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Card>

        <p className="text-sm">
          <Link href="/editor/articles" className="text-muted underline hover:text-ink">
            Makale listesine dön
          </Link>
        </p>
      </div>
    </>
  );
}

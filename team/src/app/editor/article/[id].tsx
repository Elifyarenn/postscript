/**
 * The review desk (panel /editor/articles/[id]): the text, the steps this
 * person may take now (from the server's `targets`), notes to the author,
 * the plagiarism check, sending the article to another editor, the
 * byline profile (admins), editing the text, versions and history.
 */
import { useState } from "react";
import { Text, View, Alert } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Body, Button, Card, Notice, TextField } from "@/components/ui";
import { ActionButton, ActionForm, Expander, Row, Section, StatusBadge, TextBlock, ViewScreen, formatDate, ActionFeedback } from "@/components/kit";
import { useView, useTeamAction } from "@/lib/team";
import { statusLabel } from "@/lib/labels";
import { isRejection, isWeighty, noteRequired, transitionLabel } from "@/lib/transitions";
import { space, type } from "@/theme";

type Desk = {
  article: {
    id: string;
    title: string;
    summary: string | null;
    bodyMarkdown: string;
    referencesMarkdown: string;
    status: string;
    category: string | null;
    issueId: string;
    authorId: string | null;
    dueDate: string | null;
    plagiarismCheckStatus: string;
    updatedAt: string;
    words: number;
  };
  isAdmin: boolean;
  targets: string[];
  canReassign: boolean;
  reviewEditors: { id: string; displayName: string }[];
  reviewEditorName: string | null;
  profileHandle: string | null;
  versions: { id: string; version: number; changeNote: string | null; changedByName: string | null; createdAt: string }[];
  comments: { id: string; body: string; createdAt: string; resolvedAt: string | null; authorName: string | null }[];
  issues: { id: string; number: number }[];
  writers: { id: string; displayName: string; penName: string | null }[];
  mediaLicensed: boolean;
  history: { id: string; label: string; at: string; actor: string; note: string | null }[];
  withoutTopic: boolean;
  editorRequest: { note: string | null; actor: string; at: string } | null;
};

export default function EditorArticle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useView<Desk>("editor.article", { id });
  return (
    <>
      <Stack.Screen options={{ title: "İnceleme" }} />
      <ViewScreen query={query}>{(data) => <DeskView data={data} />}</ViewScreen>
    </>
  );
}

function DeskView({ data }: { data: Desk }) {
  const { article } = data;
  const author = data.writers.find((writer) => writer.id === article.authorId);
  return (
    <>
      <View style={{ gap: space.xs }}>
        <Text style={type.display}>{article.title}</Text>
        <Body muted>{`${author ? (author.penName ?? author.displayName) : "Yazar yok"} · ${article.category ?? "Kategorisiz"} · ${article.words} kelime`}</Body>
        <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
          <StatusBadge status={article.status} />
          <StatusBadge status={article.plagiarismCheckStatus} label={`İntihal: ${statusLabel(article.plagiarismCheckStatus)}`} />
          {data.reviewEditorName ? <StatusBadge label={`Editör: ${data.reviewEditorName}`} /> : null}
        </View>
      </View>
      {data.withoutTopic ? <Notice tone="warning">Bu yazı kabul edilmiş bir konuya bağlı değil.</Notice> : null}
      {!data.mediaLicensed ? <Notice tone="warning">Bağlı bir görselin lisans bilgisi eksik; yayına alınamaz.</Notice> : null}
      {data.editorRequest ? (
        <Notice tone="warning" title={`Ana editörün revizyon isteği · ${data.editorRequest.actor}`}>
          {data.editorRequest.note ?? ""}
        </Notice>
      ) : null}
      <Transitions data={data} />
      {article.summary ? <Body muted>{article.summary}</Body> : null}
      <Section title="Metin">
        <TextBlock text={article.bodyMarkdown} />
      </Section>
      <Section title="Kaynakça">
        <TextBlock text={article.referencesMarkdown} empty="Kaynakça yok." />
      </Section>
      <Section title="Notlar">
        {data.comments.length === 0 ? <Body muted>Not yok.</Body> : null}
        {data.comments.map((comment) => (
          <Card key={comment.id} style={{ gap: space.xs }}>
            <Text style={type.meta}>{`${comment.authorName ?? ""} · ${formatDate(comment.createdAt, true)}${comment.resolvedAt ? " · çözüldü" : ""}`}</Text>
            <Body>{comment.body}</Body>
            {!comment.resolvedAt ? <ActionButton action="editor.resolveComment" fields={{ commentId: comment.id, articleId: article.id }} label="Çözüldü" compact /> : null}
          </Card>
        ))}
        <ActionForm action="editor.addComment" hidden={{ articleId: article.id }} fields={[{ name: "body", label: "Yazara not", kind: "multiline", required: true }]} submitLabel="Notu ekle" resetOnDone />
      </Section>
      <Expander title="İntihal kontrolü">
        <ActionForm
          action="editor.setPlagiarism"
          hidden={{ articleId: article.id }}
          initial={{ status: article.plagiarismCheckStatus }}
          fields={[
            {
              name: "status",
              label: "Sonuç",
              kind: "choice",
              options: [
                { value: "not_run", label: "Kontrol edilmedi" },
                { value: "clean", label: "Temiz" },
                { value: "flagged", label: "İşaretlendi" },
              ],
              required: true,
            },
            { name: "note", label: "Not", kind: "multiline" },
          ]}
        />
      </Expander>
      {data.canReassign && data.reviewEditors.length > 0 ? (
        <Expander title="Başka editöre gönder">
          <ActionForm
            action="editor.assignReviewEditor"
            hidden={{ articleId: article.id }}
            fields={[{ name: "editorId", label: "Editör", kind: "choice", options: data.reviewEditors.map((editor) => ({ value: editor.id, label: editor.displayName })), required: true }]}
            submitLabel="Gönder"
          />
        </Expander>
      ) : null}
      {data.isAdmin ? (
        <Expander title="Yazar profili (imza)">
          <Body muted>{data.profileHandle ? `Şu an: @${data.profileHandle}` : "Profil atanmadı."}</Body>
          <ActionForm action="editor.assignArticleProfile" hidden={{ articleId: article.id }} fields={[{ name: "username", label: "Kullanıcı adı", hint: "Boş bırakmak atamayı kaldırır." }]} initial={{ username: data.profileHandle }} />
        </Expander>
      ) : null}
      <Expander title="Metni düzenle">
        <ActionForm
          action="editor.updateArticle"
          hidden={{ articleId: article.id, expectedUpdatedAt: article.updatedAt, authorId: article.authorId, issueId: article.issueId, dueDate: article.dueDate?.slice(0, 10) }}
          initial={{ title: article.title, summary: article.summary, bodyMarkdown: article.bodyMarkdown, referencesMarkdown: article.referencesMarkdown, category: article.category, changeKind: "correction" }}
          fields={[
            { name: "title", label: "Başlık", max: 200, required: true },
            { name: "summary", label: "Özet", kind: "multiline", max: 600 },
            { name: "category", label: "Kategori" },
            { name: "bodyMarkdown", label: "Metin", kind: "multiline" },
            { name: "referencesMarkdown", label: "Kaynakça", kind: "multiline" },
            { name: "changeKind", label: "Değişiklik türü", kind: "choice", options: [{ value: "correction", label: "Düzeltme" }, { value: "content_change", label: "İçerik değişikliği" }] },
            { name: "changeNote", label: "Değişiklik notu" },
          ]}
        />
      </Expander>
      <Section title="Sürümler">
        {data.versions.map((version) => (
          <Row
            key={version.id}
            title={`Sürüm ${version.version}`}
            subtitle={version.changeNote}
            meta={`${version.changedByName ?? ""} · ${formatDate(version.createdAt, true)}`}
            onPress={() => router.push({ pathname: "/writer/version", params: { id: article.id, version: String(version.version), staff: "1" } })}
          />
        ))}
      </Section>
      <Section title="Süreç">
        {data.history.map((step) => (
          <Card key={step.id} style={{ gap: 2 }}>
            <Text style={type.name}>{step.label}</Text>
            <Text style={type.meta}>{`${step.actor} · ${formatDate(step.at, true)}`}</Text>
            {step.note ? <Body>{step.note}</Body> : null}
          </Card>
        ))}
      </Section>
    </>
  );
}

function Transitions({ data }: { data: Desk }) {
  const { article } = data;
  const move = useTeamAction("editor.transitionArticle");
  const [target, setTarget] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [reason, setReason] = useState("");
  if (data.targets.length === 0) {
    return <Notice>{`“${statusLabel(article.status)}” durumunda sizin yapabileceğiniz bir adım yok.`}</Notice>;
  }
  const go = async () => {
    if (!target) return;
    const done = await move.run({ articleId: article.id, status: target, note, scheduledAt, withdrawnReason: reason });
    if (done) {
      setTarget(null);
      setNote("");
      setReason("");
      setScheduledAt("");
    }
  };
  const submit = () => {
    if (!target) return;
    if (!isWeighty(target) && !isRejection(article.status, target)) return void go();
    Alert.alert(transitionLabel(article.status, target), target === "published" ? "Yazı hemen okurlara açılır." : target === "withdrawn" ? "Geri çekilen yazı okurlara 410 döner; bu son durumdur." : "Bu adım yazının durumunu değiştirir.", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Uygula", style: target === "withdrawn" || isRejection(article.status, target) ? "destructive" : "default", onPress: () => void go() },
    ]);
  };
  return (
    <Card style={{ gap: space.md }}>
      <Text style={type.heading}>Sıradaki adım</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {data.targets.map((to) => (
          <Button
            key={to}
            label={transitionLabel(article.status, to)}
            compact
            variant={target === to ? (isRejection(article.status, to) ? "danger" : "primary") : "secondary"}
            onPress={() => setTarget(target === to ? null : to)}
          />
        ))}
      </View>
      {target ? (
        <>
          {target === "scheduled" ? <TextField label="Yayın zamanı" value={scheduledAt} onChangeText={setScheduledAt} placeholder="YYYY-AA-GGTSS:DD" hint="Türkiye saati" /> : null}
          {target === "withdrawn" ? <TextField label="Geri çekme gerekçesi (zorunlu)" value={reason} onChangeText={setReason} multiline /> : null}
          <TextField
            label={noteRequired(article.status, target) ? "Gerekçe / not (zorunlu)" : "Not (isteğe bağlı)"}
            value={note}
            onChangeText={setNote}
            multiline
            hint={target === "revision_requested" || isRejection(article.status, target) ? "Yazara e-postayla iletilir." : undefined}
          />
          <ActionFeedback error={move.error} message={null} />
          <Button
            label={transitionLabel(article.status, target)}
            variant={isRejection(article.status, target) || target === "withdrawn" ? "danger" : "primary"}
            loading={move.pending}
            disabled={(noteRequired(article.status, target) && !note.trim()) || (target === "withdrawn" && !reason.trim()) || (target === "scheduled" && !scheduledAt.trim())}
            onPress={submit}
          />
        </>
      ) : move.message ? (
        <Notice tone="success">{move.message}</Notice>
      ) : null}
    </Card>
  );
}

/**
 * The writer's article: edit and save the draft, send the text on screen to
 * review with its licence (D-360, D-387), the source list after it left the
 * author (D-380), notes, history and versions. A refused submit has still
 * saved, so the saved text and the separate refusal are both shown.
 */
import { useState } from "react";
import { Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { isApiError } from "@/api/client";
import { Body, Button, Card, Notice, TextField } from "@/components/ui";
import { ActionFeedback, Choice, Expander, Row, Section, StatusBadge, TextBlock, ViewScreen, formatDate } from "@/components/kit";
import { LicenceBox, type Licence } from "@/components/team/licence";
import { fieldErrorOf, useTeamAction, useView } from "@/lib/team";
import { useTeam } from "@/lib/session";
import { countWords } from "@/lib/words";
import { statusLabel } from "@/lib/labels";
import type { ArticleStatus } from "@/api/types";
import { space, type } from "@/theme";

type Detail = {
  article: {
    id: string;
    title: string;
    summary: string | null;
    bodyMarkdown: string;
    referencesMarkdown: string;
    slug: string | null;
    category: string | null;
    status: ArticleStatus;
    issueId: string;
    updatedAt: string;
    words: number;
  };
  editable: boolean;
  referencesEditable: boolean;
  categories: string[];
  versions: { id: string; version: number; changeNote: string | null; changedByName: string | null; createdAt: string; isPublishedSnapshot: boolean }[];
  notes: { id: string; body: string; createdAt: string; resolvedAt: string | null; authorName: string | null }[];
  history: { id: string; label: string; at: string; actor: string; note: string | null }[];
  budget: { totals: Record<string, number>; issueNumber: number; limit: number; articleWarning: number } | null;
};

export default function WriterArticle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useView<Detail>("writer.article", { id });
  return (
    <>
      <Stack.Screen options={{ title: "Yazı" }} />
      <ViewScreen query={query}>{(data) => <Editor key={data.article.updatedAt} data={data} />}</ViewScreen>
    </>
  );
}

function Editor({ data }: { data: Detail }) {
  const team = useTeam();
  const { article } = data;
  const save = useTeamAction("writer.updateArticleAsWriter");
  const references = useTeamAction("writer.updateArticleReferences");
  const [title, setTitle] = useState(article.title);
  const [summary, setSummary] = useState(article.summary ?? "");
  const [slug, setSlug] = useState(article.slug ?? "");
  const [category, setCategory] = useState<string | null>(article.category);
  const [body, setBody] = useState(article.bodyMarkdown);
  const [refs, setRefs] = useState(article.referencesMarkdown);
  const [changeNote, setChangeNote] = useState("");
  // The form is tied to the text it was accepted for; any edit makes it stale
  const [accepted, setAccepted] = useState<(Licence & { forText: string }) | null>(null);
  const textKey = `${title}
${body}`;
  const licence = accepted && accepted.forText === textKey ? accepted : null;
  const [lastSubmitted, setLastSubmitted] = useState<string | null>(null);
  const dirty = title !== article.title || summary !== (article.summary ?? "") || body !== article.bodyMarkdown || refs !== article.referencesMarkdown || category !== article.category || slug !== (article.slug ?? "");
  const conflict = isApiError(save.error) && save.error.code === "conflict";
  const words = countWords(body);
  const used = data.budget && category ? (data.budget.totals[category] ?? 0) + words : null;

  const fields = (intent: "save" | "submit") => ({
    articleId: article.id,
    title,
    summary,
    slug,
    category,
    bodyMarkdown: body,
    referencesMarkdown: refs,
    changeNote,
    expectedUpdatedAt: article.updatedAt,
    intent,
    ...(intent === "submit" && licence ? { licenceFormId: licence.formId, licenceTextHash: licence.textHash } : {}),
  });

  return (
    <>
      <View style={{ gap: space.xs }}>
        <StatusBadge status={article.status} />
        <Text style={type.meta}>{`Son güncelleme ${formatDate(article.updatedAt, true)}`}</Text>
      </View>
      {data.notes.filter((note) => !note.resolvedAt).map((note) => (
        <Notice key={note.id} tone="warning" title={`Editör notu · ${note.authorName ?? "Editör"}`}>
          {note.body}
        </Notice>
      ))}
      {data.editable ? (
        <>
          <TextField label="Başlık" value={title} onChangeText={setTitle} counter={{ max: 200 }} error={fieldErrorOf(save.error, "title")} />
          <TextField label="Özet" value={summary} onChangeText={setSummary} multiline counter={{ max: 600 }} error={fieldErrorOf(save.error, "summary")} />
          {data.categories.length > 0 ? (
            <Choice label="Kategori" options={data.categories.map((name) => ({ value: name, label: name }))} value={category} onChange={setCategory} />
          ) : null}
          <TextField
            label="Metin (Markdown)"
            value={body}
            onChangeText={setBody}
            multiline
            style={{ minHeight: 320, textAlignVertical: "top" }}
            hint={`${words} kelime${words > (data.budget?.articleWarning ?? 500) ? ` · önerilen üst sınır ${data.budget?.articleWarning ?? 500}` : ""}${used !== null && data.budget ? ` · kategoride ${used}/${data.budget.limit}` : ""}`}
            error={fieldErrorOf(save.error, "bodyMarkdown")}
          />
          <TextField label="Kaynakça" value={refs} onChangeText={setRefs} multiline style={{ minHeight: 100, textAlignVertical: "top" }} error={fieldErrorOf(save.error, "referencesMarkdown")} />
          <TextField label="Adres (slug, isteğe bağlı)" value={slug} onChangeText={setSlug} autoCapitalize="none" error={fieldErrorOf(save.error, "slug")} />
          <TextField label="Değişiklik notu (isteğe bağlı)" value={changeNote} onChangeText={setChangeNote} />
          {conflict ? (
            <Notice tone="warning" title="Yazı başka yerde değişti">
              Ekrandaki metniniz korunuyor. Kopyalayıp sunucudaki son hâli yükleyebilir, sonra değişikliklerinizi yeniden uygulayabilirsiniz.
            </Notice>
          ) : null}
          <ActionFeedback error={save.error} message={save.message} />
          {dirty ? <Body muted>Kaydedilmemiş değişiklikler var.</Body> : null}
          <Button label="Kaydet" variant="secondary" loading={save.pending} onPress={() => void save.run(fields("save"))} />
          {team.can.signsContract ? (
            <LicenceBox preview="writer.previewArticleLicence" input={() => ({ articleId: article.id, title, bodyMarkdown: body })} onAccepted={(next) => setAccepted(next ? { ...next, forText: textKey } : null)} key={licence ? "accepted" : `open-${textKey.length}`} />
          ) : null}
          <Button
            label="Kaydet ve incelemeye gönder"
            loading={save.pending}
            disabled={(team.can.signsContract && !licence) || lastSubmitted === body}
            onPress={async () => {
              if (await save.run(fields("submit"))) setLastSubmitted(body);
            }}
          />
        </>
      ) : (
        <>
          <Text style={type.title}>{article.title}</Text>
          {article.summary ? <Body muted>{article.summary}</Body> : null}
          <Body muted>{`${article.category ?? "Kategorisiz"} · ${article.words} kelime · ${statusLabel(article.status)}`}</Body>
          <TextBlock text={article.bodyMarkdown} />
          {data.referencesEditable ? (
            <Expander title="Kaynakçayı düzenle">
              <TextField label="Kaynakça" value={refs} onChangeText={setRefs} multiline style={{ minHeight: 140, textAlignVertical: "top" }} error={fieldErrorOf(references.error, "referencesMarkdown")} />
              <ActionFeedback error={references.error} message={references.message} />
              <Button
                label="Kaynakçayı kaydet"
                loading={references.pending}
                onPress={() => void references.run({ articleId: article.id, referencesMarkdown: refs, expectedUpdatedAt: article.updatedAt })}
              />
            </Expander>
          ) : (
            <Section title="Kaynakça">
              <TextBlock text={article.referencesMarkdown} empty="Kaynakça yok." />
            </Section>
          )}
        </>
      )}
      <Section title="Sürümler">
        {data.versions.length === 0 ? <Body muted>Henüz sürüm yok.</Body> : null}
        {data.versions.map((version) => (
          <Row
            key={version.id}
            title={`Sürüm ${version.version}${version.isPublishedSnapshot ? " · yayımlanan" : ""}`}
            subtitle={version.changeNote}
            meta={`${version.changedByName ?? ""} · ${formatDate(version.createdAt, true)}`}
            onPress={() => router.push({ pathname: "/writer/version", params: { id: article.id, version: String(version.version) } })}
          />
        ))}
      </Section>
      <Section title="Süreç">
        {data.history.length === 0 ? <Body muted>Henüz adım yok.</Body> : null}
        {data.history.map((step) => (
          <Card key={step.id} style={{ gap: 2 }}>
            <Text style={type.name}>{step.label}</Text>
            <Text style={type.meta}>{`${step.actor} · ${formatDate(step.at, true)}`}</Text>
            {step.note ? <Body>{step.note}</Body> : null}
          </Card>
        ))}
      </Section>
      {data.notes.some((note) => note.resolvedAt) ? (
        <Section title="Çözülen notlar">
          {data.notes.filter((note) => note.resolvedAt).map((note) => (
            <Card key={note.id} style={{ gap: 2 }}>
              <Text style={type.meta}>{`${note.authorName ?? "Editör"} · ${formatDate(note.createdAt, true)}`}</Text>
              <Body>{note.body}</Body>
            </Card>
          ))}
        </Section>
      ) : null}
    </>
  );
}

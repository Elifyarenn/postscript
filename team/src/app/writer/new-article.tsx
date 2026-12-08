/**
 * Yeni yazı: starts from an accepted topic, or an open issue without topic
 * windows (D-261). The panel creates the draft; the editor screen opens next.
 */
import { useEffect, useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Body, Button, Notice, TextField } from "@/components/ui";
import { ActionFeedback, Choice, ViewScreen } from "@/components/kit";
import { fieldErrorOf, useTeamAction, useView } from "@/lib/team";
import { deleteDraft, readDraft, writeDraft } from "@/lib/storage";
import { countWords } from "@/lib/words";

type NewArticleData = {
  activeIssue: { id: string; number: number } | null;
  categories: string[];
  temporaryAreas: { name: string; issueNumber: number | null }[];
  targets: { target: string; label: string; category: string | null; title: string | null }[];
  budget: { totals: Record<string, number>; issueNumber: number; limit: number; articleWarning: number } | null;
};

const DRAFT = "writer.new-article";

export default function NewArticle() {
  const params = useLocalSearchParams<{ konu?: string }>();
  const query = useView<NewArticleData>("writer.newArticle");
  const create = useTeamAction("writer.createArticleAsWriter");
  const [target, setTarget] = useState<string | null>(params.konu ? `topic:${params.konu}` : null);
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [body, setBody] = useState("");
  const [references, setReferences] = useState("");

  // An unsent draft survives a closed app; it is the member's own and goes on sign-out
  useEffect(() => {
    void readDraft(DRAFT).then((saved) => {
      if (!saved) return;
      try {
        const draft = JSON.parse(saved) as { title?: string; summary?: string; body?: string; references?: string };
        setTitle(draft.title ?? "");
        setSummary(draft.summary ?? "");
        setBody(draft.body ?? "");
        setReferences(draft.references ?? "");
      } catch {
        // An unreadable draft is simply not restored
      }
    });
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => void writeDraft(DRAFT, JSON.stringify({ title, summary, body, references })), 800);
    return () => clearTimeout(timer);
  }, [title, summary, body, references]);

  return (
    <>
      <Stack.Screen options={{ title: "Yeni yazı" }} />
      <ViewScreen query={query}>
        {(data) => {
          if (data.targets.length === 0) {
            return (
              <Notice>
                {`${data.activeIssue ? `Yeni yazılar aktif sayıya (Sayı ${data.activeIssue.number}) açılır. ` : "Şu an yazı kabul eden açık bir sayı yok. "}Yazı, kabul edilmiş bir konudan başlar; konunuzu Sayılar ve konular ekranından belirleyin.`}
              </Notice>
            );
          }
          const chosen = data.targets.find((row) => row.target === target) ?? null;
          const categories = [...data.categories, ...data.temporaryAreas.map((area) => area.name)];
          const words = countWords(body);
          const effectiveCategory = chosen?.category ?? category;
          const used = data.budget && effectiveCategory ? (data.budget.totals[effectiveCategory] ?? 0) : 0;
          return (
            <>
              <Choice
                label="Konu ya da sayı"
                options={data.targets.map((row) => ({ value: row.target, label: row.label }))}
                value={target}
                onChange={(next) => {
                  setTarget(next);
                  const row = data.targets.find((item) => item.target === next);
                  if (row?.title && !title) setTitle(row.title);
                }}
              />
              {!chosen?.category ? (
                <Choice label="Kategori" options={categories.map((name) => ({ value: name, label: name }))} value={category} onChange={setCategory} />
              ) : (
                <Body muted>{`Kategori: ${chosen.category}`}</Body>
              )}
              <TextField label="Başlık" value={title} onChangeText={setTitle} counter={{ max: 200 }} error={fieldErrorOf(create.error, "title")} />
              <TextField label="Özet (isteğe bağlı)" value={summary} onChangeText={setSummary} multiline counter={{ max: 600 }} error={fieldErrorOf(create.error, "summary")} />
              <TextField
                label="Metin (Markdown)"
                value={body}
                onChangeText={setBody}
                multiline
                style={{ minHeight: 260, textAlignVertical: "top" }}
                hint={`${words} kelime${words > (data.budget?.articleWarning ?? 500) ? ` · önerilen üst sınır ${data.budget?.articleWarning ?? 500} kelime` : ""}${data.budget && effectiveCategory ? ` · kategoride bu sayıda ${used + words}/${data.budget.limit}` : ""}`}
                error={fieldErrorOf(create.error, "bodyMarkdown")}
              />
              <TextField label="Kaynakça (isteğe bağlı)" value={references} onChangeText={setReferences} multiline style={{ minHeight: 100, textAlignVertical: "top" }} error={fieldErrorOf(create.error, "referencesMarkdown")} />
              <ActionFeedback error={create.error} message={null} />
              <Button
                label="Taslağı oluştur"
                loading={create.pending}
                disabled={!target || title.trim().length < 3}
                onPress={async () => {
                  const result = await create.run({ target, title, summary, bodyMarkdown: body, referencesMarkdown: references, category: chosen?.category ?? category });
                  const id = result?.redirect?.match(/\/writer\/articles\/([0-9a-f-]{36})/)?.[1];
                  if (id) {
                    await deleteDraft(DRAFT);
                    router.replace(`/writer/article/${id}`);
                  }
                }}
              />
            </>
          );
        }}
      </ViewScreen>
    </>
  );
}

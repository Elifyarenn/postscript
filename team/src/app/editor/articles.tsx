/** Yazılar: one issue at a time (D-330), with status, category, author, search and sort. */
import { useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Body, Button, TextField } from "@/components/ui";
import { Chips, Row, StatusBadge, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import { statusLabel } from "@/lib/labels";
import type { EditorArticleRow } from "@/components/team/types";
import { View } from "react-native";
import { space } from "@/theme";

type List = {
  issues: { id: string; number: number }[];
  selectedIssueId: string | null;
  categories: { value: string; label: string; count: number }[];
  statusCounts: Record<string, number>;
  writers: { id: string; displayName: string; penName: string | null }[];
  page: number;
  pageCount: number;
  total: number;
  articles: (EditorArticleRow & { editor: { kind: string; name?: string; person?: { displayName: string } | null } })[];
};

const SORTS = [
  { value: "updated", label: "Son güncellenen" },
  { value: "title", label: "Başlık" },
  { value: "status", label: "Durum" },
];

function editorText(editor: List["articles"][number]["editor"]): string {
  if (editor.kind === "editor") return editor.name ?? "";
  if (editor.kind === "main") return editor.person ? `Ana editör: ${editor.person.displayName}` : "Ana editör atanmadı";
  if (editor.kind === "unassigned") return "Alanın editörü yok";
  return "Kategori yok";
}

export default function EditorArticles() {
  const params = useLocalSearchParams<{ status?: string; issueId?: string }>();
  const [issueId, setIssueId] = useState<string | null>(params.issueId || null);
  const [status, setStatus] = useState<string | null>(params.status || null);
  const [category, setCategory] = useState<string | null>(null);
  const [authorId, setAuthorId] = useState<string | null>(null);
  const [sort, setSort] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useView<List>("editor.articles", { issueId, status, category, authorId, sort, q: search, page });
  return (
    <>
      <Stack.Screen options={{ title: "Yazılar" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Chips options={data.issues.map((issue) => ({ value: issue.id, label: `Sayı ${issue.number}` }))} value={data.selectedIssueId} onChange={(next) => (setIssueId(next), setPage(1))} />
            <Chips
              options={Object.entries(data.statusCounts).map(([value, count]) => ({ value, label: statusLabel(value), count }))}
              value={status}
              onChange={(next) => (setStatus(next), setPage(1))}
            />
            {data.categories.length > 0 ? <Chips options={data.categories} value={category} onChange={(next) => (setCategory(next), setPage(1))} /> : null}
            <Chips options={data.writers.map((writer) => ({ value: writer.id, label: writer.penName ?? writer.displayName }))} value={authorId} onChange={(next) => (setAuthorId(next), setPage(1))} />
            <Chips options={SORTS} value={sort} onChange={setSort} />
            <TextField label="Ara" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={() => (setSearch(q.trim()), setPage(1))} placeholder="Başlık ya da metin" />
            <Body muted>{`${data.total} yazı`}</Body>
            {data.articles.map((article) => (
              <Row
                key={article.id}
                title={article.title}
                subtitle={`${article.authorPenName ?? article.authorName ?? "Yazar yok"} · ${article.category ?? "Kategorisiz"}`}
                meta={editorText(article.editor)}
                badge={<StatusBadge status={article.status} />}
                onPress={() => router.push(`/editor/article/${article.id}`)}
              />
            ))}
            {data.pageCount > 1 ? (
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button label="Önceki" variant="secondary" style={{ flex: 1 }} disabled={data.page <= 1} onPress={() => setPage(data.page - 1)} />
                <Button label={`${data.page}/${data.pageCount} · Sonraki`} variant="secondary" style={{ flex: 1 }} disabled={data.page >= data.pageCount} onPress={() => setPage(data.page + 1)} />
              </View>
            ) : null}
          </>
        )}
      </ViewScreen>
    </>
  );
}

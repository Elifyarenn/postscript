/**
 * İşlerim: the work lists of the chosen duty. A writer's articles and topics,
 * an editor's review queue, a çizer's drawings, an admin's publishing queue.
 */
import { useState } from "react";
import { router } from "expo-router";
import { Body, Button } from "@/components/ui";
import { Chips, Row, StatusBadge, ViewScreen } from "@/components/kit";
import { DUTY_LABEL, dutiesOf, type Duty } from "@/components/team/contexts";
import type { EditorArticleRow, WriterArticleRow } from "@/components/team/types";
import { useTeam } from "@/lib/session";
import { useView } from "@/lib/team";
import { View } from "react-native";
import { gutter, space } from "@/theme";

export default function MyWork() {
  const team = useTeam();
  const duties = dutiesOf(team);
  const [duty, setDuty] = useState<Duty>(duties.includes("editor") ? "editor" : (duties[0] ?? "writer"));
  return (
    <View style={{ flex: 1 }}>
      {duties.length > 1 ? (
        <View style={{ paddingHorizontal: gutter, paddingTop: space.md }}>
          <Chips options={duties.map((value) => ({ value, label: DUTY_LABEL[value] }))} value={duty} onChange={(next) => next && setDuty(next)} />
        </View>
      ) : null}
      {duty === "writer" ? <WriterWork /> : duty === "editor" ? <QueueWork statuses={team.me.isMainEditor ? ["in_review", "pending_admin_approval", "revision_requested"] : ["in_review", "revision_requested"]} /> : duty === "admin" ? <QueueWork statuses={["pending_admin_approval", "ready_for_publishing", "scheduled"]} /> : <IllustratorWork />}
    </View>
  );
}

function WriterWork() {
  const query = useView<{ articles: WriterArticleRow[]; selectedIssueId: string | null; issues: { id: string; number: number }[] }>("writer.articles");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button label="Yeni yazı" style={{ flex: 1 }} onPress={() => router.push("/writer/new-article")} />
            <Button label="Konular" variant="secondary" style={{ flex: 1 }} onPress={() => router.push("/writer/topics")} />
          </View>
          {data.articles.length === 0 ? <Body muted>Aktif sayıda yazınız yok.</Body> : null}
          {data.articles.map((article) => (
            <Row
              key={article.id}
              title={article.title}
              subtitle={`${article.category ?? "Kategorisiz"} · ${article.wordCount} kelime${article.openComments ? ` · ${article.openComments} açık not` : ""}`}
              badge={<StatusBadge status={article.status} />}
              onPress={() => router.push(`/writer/article/${article.id}`)}
            />
          ))}
          <Button label="Tüm sayılardaki yazılarım" variant="ghost" onPress={() => router.push("/writer/articles")} />
        </>
      )}
    </ViewScreen>
  );
}

function QueueWork({ statuses }: { statuses: string[] }) {
  const [status, setStatus] = useState<string>(statuses[0]!);
  const query = useView<{ articles: EditorArticleRow[]; statusCounts: Record<string, number>; total: number }>("editor.articles", { status });
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          <Chips
            options={statuses.map((value) => ({ value, label: STATUS_SHORT[value] ?? value, count: data.statusCounts[value] ?? 0 }))}
            value={status}
            onChange={(next) => next && setStatus(next)}
          />
          {data.articles.length === 0 ? <Body muted>Bu kuyrukta yazı yok.</Body> : null}
          {data.articles.map((article) => (
            <Row
              key={article.id}
              title={article.title}
              subtitle={`${article.authorPenName ?? article.authorName ?? "Yazar yok"} · ${article.category ?? "Kategorisiz"}`}
              badge={<StatusBadge status={article.status} />}
              onPress={() => router.push(`/editor/article/${article.id}`)}
            />
          ))}
          <Button label="Tüm yazılar ve filtreler" variant="ghost" onPress={() => router.push("/editor/articles")} />
        </>
      )}
    </ViewScreen>
  );
}

const STATUS_SHORT: Record<string, string> = {
  in_review: "Kategori onayı",
  pending_admin_approval: "Ana editör onayı",
  revision_requested: "Revizyonda",
  ready_for_publishing: "Yayın kuyruğu",
  scheduled: "Planlanan",
};

function IllustratorWork() {
  const query = useView<{ items: { id: string; title: string; issueNumber: number | null; areaName: string | null }[] }>("cizer.drawings");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          <Button label="Çizim yükle" onPress={() => router.push("/cizer/drawings")} />
          {data.items.length === 0 ? <Body muted>Henüz çizim yüklemediniz.</Body> : null}
          {data.items.map((item) => (
            <Row key={item.id} title={item.title} subtitle={`${item.issueNumber ? `Sayı ${item.issueNumber} · ` : ""}${item.areaName ?? "Alan atanmadı"}`} onPress={() => router.push("/cizer/drawings")} />
          ))}
        </>
      )}
    </ViewScreen>
  );
}

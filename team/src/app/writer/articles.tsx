/** Yazılarım: the writer's articles by issue, the active issue first (D-330). */
import { useState } from "react";
import { Stack, router } from "expo-router";
import { Body, Button } from "@/components/ui";
import { Chips, Row, StatusBadge, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import type { WriterArticleRow } from "@/components/team/types";

type Articles = { issues: { id: string; number: number; title: string | null }[]; selectedIssueId: string | null; articles: WriterArticleRow[] };

export default function WriterArticles() {
  const [issueId, setIssueId] = useState<string | null>(null);
  const query = useView<Articles>("writer.articles", { issueId });
  return (
    <>
      <Stack.Screen options={{ title: "Yazılarım" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Chips
              options={data.issues.map((issue) => ({ value: issue.id, label: `Sayı ${issue.number}` }))}
              value={data.selectedIssueId}
              onChange={(next) => next && setIssueId(next)}
            />
            <Button label="Yeni yazı" onPress={() => router.push("/writer/new-article")} />
            {data.articles.length === 0 ? <Body muted>Bu sayıda yazınız yok.</Body> : null}
            {data.articles.map((article) => (
              <Row
                key={article.id}
                title={article.title}
                subtitle={`${article.category ?? "Kategorisiz"} · ${article.wordCount} kelime${article.openComments ? ` · ${article.openComments} açık not` : ""}`}
                badge={<StatusBadge status={article.status} />}
                onPress={() => router.push(`/writer/article/${article.id}`)}
              />
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}

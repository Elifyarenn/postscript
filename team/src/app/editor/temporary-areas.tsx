/** Geçici alanlar (D-330): a writer may write in another area for one issue. */
import { useState } from "react";
import { Text } from "react-native";
import { Stack } from "expo-router";
import { Body, Card } from "@/components/ui";
import { ActionButton, ActionForm, Chips, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Areas = {
  issues: { id: string; number: number }[];
  selectedIssueId: string | null;
  grants: { id: string; writerName: string; areaName: string; createdAt: string; articles: { id: string; title: string; status: string; wordCount: number }[] }[];
  candidates: { id: string; displayName: string; penName: string | null }[];
  areas: { id: string; name: string }[];
};

export default function TemporaryAreas() {
  const [issueId, setIssueId] = useState<string | null>(null);
  const query = useView<Areas>("editor.temporaryAreas", { issueId });
  return (
    <>
      <Stack.Screen options={{ title: "Geçici alanlar" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <Chips options={data.issues.map((issue) => ({ value: issue.id, label: `Sayı ${issue.number}` }))} value={data.selectedIssueId} onChange={setIssueId} />
            {data.selectedIssueId ? (
              <Card style={{ gap: space.sm }}>
                <Text style={type.heading}>Geçici alan ver</Text>
                <ActionForm
                  action="editor.grantTemporaryArea"
                  hidden={{ issueId: data.selectedIssueId }}
                  fields={[
                    { name: "userId", label: "Yazar", kind: "choice", required: true, options: data.candidates.map((person) => ({ value: person.id, label: person.penName ?? person.displayName })) },
                    { name: "areaId", label: "Alan", kind: "choice", required: true, options: data.areas.map((area) => ({ value: area.id, label: area.name })) },
                  ]}
                  submitLabel="Ver"
                  resetOnDone
                />
              </Card>
            ) : null}
            {data.grants.length === 0 ? <Body muted>Bu sayıda geçici alan yok.</Body> : null}
            {data.grants.map((grant) => (
              <Card key={grant.id} style={{ gap: space.sm }}>
                <Text style={type.heading}>{`${grant.writerName} → ${grant.areaName}`}</Text>
                <Text style={type.meta}>{formatDate(grant.createdAt)}</Text>
                {grant.articles.map((article) => (
                  <Body key={article.id}>{`${article.title} · ${article.wordCount} kelime`}</Body>
                ))}
                {grant.articles.length > 0 ? <StatusBadge label={`${grant.articles.length} yazı`} /> : null}
                <ActionButton action="editor.revokeTemporaryArea" fields={{ grantId: grant.id }} label="Geri al" variant="danger" compact confirm="Geçici alan geri alınır." />
              </Card>
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}

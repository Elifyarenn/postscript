/**
 * Sayılar (D-059, D-261, D-330): the active issue, a new issue, and every
 * issue as a row that opens its own screen. Windows are typed in Turkey's
 * time; the panel parses and checks them again.
 */
import { Text } from "react-native";
import { Stack, router } from "expo-router";
import { Body, Card } from "@/components/ui";
import { ActionForm, Expander, Row, StatusBadge, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import { periodLabel } from "@/lib/labels";
import type { Periods } from "@/components/team/types";
import { space, type } from "@/theme";

export type AdminIssue = {
  id: string;
  number: number;
  title: string;
  theme: string | null;
  blurb: string | null;
  coverMediaId: string | null;
  adminOnly: boolean;
  status: string;
  plannedPublishDate: string | null;
  publishedAt: string | null;
  topicOpensAt: string | null;
  topicClosesAt: string | null;
  submissionOpensAt: string | null;
  submissionClosesAt: string | null;
  updatedAt: string;
  periods: Periods;
  articles: { id: string; title: string; slug: string | null; status: string; orderInIssue: number | null; authorId: string }[];
};

export type AdminIssues = {
  issues: AdminIssue[];
  covers: { id: string; altText: string | null; storageKey: string; mime: string }[];
  activeIssueId: string | null;
  activeSource: string | null;
  mailRecipients: number;
};

const WINDOW_HINT = "Türkiye saati, ör. 2027-01-15T09:00. Başlangıç ve bitiş birlikte girilir.";

export function coverOptions(covers: AdminIssues["covers"]) {
  return [
    { value: "", label: "Kapak yok" },
    ...covers.map((item) => ({ value: item.id, label: item.altText?.trim() || item.storageKey.split("/").pop() || item.id.slice(0, 8) })),
  ];
}

export default function AdminIssuesScreen() {
  const query = useView<AdminIssues>("admin.issues");
  return (
    <>
      <Stack.Screen options={{ title: "Sayılar" }} />
      <ViewScreen query={query}>
        {(data) => {
          const active = data.issues.find((issue) => issue.id === data.activeIssueId) ?? null;
          // A published or archived issue takes no new articles, so it cannot be the active one
          const openIssues = data.issues.filter((issue) => issue.status !== "published" && issue.status !== "archived");
          const nextNumber = (data.issues[0]?.number ?? 0) + 1;
          return (
            <>
              <Body muted>Sayı planlama, konu ve yazı kabul dönemleri, kapak, sıralama ve yayın. Saatler Türkiye saatidir.</Body>
              <Card style={{ gap: space.sm }}>
                <Text style={type.heading}>Aktif sayı</Text>
                <Body muted>
                  {active
                    ? `Şu an Sayı ${active.number} · ${active.title}${data.activeSource === "automatic" ? " (yayımlanmamış en küçük numaralı sayı olarak kendiliğinden seçildi)" : ""}. `
                    : "Açık sayı yok. "}
                  Yazarların yeni yazıları yalnızca aktif sayıya bağlanır; yazı listeleri de bu sayıyla açılır. Yayımlanmış bir sayıya yazı eklenemez ve taşınamaz.
                </Body>
                {openIssues.length === 0 ? (
                  <Body muted>Aktif yapılabilecek açık sayı yok.</Body>
                ) : (
                  <ActionForm
                    key={data.activeIssueId ?? "none"}
                    action="editor.setActiveIssue"
                    initial={{ issueId: data.activeIssueId ?? "" }}
                    fields={[{ name: "issueId", label: "Sayı", kind: "choice", required: true, options: openIssues.map((issue) => ({ value: issue.id, label: `Sayı ${issue.number} · ${issue.title}` })) }]}
                    submitLabel="Aktif sayı yap"
                  />
                )}
              </Card>

              <Expander title="Yeni sayı">
                <ActionForm
                  key={nextNumber}
                  action="editor.createIssue"
                  initial={{ number: String(nextNumber) }}
                  fields={[
                    { name: "number", label: "Numara", kind: "number", required: true },
                    { name: "title", label: "Başlık", required: true, max: 200 },
                    { name: "theme", label: "Tema", max: 200 },
                    { name: "plannedPublishDate", label: "Planlanan yayın tarihi", kind: "date" },
                    { name: "blurb", label: "Tanıtım yazısı", kind: "multiline", max: 600, hint: "Sayı kartında basılan paragraf." },
                    { name: "coverMediaId", label: "Kapak görseli", kind: "choice", options: coverOptions(data.covers) },
                    { name: "topicOpensAt", label: "Konu belirleme dönemi · başlangıç", kind: "datetime", hint: WINDOW_HINT },
                    { name: "topicClosesAt", label: "Konu belirleme dönemi · bitiş", kind: "datetime" },
                    { name: "submissionOpensAt", label: "Yazı kabul dönemi · başlangıç", kind: "datetime", hint: WINDOW_HINT },
                    { name: "submissionClosesAt", label: "Yazı kabul dönemi · bitiş", kind: "datetime" },
                  ]}
                  submitLabel="Sayı oluştur"
                  resetOnDone
                />
              </Expander>

              {data.issues.length === 0 ? <Body muted>Henüz sayı yok.</Body> : null}
              {data.issues.map((issue) => (
                <Row
                  key={issue.id}
                  title={`Sayı ${issue.number} · ${issue.title}`}
                  subtitle={`Konu: ${periodLabel(issue.periods.topic.state)} · Yazı kabulü: ${periodLabel(issue.periods.submission.state)}`}
                  meta={`${issue.articles.length} yazı`}
                  badge={
                    <>
                      <StatusBadge status={issue.status} />
                      {issue.id === data.activeIssueId ? <StatusBadge label="Aktif sayı" tone="good" /> : null}
                      {issue.adminOnly ? <StatusBadge label="Yalnızca iki admin — örnek sayı" tone="warn" /> : null}
                    </>
                  }
                  onPress={() => router.push(`/admin/issue/${issue.id}`)}
                />
              ))}
            </>
          );
        }}
      </ViewScreen>
    </>
  );
}

/**
 * One issue (D-059, D-261, D-398, D-401): its details and windows, its state,
 * the "issue is out" mail, the web articles run, and the contents order. The
 * same view as the issue list; the issue is picked by id.
 */
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Body, Button, Card, Notice } from "@/components/ui";
import { ActionButton, ActionFeedback, ActionForm, Expander, KeyValue, Row, Section, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useTeamAction, useView } from "@/lib/team";
import { periodLabel } from "@/lib/labels";
import { coverOptions, type AdminIssue, type AdminIssues } from "@/app/admin/issues";
import type { Period } from "@/components/team/types";
import { colors, radius, space, type } from "@/theme";

const STATUS_OPTIONS = [
  { value: "planning", label: "Planlanıyor" },
  { value: "in_production", label: "Üretimde" },
  { value: "published", label: "Yayınlandı" },
  { value: "archived", label: "Arşivlendi" },
];

/** The panel's window inputs are Turkey-local (UTC+3, no daylight saving). */
function toTurkeyLocalInput(iso: string | null): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() + 3 * 3_600_000).toISOString().slice(0, 16);
}

function periodText(label: string, period: Period): string {
  if (!period.opensAt || !period.closesAt) return `${label}: tarih yok`;
  return `${label}: ${formatDate(period.opensAt, true)} – ${formatDate(period.closesAt, true)} · ${periodLabel(period.state)}`;
}

export default function AdminIssueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useView<AdminIssues>("admin.issues");
  return (
    <>
      <Stack.Screen options={{ title: "Sayı" }} />
      <ViewScreen query={query}>
        {(data) => {
          const issue = data.issues.find((row) => row.id === id);
          if (!issue) return <Notice tone="warning">Sayı bulunamadı.</Notice>;
          return <IssueDetail issue={issue} data={data} />;
        }}
      </ViewScreen>
    </>
  );
}

function IssueDetail({ issue, data }: { issue: AdminIssue; data: AdminIssues }) {
  const closed = issue.status === "published" || issue.status === "archived";
  const count = (status: string) => issue.articles.filter((row) => row.status === status).length;
  return (
    <>
      <Stack.Screen options={{ title: `Sayı ${issue.number}` }} />
      <Card style={{ gap: space.sm }}>
        <Text style={type.title}>{`Sayı ${issue.number} · ${issue.title}`}</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          <StatusBadge status={issue.status} />
          {issue.id === data.activeIssueId ? <StatusBadge label="Aktif sayı" tone="good" /> : null}
        </View>
        {issue.adminOnly ? <Notice tone="warning" title="Yalnızca iki admin — örnek sayı">Bu sayı yalnızca yönetici hesaplarına açıktır.</Notice> : null}
        <Body muted>{periodText("Konu belirleme", issue.periods.topic)}</Body>
        <Body muted>{periodText("Yazı kabulü", issue.periods.submission)}</Body>
        {issue.publishedAt ? <KeyValue label="Yayın tarihi" value={formatDate(issue.publishedAt)} /> : null}
        {!closed && issue.id !== data.activeIssueId ? (
          <ActionButton action="editor.setActiveIssue" fields={{ issueId: issue.id }} label="Aktif sayı yap" compact />
        ) : null}
      </Card>

      <View style={{ gap: space.sm }}>
        <Row title="Sayfalar" subtitle="Sayfa sırası, şablonlar, etkileşim alanları, tasarım aktarımı" onPress={() => router.push(`/admin/issue-pages?issueId=${issue.id}`)} />
        <Row title="Testler" subtitle="Bilgi, eğlence ve kişilik testleri" onPress={() => router.push(`/admin/issue-quizzes?issueId=${issue.id}`)} />
        <Row title="Bu sayının konu önerileri" onPress={() => router.push(`/editor/topics?sayi=${issue.number}`)} />
      </View>

      <Expander title="Bilgiler">
        <ActionForm
          key={issue.updatedAt}
          action="editor.updateIssue"
          hidden={{ issueId: issue.id }}
          initial={{
            number: String(issue.number),
            title: issue.title,
            theme: issue.theme,
            blurb: issue.blurb,
            coverMediaId: issue.coverMediaId ?? "",
            plannedPublishDate: issue.plannedPublishDate,
            topicOpensAt: toTurkeyLocalInput(issue.topicOpensAt),
            topicClosesAt: toTurkeyLocalInput(issue.topicClosesAt),
            submissionOpensAt: toTurkeyLocalInput(issue.submissionOpensAt),
            submissionClosesAt: toTurkeyLocalInput(issue.submissionClosesAt),
          }}
          fields={[
            { name: "number", label: "Numara", kind: "number", required: true },
            { name: "title", label: "Başlık", required: true, max: 200 },
            { name: "theme", label: "Tema", max: 200 },
            { name: "blurb", label: "Tanıtım yazısı", kind: "multiline", max: 600 },
            { name: "coverMediaId", label: "Kapak görseli", kind: "choice", options: coverOptions(data.covers) },
            { name: "plannedPublishDate", label: "Planlanan yayın", kind: "date" },
            { name: "topicOpensAt", label: "Konu belirleme dönemi · başlangıç", kind: "datetime", hint: "Türkiye saati. Başlangıç ve bitiş birlikte girilir ya da ikisi de boş bırakılır." },
            { name: "topicClosesAt", label: "Konu belirleme dönemi · bitiş", kind: "datetime" },
            { name: "submissionOpensAt", label: "Yazı kabul dönemi · başlangıç", kind: "datetime" },
            { name: "submissionClosesAt", label: "Yazı kabul dönemi · bitiş", kind: "datetime" },
          ]}
        />
      </Expander>

      <Card style={{ gap: space.sm }}>
        <Text style={type.heading}>Durum</Text>
        <ActionForm
          key={`${issue.id}-${issue.status}`}
          action="editor.setIssueStatus"
          hidden={{ issueId: issue.id }}
          initial={{ status: issue.status }}
          fields={[{ name: "status", label: "Durum", kind: "choice", required: true, options: STATUS_OPTIONS }]}
          submitLabel="Durumu değiştir"
          confirm="Sayının durumu değişecek. “Yayınlandı” sayıyı okurlara açar."
        />
      </Card>

      {/* Offered only once the issue is live, so the link in the mail opens (D-398) */}
      {issue.status === "published" ? (
        <Card style={{ gap: space.sm }}>
          <Text style={type.heading}>Yayında e-postası</Text>
          <Body muted>{`“Sayı ${issue.number} yayında” e-postasını e-postası doğrulanmış, yasaklı olmayan tüm üyelere (${data.mailRecipients} kişi) kuyruktan gönderir. Tekrar basarsanız yalnızca henüz almamış olanlara gider.`}</Body>
          <ActionButton
            action="editor.queueIssuePublishedMail"
            fields={{ issueId: issue.id }}
            label="Yayında e-postasını gönder"
            confirm={`“Sayı ${issue.number} yayında” e-postası ${data.mailRecipients} üyeye kuyruktan gönderilecek.`}
          />
        </Card>
      ) : null}

      {issue.status === "published" && !issue.adminOnly ? (
        <Card style={{ gap: space.md }}>
          <Text style={type.heading}>Web yazıları</Text>
          <Body muted>
            {`Yayına hazır: ${count("ready_for_publishing")} · zamanlanmış: ${count("scheduled")} · yayında: ${count("published")}. Eşleştirme, içindekiler başlığı yazının başlığıyla aynı olan sayfayı yazıya bağlar ve metin katmanı boş tasarım sayfasına yazının metnini ekler; elle girilmiş bağlantı ve metne dokunmaz.`}
          </Body>
          <ActionButton action="editor.linkIssueArticles" fields={{ issueId: issue.id }} label="Yazıları sayfalarla eşleştir" />
          <ActionButton
            action="editor.publishIssueArticles"
            fields={{ issueId: issue.id }}
            label="Yayına hazır yazıların hepsini şimdi yayımla"
            confirm={`Yayına hazır ${count("ready_for_publishing")} yazı şimdi yayımlanacak.`}
          />
          <ActionForm
            action="editor.scheduleIssueArticles"
            hidden={{ issueId: issue.id }}
            fields={[
              {
                name: "firstDay",
                label: "İlk yazının günü",
                kind: "date",
                required: true,
                hint: "Sayfa sırasıyla her gün bir yazı; başka yazı zamanlanmış günler atlanır. Yazı o günün sabahki günlük çalışmada yayımlanır.",
              },
            ]}
            submitLabel="Günde bir yazı olarak zamanla"
            confirm="Yayına hazır yazılar günde bir yazı olarak zamanlanacak."
          />
        </Card>
      ) : null}

      <Section title="İçindekiler">
        <IssueOrder key={issue.articles.map((row) => row.id).join(",")} issueId={issue.id} articles={issue.articles} />
      </Section>
    </>
  );
}

/** Up and down instead of dragging; the whole order is sent at once, as the web does. */
function IssueOrder({ issueId, articles }: { issueId: string; articles: AdminIssue["articles"] }) {
  const [rows, setRows] = useState(articles);
  const save = useTeamAction("editor.reorderIssueArticles");
  const changed = rows.map((row) => row.id).join(",") !== articles.map((row) => row.id).join(",");

  const move = (from: number, to: number) => {
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved!);
    setRows(next);
  };

  if (rows.length === 0) return <Body muted>Bu sayıya makale atanmadı.</Body>;
  return (
    <View style={{ gap: space.sm }}>
      {rows.map((row, index) => (
        <Card key={row.id} style={{ gap: space.xs, padding: space.sm }}>
          <Pressable accessibilityRole="button" onPress={() => router.push(`/editor/article/${row.id}`)}>
            <Text style={type.heading}>{`${index + 1}. ${row.title}`}</Text>
          </Pressable>
          <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <StatusBadge status={row.status} />
            <View style={{ flex: 1 }} />
            <MoveButton label="↑" accessibilityLabel="Yukarı taşı" disabled={index === 0} onPress={() => move(index, index - 1)} />
            <MoveButton label="↓" accessibilityLabel="Aşağı taşı" disabled={index === rows.length - 1} onPress={() => move(index, index + 1)} />
          </View>
        </Card>
      ))}
      <ActionFeedback error={save.error} message={save.message} />
      {changed ? <Notice tone="warning">Sıralama değişti; kaydedilmedi.</Notice> : null}
      <Button label="Sıralamayı kaydet" variant="secondary" loading={save.pending} disabled={!changed} onPress={() => void save.run({ issueId, order: rows.map((row) => row.id).join(",") })} />
    </View>
  );
}

function MoveButton({ label, accessibilityLabel, disabled, onPress }: { label: string; accessibilityLabel: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={{ minWidth: 40, minHeight: 36, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, opacity: disabled ? 0.3 : 1 }}
    >
      <Text style={type.heading}>{label}</Text>
    </Pressable>
  );
}

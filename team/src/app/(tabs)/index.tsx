/**
 * Genel Bakış: what waits for this person in each duty they hold. Each block
 * reads its own panel overview, so a writer-editor sees both, and a block the
 * server would refuse is never asked for.
 */
import { ScrollView, RefreshControl, View, Text } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Body, Card, Notice, OfflineBanner, Title, readable } from "@/components/ui";
import { QuickActions } from "@/components/team/quick-actions";
import { StoreUpdateNotice } from "@/components/store-update";
import { Row, Section, StatusBadge, formatDate, messageOf } from "@/components/kit";
import { useSession, useTeam } from "@/lib/session";
import { useView } from "@/lib/team";
import { periodLabel, statusLabel } from "@/lib/labels";
import type { IssueCard, Periods, WriterArticleRow } from "@/components/team/types";
import { colors, gutter, space, type } from "@/theme";
import { useState } from "react";

export default function Overview() {
  const team = useTeam();
  const { refreshTeam } = useSession();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshTeam(), queryClient.invalidateQueries({ queryKey: ["view"] })]);
    setRefreshing(false);
  };
  const duties = [
    team.panels.admin && "Yönetici",
    team.me.role === "editor" && (team.me.isMainEditor ? "Ana editör" : "Editör"),
    team.panels.writer && team.me.writerStatus && "Yazar",
    team.panels.illustrator && "Tasarımcı",
  ].filter(Boolean) as string[];
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <OfflineBanner stale />
      <ScrollView
        contentContainerStyle={[{ padding: gutter, gap: space.xl, paddingBottom: space.xxl * 2 }, readable]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.wine} />}
      >
        <View style={{ gap: space.xs }}>
          <Title>Merhaba, {team.me.penName ?? team.me.displayName}</Title>
          <Body muted>{duties.join(" · ")}</Body>
        </View>
        <StoreUpdateNotice />
        <QuickActions />
        {team.counts.pendingAnnouncements > 0 ? (
          <Notice tone="warning" title="Onay bekleyen duyuru">
            {`${team.counts.pendingAnnouncements} duyuru okunup onaylanmayı bekliyor. Onaylanana dek yazarlık sayfaları kapalı kalır.`}
          </Notice>
        ) : null}
        {team.panels.admin ? <AdminBlock /> : null}
        {team.panels.editor ? <EditorBlock /> : null}
        {team.panels.writer && (team.me.writerStatus || team.panels.admin) ? <WriterBlock /> : null}
        {team.panels.illustrator ? <IllustratorBlock /> : null}
      </ScrollView>
    </View>
  );
}

function BlockError({ error }: { error: unknown }) {
  return <Notice tone="danger">{messageOf(error)}</Notice>;
}

type AdminOverview = {
  counts: Record<string, number>;
  queues: { label: string; total: number; target: string }[];
  issueSummaries: { issue: { id: string; number: number; title: string | null }; proposals?: number; [key: string]: unknown }[];
  withoutPenName: { id: string; displayName: string }[];
  promotable: number;
};

function AdminBlock() {
  const query = useView<AdminOverview>("admin.overview");
  if (query.isError && !query.data) return <BlockError error={query.error} />;
  const data = query.data;
  return (
    <Section title="Yönetim">
      {data ? (
        <>
          {data.queues.map((queue) => (
            <Row
              key={queue.label}
              title={queue.label}
              badge={<StatusBadge label={String(queue.total)} tone={queue.total > 0 ? "warn" : "neutral"} />}
              onPress={() => {
                if (queue.target === "admin.reports") router.push("/admin/community?tab=reports");
                else if (queue.target === "admin.applications") router.push("/admin/applications");
                else router.push("/editor/articles?status=ready_for_publishing");
              }}
            />
          ))}
          <Card style={{ gap: space.xs }}>
            <Text style={type.heading}>Ekip</Text>
            <Body muted>
              {`Yazar ${data.counts.writer ?? 0} · Editör ${data.counts.editor ?? 0} · Yönetici ${data.counts.admin ?? 0} · Tasarımcı ${data.counts.illustrator ?? 0} · Okur ${data.counts.user ?? 0}`}
            </Body>
            <Body muted>{`Bugün terfi edilebilecek okur: ${data.promotable}`}</Body>
          </Card>
          {data.withoutPenName.length > 0 ? (
            <Notice tone="warning" title="Mahlası olmayan ekip üyeleri">
              {`Bu hesaplar yazar adı olmadan yayımlanır: ${data.withoutPenName.map((row) => row.displayName).join(", ")}`}
            </Notice>
          ) : null}
        </>
      ) : (
        <Body muted>Yükleniyor…</Body>
      )}
    </Section>
  );
}

type EditorOverview = {
  isAdmin: boolean;
  isMainEditor: boolean;
  areas: string[];
  issues: { id: string; number: number }[];
  selectedIssueId: string | null;
  queues: { status: string; label: string; count: number }[];
  calendar: { id: string; number: number; title: string | null; periods: Periods }[];
};

function EditorBlock() {
  const query = useView<EditorOverview>("editor.overview");
  if (query.isError && !query.data) return <BlockError error={query.error} />;
  const data = query.data;
  const selected = data?.issues.find((issue) => issue.id === data.selectedIssueId);
  return (
    <Section title="Editörlük">
      {data ? (
        <>
          {data.areas.length > 0 ? <Body muted>{`Alanlarınız: ${data.areas.join(" · ")}`}</Body> : null}
          {selected ? <Body muted>{`Sayı ${selected.number} için sayılar`}</Body> : null}
          {data.queues.map((queue) => (
            <Row
              key={queue.status}
              title={queue.label}
              badge={<StatusBadge label={String(queue.count)} tone={queue.count > 0 ? "warn" : "neutral"} />}
              onPress={() => router.push({ pathname: "/editor/articles", params: { status: queue.status, issueId: data.selectedIssueId ?? "" } })}
            />
          ))}
          <Calendar items={data.calendar} />
        </>
      ) : (
        <Body muted>Yükleniyor…</Body>
      )}
    </Section>
  );
}

function Calendar({ items }: { items: { id: string; number: number; title: string | null; periods: Periods }[] }) {
  if (items.length === 0) return null;
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>Takvim</Text>
      {items.map((issue) => (
        <View key={issue.id} style={{ gap: 2 }}>
          <Text style={type.name}>{`Sayı ${issue.number}${issue.title ? ` · ${issue.title}` : ""}`}</Text>
          <Text style={type.meta}>
            {`Konu: ${periodLabel(issue.periods.topic.state)} (${formatDate(issue.periods.topic.opensAt, true)} – ${formatDate(issue.periods.topic.closesAt, true)})`}
          </Text>
          <Text style={type.meta}>
            {`Teslim: ${periodLabel(issue.periods.submission.state)} (${formatDate(issue.periods.submission.opensAt, true)} – ${formatDate(issue.periods.submission.closesAt, true)})`}
          </Text>
        </View>
      ))}
    </Card>
  );
}

type WriterOverview = {
  writerStatus: string | null;
  signsContract: boolean;
  agreement: { currentVersion: number | null; accepted: boolean };
  pendingAnnouncements: { id: string; title: string }[];
  activeIssue: { id: string; number: number; title: string | null; periods: Periods } | null;
  articles: WriterArticleRow[];
  issues: IssueCard[];
  calendar: { id: string; number: number; title: string | null; periods: Periods }[];
};

function WriterBlock() {
  const query = useView<WriterOverview>("writer.overview");
  if (query.isError && !query.data) return <BlockError error={query.error} />;
  const data = query.data;
  return (
    <Section title="Yazarlık">
      {data ? (
        <>
          {data.writerStatus === "suspended" ? <Notice tone="warning">Yazarlığınız askıda: yalnızca duyurular ve sözleşmeniz açık.</Notice> : null}
          {data.signsContract && data.agreement.currentVersion !== null && !data.agreement.accepted ? (
            <Notice tone="warning" title="Sözleşme bekleniyor">
              Yazar sözleşmenizin imzalı kopyası henüz doğrulanmadı.
            </Notice>
          ) : null}
          {data.signsContract ? <Row title="Sözleşmem ve belgelerim" onPress={() => router.push("/writer/agreement")} /> : null}
          {data.issues.map((card) => (
            <Row
              key={card.issue.id}
              title={`Sayı ${card.issue.number}${card.issue.title ? ` · ${card.issue.title}` : ""}`}
              subtitle={card.stageText}
              badge={<StatusBadge status={card.stage} />}
              onPress={() => router.push("/writer/topics")}
            />
          ))}
          {data.activeIssue ? <Text style={type.heading}>{`Sayı ${data.activeIssue.number} yazılarınız`}</Text> : null}
          {data.articles.length === 0 ? <Body muted>Aktif sayıda yazınız yok.</Body> : null}
          {data.articles.map((article) => (
            <Row
              key={article.id}
              title={article.title}
              subtitle={`${article.category ?? "Kategorisiz"} · ${article.wordCount} kelime`}
              badge={<StatusBadge status={article.status} label={statusLabel(article.status)} />}
              onPress={() => router.push(`/writer/article/${article.id}`)}
            />
          ))}
          <Calendar items={data.calendar} />
        </>
      ) : (
        <Body muted>Yükleniyor…</Body>
      )}
    </Section>
  );
}

function IllustratorBlock() {
  return (
    <Section title="Tasarımcılık">
      <Row title="Sözleşme ve belgeler" subtitle="Sözleşme metni, imzalı kopya yükleme, ruhsat formları" onPress={() => router.push("/cizer")} />
      <Row title="Çizimlerim" subtitle="Çizim yükle, ruhsatını onayla, durumunu izle" onPress={() => router.push("/cizer/drawings")} />
    </Section>
  );
}

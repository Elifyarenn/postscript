/**
 * İşlerim: one workspace per duty. A switcher for the duties this person holds,
 * then what is waiting as big numbers, every module of that duty as a tile,
 * and the work list itself. Admin, editor, writer and çizer each get their own.
 */
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { Body, Button } from "@/components/ui";
import { Chips, Row, Section, StatusBadge, ViewScreen, messageOf } from "@/components/kit";
import { DUTY_LABEL, dutiesOf, type Duty } from "@/components/team/contexts";
import { ModuleGrid, PendingStrip, modulesOf } from "@/components/team/workspace";
import type { EditorArticleRow, WriterArticleRow } from "@/components/team/types";
import { useTeam } from "@/lib/session";
import { useView } from "@/lib/team";
import { statusLabel } from "@/lib/labels";
import { colors, fonts, gutter, radius, space } from "@/theme";

export default function MyWork() {
  const team = useTeam();
  const duties = dutiesOf(team);
  const [duty, setDuty] = useState<Duty>(duties[0] ?? "writer");
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      {duties.length > 1 ? <DutySwitch duties={duties} value={duty} onChange={setDuty} /> : null}
      {duty === "admin" ? <AdminWork /> : duty === "editor" ? <EditorWork /> : duty === "writer" ? <WriterWork /> : <IllustratorWork />}
    </View>
  );
}

function DutySwitch({ duties, value, onChange }: { duties: Duty[]; value: Duty; onChange: (duty: Duty) => void }) {
  return (
    <View style={styles.switchBand}>
      <View style={styles.switchTrack} accessibilityRole="tablist">
        {duties.map((duty) => {
          const active = duty === value;
          return (
            <Pressable
              key={duty}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => onChange(duty)}
              style={[styles.switchItem, active && styles.switchItemActive]}
            >
              <Text style={[styles.switchText, active && styles.switchTextActive]}>{DUTY_LABEL[duty]}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The modules of a duty, each group under its own small heading. */
function Modules({ duty, counts }: { duty: Duty; counts?: Record<string, number> }) {
  const team = useTeam();
  return (
    <>
      {modulesOf(team, duty).map(({ group, modules }) => (
        <View key={group} style={{ gap: space.sm }}>
          <Text style={styles.groupLabel}>{group}</Text>
          <ModuleGrid modules={modules} counts={counts} />
        </View>
      ))}
    </>
  );
}

type AdminOverview = { queues: { label: string; total: number; target: string }[] };

function AdminWork() {
  const query = useView<AdminOverview>("admin.overview");
  return (
    <ViewScreen query={query}>
      {(data) => {
        const total = (target: string) => data.queues.find((queue) => queue.target.startsWith(target))?.total ?? 0;
        const counts = { community: total("admin.reports"), applications: total("admin.applications"), publish: total("editor.articles") };
        return (
          <>
            <PendingStrip
              items={[
                { key: "publish", label: "Yayın onayı", count: counts.publish, onPress: () => router.push("/editor/articles?status=ready_for_publishing") },
                { key: "applications", label: "Başvuru", count: counts.applications, onPress: () => router.push("/admin/applications") },
                { key: "community", label: "İçerik bildirimi", count: counts.community, onPress: () => router.push("/admin/community?tab=reports") },
              ]}
            />
            <Modules duty="admin" counts={counts} />
            <QueueList title="Yayın masası" statuses={["ready_for_publishing", "pending_admin_approval", "scheduled"]} />
          </>
        );
      }}
    </ViewScreen>
  );
}

type EditorOverview = { queues: { status: string; label: string; count: number }[]; selectedIssueId: string | null };

function EditorWork() {
  const team = useTeam();
  const query = useView<EditorOverview>("editor.overview");
  const statuses = team.me.isMainEditor ? ["in_review", "pending_admin_approval", "revision_requested"] : ["in_review", "revision_requested"];
  return (
    <ViewScreen query={query}>
      {(data) => {
        const waiting = data.queues.reduce((sum, queue) => sum + (queue.status === "revision_requested" ? 0 : queue.count), 0);
        return (
          <>
            <PendingStrip
              items={data.queues.slice(0, 3).map((queue) => ({
                key: queue.status,
                label: STATUS_SHORT[queue.status] ?? queue.label,
                count: queue.count,
                onPress: () => router.push({ pathname: "/editor/articles", params: { status: queue.status, issueId: data.selectedIssueId ?? "" } }),
              }))}
            />
            <Modules duty="editor" counts={{ articles: waiting }} />
            <QueueList title="İnceleme masası" statuses={statuses} />
          </>
        );
      }}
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

const PREVIEW = 6;

/** The first rows of a status queue, with the full filtered list one tap away. */
function QueueList({ title, statuses }: { title: string; statuses: string[] }) {
  const [status, setStatus] = useState<string>(statuses[0]!);
  const query = useView<{ articles: EditorArticleRow[]; statusCounts: Record<string, number> }>("editor.articles", { status });
  const rows = query.data?.articles ?? [];
  return (
    <Section title={title}>
      <Chips
        options={statuses.map((value) => ({ value, label: STATUS_SHORT[value] ?? value, count: query.data?.statusCounts[value] }))}
        value={status}
        onChange={(next) => next && setStatus(next)}
      />
      {query.isPending ? <Body muted>Yükleniyor…</Body> : null}
      {query.isError && !query.data ? <Body muted>{messageOf(query.error)}</Body> : null}
      {query.data && rows.length === 0 ? <Body muted>Bu kuyrukta yazı yok.</Body> : null}
      {rows.slice(0, PREVIEW).map((article) => (
        <Row
          key={article.id}
          title={article.title}
          subtitle={`${article.authorPenName ?? article.authorName ?? "Yazar yok"} · ${article.category ?? "Kategorisiz"}`}
          badge={<StatusBadge status={article.status} />}
          onPress={() => router.push(`/editor/article/${article.id}`)}
        />
      ))}
      <Button
        label={rows.length > PREVIEW ? `Tümünü gör (${rows.length})` : "Tüm yazılar ve filtreler"}
        variant="secondary"
        onPress={() => router.push({ pathname: "/editor/articles", params: { status } })}
      />
    </Section>
  );
}

type WriterOverview = { activeIssue: { number: number } | null; articles: WriterArticleRow[] };

function WriterWork() {
  const query = useView<WriterOverview>("writer.overview");
  return (
    <ViewScreen query={query}>
      {(data) => {
        const count = (statuses: string[]) => data.articles.filter((article) => statuses.includes(article.status)).length;
        const notes = data.articles.reduce((sum, article) => sum + (article.openComments ?? 0), 0);
        return (
          <>
            <PendingStrip
              items={[
                { key: "draft", label: "Taslak", count: count(["draft"]), onPress: () => router.push("/writer/articles") },
                { key: "revision", label: "Revizyon", count: count(["revision_requested"]), onPress: () => router.push("/writer/articles") },
                { key: "notes", label: "Açık not", count: notes, onPress: () => router.push("/writer/articles") },
              ]}
            />
            <Modules duty="writer" counts={{ articles: count(["revision_requested"]) }} />
            <Section title={data.activeIssue ? `Sayı ${data.activeIssue.number} yazılarım` : "Yazılarım"}>
              {data.articles.length === 0 ? <Body muted>Aktif sayıda yazınız yok.</Body> : null}
              {data.articles.map((article) => (
                <Row
                  key={article.id}
                  title={article.title}
                  subtitle={`${article.category ?? "Kategorisiz"} · ${article.wordCount} kelime${article.openComments ? ` · ${article.openComments} açık not` : ""}`}
                  badge={<StatusBadge status={article.status} label={statusLabel(article.status)} />}
                  onPress={() => router.push(`/writer/article/${article.id}`)}
                />
              ))}
            </Section>
          </>
        );
      }}
    </ViewScreen>
  );
}

function IllustratorWork() {
  const query = useView<{ items: { id: string; title: string; issueNumber: number | null; areaName: string | null }[] }>("cizer.drawings");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          <Modules duty="illustrator" />
          <Section title="Son çizimlerim">
            {data.items.length === 0 ? <Body muted>Henüz çizim yüklemediniz.</Body> : null}
            {data.items.slice(0, PREVIEW).map((item) => (
              <Row
                key={item.id}
                title={item.title}
                subtitle={`${item.issueNumber ? `Sayı ${item.issueNumber} · ` : ""}${item.areaName ?? "Alan atanmadı"}`}
                onPress={() => router.push("/cizer/drawings")}
              />
            ))}
          </Section>
        </>
      )}
    </ViewScreen>
  );
}

const styles = StyleSheet.create({
  switchBand: { backgroundColor: colors.night, paddingHorizontal: gutter, paddingBottom: space.md },
  switchTrack: { flexDirection: "row", backgroundColor: colors.strip, borderRadius: radius.pill, padding: 3 },
  switchItem: { flex: 1, minHeight: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  switchItemActive: { backgroundColor: colors.paper },
  switchText: { fontFamily: fonts.bodySemi, fontSize: 14, color: "rgba(222, 210, 199, 0.7)" },
  switchTextActive: { color: colors.ink },
  groupLabel: { fontFamily: fonts.display, fontSize: 12, letterSpacing: 1.6, textTransform: "uppercase", color: colors.rule },
});

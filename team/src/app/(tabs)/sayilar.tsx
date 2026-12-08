/**
 * Sayılar: the issues as the chosen duty sees them. A writer sees windows and
 * topics, a main editor the topic decisions, an admin the issue planning.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Body } from "@/components/ui";
import { Chips, Row, StatusBadge, ViewScreen } from "@/components/kit";
import { useTeam } from "@/lib/session";
import { useView } from "@/lib/team";
import { periodLabel } from "@/lib/labels";
import type { IssueCard, Periods } from "@/components/team/types";
import { gutter, space } from "@/theme";

type Mode = "writer" | "topics" | "admin";

export default function Issues() {
  const team = useTeam();
  const modes: { value: Mode; label: string }[] = [
    ...(team.can.manageIssues ? [{ value: "admin" as const, label: "Sayı planlama" }] : []),
    ...(team.can.reviewTopics ? [{ value: "topics" as const, label: "Konu kararları" }] : []),
    ...(team.can.proposeTopics ? [{ value: "writer" as const, label: "Konularım" }] : []),
  ];
  const [mode, setMode] = useState<Mode | null>(modes[0]?.value ?? null);
  return (
    <View style={{ flex: 1 }}>
      {modes.length > 1 ? (
        <View style={{ paddingHorizontal: gutter, paddingTop: space.md }}>
          <Chips options={modes} value={mode} onChange={(next) => next && setMode(next)} />
        </View>
      ) : null}
      {mode === "admin" ? <AdminIssues /> : mode === "topics" ? <TopicIssues /> : mode === "writer" ? <WriterIssues /> : <Calendar />}
    </View>
  );
}

function WriterIssues() {
  const query = useView<{ running: IssueCard[]; past: IssueCard[] }>("writer.topics");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          {[...data.running, ...data.past].map((card) => (
            <Row
              key={card.issue.id}
              title={`Sayı ${card.issue.number}${card.issue.title ? ` · ${card.issue.title}` : ""}`}
              subtitle={card.stageText}
              meta={`Konu: ${periodLabel(card.periods.topic.state)} · Teslim: ${periodLabel(card.periods.submission.state)}`}
              badge={<StatusBadge status={card.stage} />}
              onPress={() => router.push("/writer/topics")}
            />
          ))}
          {data.running.length + data.past.length === 0 ? <Body muted>Size açık bir sayı yok.</Body> : null}
        </>
      )}
    </ViewScreen>
  );
}

function TopicIssues() {
  const query = useView<{ issues: { id: string; number: number; title: string | null; status: string }[] }>("editor.topics");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          {data.issues.map((issue) => (
            <Row
              key={issue.id}
              title={`Sayı ${issue.number}${issue.title ? ` · ${issue.title}` : ""}`}
              badge={<StatusBadge status={issue.status} />}
              onPress={() => router.push({ pathname: "/editor/topics", params: { sayi: String(issue.number) } })}
            />
          ))}
        </>
      )}
    </ViewScreen>
  );
}

function AdminIssues() {
  const query = useView<{ issues: { id: string; number: number; title: string | null; status: string; periods: Periods; articles: unknown[] }[]; activeIssueId: string | null }>("admin.issues");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          <Row title="Sayıları yönet" subtitle="Yeni sayı, tarihler, yayın, e-posta" onPress={() => router.push("/admin/issues")} />
          {data.issues.map((issue) => (
            <Row
              key={issue.id}
              title={`Sayı ${issue.number}${issue.title ? ` · ${issue.title}` : ""}${issue.id === data.activeIssueId ? " · aktif" : ""}`}
              subtitle={`${issue.articles.length} yazı · Konu: ${periodLabel(issue.periods.topic.state)} · Teslim: ${periodLabel(issue.periods.submission.state)}`}
              badge={<StatusBadge status={issue.status} />}
              onPress={() => router.push(`/admin/issue/${issue.id}`)}
            />
          ))}
        </>
      )}
    </ViewScreen>
  );
}

function Calendar() {
  const query = useView<{ calendar: { id: string; number: number; title: string | null; periods: Periods }[] }>("editor.overview");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          {data.calendar.length === 0 ? <Body muted>Süreci devam eden sayı yok.</Body> : null}
          {data.calendar.map((issue) => (
            <Row key={issue.id} title={`Sayı ${issue.number}${issue.title ? ` · ${issue.title}` : ""}`} subtitle={`Konu: ${periodLabel(issue.periods.topic.state)} · Teslim: ${periodLabel(issue.periods.submission.state)}`} />
          ))}
        </>
      )}
    </ViewScreen>
  );
}

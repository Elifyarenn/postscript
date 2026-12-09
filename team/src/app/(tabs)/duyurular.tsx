/**
 * Duyurular: announcements for this account; opening the list marks them read
 * (§9.2). A mandatory one is acknowledged here, and until then the writer's
 * inner pages stay closed. Admins also reach the management screen. An editor
 * who is not a writer sees every announcement, read-only, as on
 * /editor/announcements; writing one stays the admin's (D-413).
 */
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Body, Card, Notice } from "@/components/ui";
import { ActionButton, Row, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useSession, useTeam } from "@/lib/session";
import { useView } from "@/lib/team";
import type { Announcement } from "@/components/team/types";
import { space, type } from "@/theme";

export default function Announcements() {
  const team = useTeam();
  const { refreshTeam } = useSession();
  const query = useView<{ announcements: Announcement[] }>("writer.announcements", {}, { enabled: team.panels.writer });
  if (!team.panels.writer && team.panels.editor) return <EditorAnnouncements />;
  if (!team.panels.writer) {
    return (
      <View style={{ padding: 16, gap: space.md }}>
        <Body muted>Duyurular ekip panelinin yazar tarafında yayımlanır.</Body>
        {team.can.manageAnnouncements ? <Row title="Duyuruları yönet" onPress={() => router.push("/admin/announcements")} /> : null}
      </View>
    );
  }
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          {team.can.manageAnnouncements ? <Row title="Duyuruları yönet" subtitle="Yeni duyuru, yayın, okunma raporu" onPress={() => router.push("/admin/announcements")} /> : null}
          {data.announcements.length === 0 ? <Body muted>Duyuru yok.</Body> : null}
          {data.announcements.map((item) => {
            const waiting = item.requiresAcknowledgement && !item.acknowledgedAt;
            return (
              <Card key={item.id} style={{ gap: space.sm }}>
                <Text style={type.heading}>{item.title}</Text>
                <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
                  {item.severity ? <StatusBadge status={item.severity} tone={item.severity === "critical" ? "bad" : item.severity === "important" ? "warn" : "neutral"} /> : null}
                  {item.requiresAcknowledgement ? <StatusBadge label={waiting ? "Onay bekliyor" : "Onaylandı"} tone={waiting ? "warn" : "good"} /> : null}
                </View>
                <Text style={type.meta}>{formatDate(item.publishedAt, true)}</Text>
                <Text selectable style={type.body}>{item.bodyMarkdown}</Text>
                {waiting ? (
                  <>
                    <Notice tone="warning">Bu duyuruyu okuyup onaylamanız gerekiyor.</Notice>
                    <ActionButton action="writer.acknowledgeAnnouncement" fields={{ announcementId: item.id }} label="Okudum, onaylıyorum" variant="primary" onDone={() => void refreshTeam()} />
                  </>
                ) : null}
              </Card>
            );
          })}
        </>
      )}
    </ViewScreen>
  );
}

type EditorAnnouncement = { id: string; title: string; bodyMarkdown: string; publishedAt: string | null; createdAt: string; severity?: string | null };

function EditorAnnouncements() {
  const query = useView<{ announcements: EditorAnnouncement[]; canManage: boolean }>("editor.announcements");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          {data.canManage ? <Row title="Duyuruları yönet" subtitle="Yeni duyuru, yayın, okunma raporu" onPress={() => router.push("/admin/announcements")} /> : null}
          {data.announcements.length === 0 ? <Body muted>Duyuru yok.</Body> : null}
          {data.announcements.map((item) => (
            <Card key={item.id} style={{ gap: space.sm }}>
              <Text style={type.heading}>{item.title}</Text>
              <StatusBadge label={item.publishedAt ? "Yayında" : "Taslak"} tone={item.publishedAt ? "good" : "neutral"} />
              <Text style={type.meta}>{formatDate(item.publishedAt ?? item.createdAt, true)}</Text>
              <Text selectable style={type.body}>{item.bodyMarkdown}</Text>
            </Card>
          ))}
        </>
      )}
    </ViewScreen>
  );
}

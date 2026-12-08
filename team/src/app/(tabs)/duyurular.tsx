/**
 * Duyurular: announcements for this account; opening the list marks them read
 * (§9.2). A mandatory one is acknowledged here, and until then the writer's
 * inner pages stay closed. Admins also reach the management screen.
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
  if (!team.panels.writer) {
    return (
      <View style={{ padding: 16, gap: space.md }}>
        <Body muted>Duyurular ekip panelinin yazar tarafında yayımlanır.</Body>
        {team.panels.admin ? <Row title="Duyuruları yönet" onPress={() => router.push("/admin/announcements")} /> : null}
      </View>
    );
  }
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          {team.panels.admin ? <Row title="Duyuruları yönet" subtitle="Yeni duyuru, yayın, okunma raporu" onPress={() => router.push("/admin/announcements")} /> : null}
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

/**
 * One report (F2): what was reported (the snapshot taken at report time),
 * why, who owns it, and remove/dismiss with an optional note. The service
 * records who decided, when and what; both decisions ask for confirmation.
 */
import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import { REPORT_TARGET_LABELS } from "@/api/community-types";
import { Body, Button, Caps, Card, Empty, ErrorState, Loading, Notice, Page, TextField } from "@/components/ui";
import { go } from "@/components/community/hooks";
import { STATUS_LABELS, categoryLabel, useReports, type QueueState } from "@/components/community/moderation";
import { useSession } from "@/lib/session";
import { fullDate } from "@/lib/time";
import { colors, fonts, space } from "@/theme";

export default function ReportDetail() {
  const { id, state: rawState } = useLocalSearchParams<{ id: string; state?: string }>();
  const state: QueueState = rawState === "closed" ? "closed" : "open";
  const { me } = useSession();
  const client = useQueryClient();
  const query = useReports(state, !!me?.canModerate);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (me && !me.canModerate) return <Empty title="Erişim yok" body="Bu bölüm yalnızca topluluk moderatörlerine açıktır." />;
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const report = query.data.reports.find((item) => item.id === id);
  if (!report) return <Empty title="Bildirim bulunamadı" body="Başka bir moderatör sonuçlandırmış olabilir." action={{ label: "Listeye dön", onPress: () => router.back() }} />;

  function decide(decision: "remove" | "dismiss") {
    Alert.alert(
      decision === "remove" ? "İçerik kaldırılsın mı?" : "Bildirim reddedilsin mi?",
      decision === "remove" ? "İçerik kaldırılacak; aynı içeriğe ait açık bildirimler de kapanır." : "İçerik yerinde kalır, bildirim kapanır.",
      [
        { text: "Vazgeç", style: "cancel" },
        {
          text: decision === "remove" ? "Kaldır" : "Reddet",
          style: decision === "remove" ? "destructive" : "default",
          onPress: async () => {
            setBusy(true);
            try {
              await api(`/moderation/reports/${report!.id}`, { method: "POST", body: { decision, note: note.trim() || null } });
              void client.invalidateQueries({ queryKey: ["moderation"] });
              if (decision === "remove") void client.invalidateQueries({ predicate: (q) => ["feed", "post", "community", "profile-posts", "explore"].includes(String(q.queryKey[0])) });
              router.back();
            } catch (error) {
              Alert.alert("Karar kaydedilemedi", errorMessage(error));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );
  }

  return (
    <Page>
      <Stack.Screen options={{ title: "Bildirim" }} />
      <View style={{ gap: 4 }}>
        <Caps>{REPORT_TARGET_LABELS[report.targetType] ?? report.targetType}</Caps>
        <Text style={styles.category}>{categoryLabel(report.category)}</Text>
        <Body muted>{fullDate(report.createdAt)}</Body>
      </View>
      {report.status === "open" ? (
        <Notice tone={report.clock.state === "overdue" ? "danger" : report.clock.state === "urgent" ? "warning" : "info"} title="Yanıt süresi">
          {report.clock.label}
        </Notice>
      ) : (
        <Notice tone="info" title={STATUS_LABELS[report.status]}>
          {`${fullDate(report.resolvedAt)}${report.resolutionNote ? ` · ${report.resolutionNote}` : ""}`}
        </Notice>
      )}
      <Card>
        <Caps>Bildirilen içerik (bildirim anındaki hâli)</Caps>
        <Text style={styles.snapshot} selectable>
          {report.snapshot}
        </Text>
        {report.targetType === "post" ? <Button compact variant="ghost" label="Gönderiye git" onPress={() => go(`/post/${report.targetId}`)} /> : null}
      </Card>
      {report.reason ? (
        <Card>
          <Caps>Bildirenin açıklaması</Caps>
          <Body>{report.reason}</Body>
        </Card>
      ) : null}
      <Card>
        <Caps>Kişiler</Caps>
        <Body>İçerik sahibi: {report.ownerUsername ? `@${report.ownerUsername}` : "—"}</Body>
        <Body>Bildiren: {report.reporterUsername ? `@${report.reporterUsername}` : "—"}</Body>
        {report.ownerUsername ? <Button compact variant="ghost" label="İçerik sahibinin profili" onPress={() => go(`/u/${report.ownerUsername}`)} /> : null}
      </Card>
      {report.status === "open" ? (
        <View style={{ gap: space.md }}>
          <TextField label="Not (isteğe bağlı)" value={note} onChangeText={setNote} multiline maxLength={1000} style={{ minHeight: 80, textAlignVertical: "top" }} />
          <Button label="İçeriği kaldır" variant="danger" loading={busy} onPress={() => decide("remove")} />
          <Button label="Bildirimi reddet" variant="secondary" disabled={busy} onPress={() => decide("dismiss")} />
        </View>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  category: { fontFamily: fonts.display, fontSize: 22, color: colors.ink },
  snapshot: { fontFamily: fonts.body, fontSize: 16, lineHeight: 23, color: colors.ink },
});

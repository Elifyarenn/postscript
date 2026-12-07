/**
 * The community report queue (F2), for those the server lets moderate. The
 * screen is hidden from others, but the server's 403 is what actually keeps
 * them out. Open reports come oldest first with their 24-hour clock (5651 m. 9).
 */
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import type { ModerationReport } from "@/api/community-types";
import { REPORT_TARGET_LABELS } from "@/api/community-types";
import { Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { go } from "@/components/community/hooks";
import { STATUS_LABELS, categoryLabel, useReports, type QueueState } from "@/components/community/moderation";
import { Segmented, SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { fullDate, relativeTime } from "@/lib/time";
import { colors, fonts, space } from "@/theme";

export default function ModerationQueue() {
  const { signedIn, me } = useSession();
  const [state, setState] = useState<QueueState>("open");
  const allowed = !!me?.canModerate;
  const query = useReports(state, signedIn && allowed);

  if (!signedIn) {
    return <SignInGate title="Giriş gerekli" body="Moderasyon için giriş yapın." returnTo="/moderation" />;
  }
  if (me && !allowed) {
    return (
      <>
        <Stack.Screen options={{ title: "Moderasyon" }} />
        <Empty title="Erişim yok" body="Bu bölüm yalnızca topluluk moderatörlerine açıktır." />
      </>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: "Moderasyon" }} />
      <OfflineBanner stale={!!query.data} />
      <Segmented
        value={state}
        onChange={setState}
        options={[
          { value: "open", label: "Açık" },
          { value: "closed", label: "Sonuçlanan" },
        ]}
      />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <FlatList
          data={query.data.reports}
          keyExtractor={(report) => report.id}
          renderItem={({ item }) => <ReportRow report={item} state={state} />}
          ListEmptyComponent={<Empty title={state === "open" ? "Açık bildirim yok" : "Sonuçlanan bildirim yok"} />}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
          contentContainerStyle={{ flexGrow: 1 }}
        />
      )}
    </View>
  );
}

function ReportRow({ report, state }: { report: ModerationReport; state: QueueState }) {
  const clockColor = report.clock.state === "overdue" ? colors.danger : report.clock.state === "urgent" ? colors.warning : colors.muted;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${REPORT_TARGET_LABELS[report.targetType] ?? report.targetType}, ${categoryLabel(report.category)}, ${fullDate(report.createdAt)}`}
      onPress={() => go(`/moderation/${report.id}?state=${state}`)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
    >
      <View style={styles.head}>
        <Text style={styles.kind}>{REPORT_TARGET_LABELS[report.targetType] ?? report.targetType}</Text>
        <Text style={styles.category}>{categoryLabel(report.category)}</Text>
      </View>
      <Text style={styles.snapshot} numberOfLines={3}>
        {report.snapshot}
      </Text>
      <Text style={[styles.meta, report.status === "open" && { color: clockColor }]}>
        {report.status === "open" ? report.clock.label : `${STATUS_LABELS[report.status]} · ${relativeTime(report.resolvedAt)}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { padding: space.lg, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  head: { flexDirection: "row", gap: space.sm, alignItems: "center", flexWrap: "wrap" },
  kind: { fontFamily: fonts.display, fontSize: 13, letterSpacing: 1.2, textTransform: "uppercase", color: colors.rule },
  category: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  snapshot: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});

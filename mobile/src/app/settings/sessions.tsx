/**
 * F4. Open sessions: device, a partial address and the last activity, shown
 * only to the owner. Ending this phone's own session is the sign-out button.
 */
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import type { SessionItem } from "@/api/types";
import { Body, Button, Card, Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { deviceLabel } from "@/components/account/device-label";
import { useSession } from "@/lib/session";
import { fullDate, relativeTime } from "@/lib/time";
import { colors, fonts, space } from "@/theme";

const KEY = ["me", "sessions"] as const;

export default function SessionsScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Açık oturumlar" }} />
      <OfflineBanner />
      <SignedInGate>{() => <Sessions />}</SignedInGate>
    </>
  );
}

function Sessions() {
  const queryClient = useQueryClient();
  const { signOut } = useSession();
  const query = useQuery({ queryKey: KEY, queryFn: async () => (await api<{ sessions: SessionItem[] }>("/me/sessions")).sessions });
  const revoke = useMutation({
    mutationFn: (id: string) => api(`/me/sessions/${id}`, { method: "DELETE" }),
    onSuccess: (_data, id) => queryClient.setQueryData<SessionItem[]>(KEY, (rows) => rows?.filter((row) => row.id !== id)),
    onError: (error) => Alert.alert("Oturum kapatılamadı", errorMessage(error)),
  });
  const revokeOthers = useMutation({
    mutationFn: () => api("/me/sessions", { method: "POST" }),
    onSuccess: () => queryClient.setQueryData<SessionItem[]>(KEY, (rows) => rows?.filter((row) => row.current)),
    onError: (error) => Alert.alert("Oturumlar kapatılamadı", errorMessage(error)),
  });

  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const others = query.data.filter((row) => !row.current).length;

  return (
    <FlatList
      data={query.data}
      keyExtractor={(item) => item.id}
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: space.lg, gap: space.md }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
      ListEmptyComponent={<Empty title="Açık oturum yok" />}
      ListHeaderComponent={
        others > 0 ? (
          <Button
            label="Diğer tüm oturumları kapat"
            variant="secondary"
            loading={revokeOthers.isPending}
            onPress={() =>
              Alert.alert("Diğer oturumlar kapatılsın mı?", "Bu telefon dışındaki tüm cihazlarda çıkış yapılır.", [
                { text: "Vazgeç", style: "cancel" },
                { text: "Kapat", style: "destructive", onPress: () => revokeOthers.mutate() },
              ])
            }
          />
        ) : undefined
      }
      renderItem={({ item }) => (
        <Card>
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink }}>
            {deviceLabel(item.userAgent)}
            {item.current ? "  · bu cihaz" : ""}
          </Text>
          <Text accessibilityLabel={`Son etkinlik ${fullDate(item.lastSeenAt)}`} style={{ fontFamily: fonts.body, fontSize: 13, color: colors.muted }}>
            {`Son etkinlik: ${relativeTime(item.lastSeenAt)}${item.ipHint ? ` · ${item.ipHint}` : ""}`}
          </Text>
          <Body muted>{`Açılış: ${fullDate(item.createdAt)}`}</Body>
          <View style={{ alignItems: "flex-start" }}>
            {item.current ? (
              <Button compact variant="ghost" label="Bu cihazda çıkış yap" onPress={() => void signOut()} />
            ) : (
              <Button
                compact
                variant="secondary"
                label="Oturumu kapat"
                accessibilityLabel={`${deviceLabel(item.userAgent)} oturumunu kapat`}
                loading={revoke.isPending && revoke.variables === item.id}
                disabled={revoke.isPending}
                onPress={() => revoke.mutate(item.id)}
              />
            )}
          </View>
        </Card>
      )}
    />
  );
}

/** F3. Blocked accounts, each with an unblock that is confirmed first. */
import { Alert, FlatList, RefreshControl, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import { Avatar, Button, Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { dayDate } from "@/lib/time";
import { colors, fonts, space } from "@/theme";

type Blocked = { username: string; blockedAt: string };
const KEY = ["me", "blocked"] as const;

export default function BlockedScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Engellenen hesaplar" }} />
      <OfflineBanner />
      <SignedInGate>{() => <BlockedList />}</SignedInGate>
    </>
  );
}

function BlockedList() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: async () => (await api<{ members: Blocked[] }>("/me/blocked")).members });
  const unblock = useMutation({
    mutationFn: (username: string) => api(`/members/${encodeURIComponent(username)}/block`, { method: "DELETE" }),
    onSuccess: (_data, username) => {
      queryClient.setQueryData<Blocked[]>(KEY, (rows) => rows?.filter((row) => row.username !== username));
      void queryClient.invalidateQueries({ queryKey: ["member", username] });
    },
    onError: (error) => Alert.alert("Engel kaldırılamadı", errorMessage(error)),
  });

  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;

  return (
    <FlatList
      data={query.data}
      keyExtractor={(item) => item.username}
      style={{ backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: space.lg, gap: space.sm, flexGrow: 1 }}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
      ListEmptyComponent={<Empty title="Engellenen hesap yok" body="Bir üyeyi profilindeki menüden engelleyebilirsiniz." />}
      renderItem={({ item }) => (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm }}>
          <Avatar username={item.username} url={null} size={40} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink }}>@{item.username}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.muted }}>{`${dayDate(item.blockedAt)} tarihinde engellendi`}</Text>
          </View>
          <Button
            compact
            variant="secondary"
            label="Engeli kaldır"
            accessibilityLabel={`@${item.username} engelini kaldır`}
            loading={unblock.isPending && unblock.variables === item.username}
            disabled={unblock.isPending}
            onPress={() =>
              Alert.alert("Engeli kaldır", `@${item.username} yeniden size yazabilir ve profilinizi görebilir.`, [
                { text: "Vazgeç", style: "cancel" },
                { text: "Engeli kaldır", onPress: () => unblock.mutate(item.username) },
              ])
            }
          />
        </View>
      )}
    />
  );
}

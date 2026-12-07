/**
 * Followers / following of a member (D1). The server applies blocks; the
 * search narrows the loaded list on the phone, since the list is not paged.
 */
import { useState } from "react";
import { FlatList, RefreshControl, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { MembersResponse } from "@/api/community-types";
import { Empty, ErrorState, Loading, OfflineBanner, TextField } from "@/components/ui";
import { useSession } from "@/lib/session";
import { colors, space } from "@/theme";
import { MemberRow, SignInGate } from "./widgets";

export function MemberGraph({ username, kind }: { username: string; kind: "followers" | "following" }) {
  const { signedIn } = useSession();
  const [filter, setFilter] = useState("");
  const title = kind === "followers" ? "Takipçiler" : "Takip edilenler";
  const query = useQuery({
    queryKey: ["graph", username, kind],
    queryFn: () => api<MembersResponse>(`/members/${encodeURIComponent(username)}/${kind}`),
    enabled: signedIn,
  });

  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title }} />
        <SignInGate title="Üyelere açık" body="Bu listeyi görmek için giriş yapın." returnTo={`/u/${username}`} />
      </>
    );
  }

  const needle = filter.trim().toLowerCase();
  const members = (query.data?.members ?? []).filter((member) => !needle || member.username.includes(needle));
  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: `${title} · @${username}` }} />
      <OfflineBanner stale={!!query.data} />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <FlatList
          data={members}
          keyExtractor={(member) => member.username}
          renderItem={({ item }) => <MemberRow member={item} />}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            query.data.members.length > 8 ? (
              <View style={{ padding: space.lg }}>
                <TextField label="Listede ara" value={filter} onChangeText={setFilter} autoCapitalize="none" autoCorrect={false} />
              </View>
            ) : undefined
          }
          ListEmptyComponent={<Empty title={needle ? "Eşleşen üye yok" : kind === "followers" ? "Henüz takipçi yok" : "Henüz kimse takip edilmiyor"} />}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
          contentContainerStyle={{ flexGrow: 1 }}
        />
      )}
    </View>
  );
}

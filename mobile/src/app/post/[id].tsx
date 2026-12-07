/**
 * A post with what it answers and its replies (B4). A removed or hidden post
 * answers 404 and gets a calm not-found state, not a broken screen.
 */
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { Thread } from "@/api/types";
import { Button, Caps, Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { go } from "@/components/community/hooks";
import { PostCard } from "@/components/community/post-card";
import { SignInGate } from "@/components/community/widgets";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useSession } from "@/lib/session";
import { colors, space } from "@/theme";

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { signedIn } = useSession();
  const requireAuth = useRequireAuth();
  const query = useQuery({
    queryKey: ["post", id],
    queryFn: () => api<Thread>(`/posts/${id}`),
    enabled: signedIn && !!id,
  });

  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: "Gönderi" }} />
        <SignInGate title="Gönderiler üyelere açık" body="Bu gönderiyi görmek için giriş yapın." returnTo={`/post/${id}`} />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "Gönderi" }} />
      <OfflineBanner stale={!!query.data} />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <FlatList
          data={query.data.replies}
          keyExtractor={(post) => post.id}
          renderItem={({ item }) => <PostCard post={item} />}
          ListHeaderComponent={
            <View>
              {query.data.parent ? (
                <View style={styles.parent}>
                  <PostCard post={query.data.parent} />
                </View>
              ) : null}
              <PostCard post={query.data.post} linked={false} onRemoved={() => router.back()} />
              <View style={styles.replyBar}>
                <Caps>{query.data.post.replyCount} yanıt</Caps>
                <Button compact label="Yanıtla" onPress={() => requireAuth(`/post/${id}`) && go(`/compose?replyTo=${id}`)} />
              </View>
            </View>
          }
          ListEmptyComponent={<Empty title="Henüz yanıt yok" body="İlk yanıtı siz yazın." />}
          refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />}
          contentContainerStyle={{ paddingBottom: space.xxl }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  parent: { opacity: 0.85, borderLeftWidth: 3, borderLeftColor: colors.line },
  replyBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    backgroundColor: colors.surface,
  },
});

/**
 * Saved items (D3), articles and posts kept apart: a bookmark points at
 * exactly one of them. Unsaving a post takes it off the list at once (the
 * toggle is optimistic); an article is unsaved from its own page.
 */
import { useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { Post } from "@/api/types";
import type { BookmarkedArticle } from "@/api/community-types";
import { Body, Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { go } from "@/components/community/hooks";
import { PostCard } from "@/components/community/post-card";
import { Segmented, SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { dayDate } from "@/lib/time";
import { colors, fonts, space } from "@/theme";

type Saved = { articles: BookmarkedArticle[]; posts: Post[] };

export default function BookmarksScreen() {
  const { signedIn } = useSession();
  const [segment, setSegment] = useState<"articles" | "posts">("articles");
  const query = useQuery({ queryKey: ["bookmarks"], queryFn: () => api<Saved>("/me/bookmarks"), enabled: signedIn });

  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: "Kaydedilenler" }} />
        <SignInGate title="Kaydedilenler üyelere açık" body="Kaydettiğiniz yazı ve gönderileri görmek için giriş yapın." returnTo="/bookmarks" />
      </>
    );
  }

  const refresh = <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} tintColor={colors.wine} />;
  // Unsaved posts stay in the cache with viewerBookmarked=false until the refetch; hide them now
  const posts = (query.data?.posts ?? []).filter((post) => post.viewerBookmarked);

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: "Kaydedilenler" }} />
      <OfflineBanner stale={!!query.data} />
      <Segmented
        value={segment}
        onChange={setSegment}
        options={[
          { value: "articles", label: "Yazılar" },
          { value: "posts", label: "Gönderiler" },
        ]}
      />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : segment === "articles" ? (
        <FlatList
          data={query.data.articles}
          keyExtractor={(article) => article.articleId}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={item.title}
              onPress={() => go(`/article/${item.slug}`)}
              style={({ pressed }) => [styles.article, pressed && { backgroundColor: colors.surface }]}
            >
              <Text style={styles.title}>{item.title}</Text>
              {item.summary ? <Body muted numberOfLines={2}>{item.summary}</Body> : null}
              <Text style={styles.meta}>Kaydedildi: {dayDate(item.savedAt)}</Text>
            </Pressable>
          )}
          ListEmptyComponent={<Empty title="Kayıtlı yazı yok" body="Dergide beğendiğiniz yazıları kaydedebilirsiniz." action={{ label: "Dergiye git", onPress: () => go("/dergi") }} />}
          refreshControl={refresh}
          contentContainerStyle={{ flexGrow: 1 }}
        />
      ) : (
        <FlatList
          data={posts}
          keyExtractor={(post) => post.id}
          renderItem={({ item }) => <PostCard post={item} />}
          ListEmptyComponent={<Empty title="Kayıtlı gönderi yok" body="Toplulukta kaydettiğiniz gönderiler burada durur." action={{ label: "Keşfet’e git", onPress: () => go("/kesfet") }} />}
          refreshControl={refresh}
          contentContainerStyle={{ flexGrow: 1 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  article: { paddingHorizontal: space.lg, paddingVertical: space.md, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, minHeight: 56 },
  title: { fontFamily: fonts.display, fontSize: 19, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 12, color: colors.muted },
});

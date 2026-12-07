/**
 * A community (B3): its description, membership and posts. Non-members read
 * but the composer appears only for members, as the service decides; an
 * archived community says it is closed instead of showing an empty list.
 * A category's community also has a "Dergi Yazıları" tab (D-405).
 */
import { useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { Community, Post, ProfileArticle } from "@/api/types";
import { Body, Button, Empty, ErrorState, Loading, Notice } from "@/components/ui";
import { MagazineArticleRow } from "@/components/community/magazine-article-row";
import { useMembership } from "@/components/community/community-row";
import { ComposeButton } from "@/components/community/compose-button";
import { PostList } from "@/components/community/post-list";
import { Segmented, SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, fonts, space } from "@/theme";

type CommunityPage = { community: Community; isCategory: boolean; posts: Post[]; nextCursor: string | null };
type Section = "posts" | "articles";

export default function CommunityScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { signedIn } = useSession();
  const toggle = useMembership();
  const query = useInfiniteQuery({
    queryKey: ["community", slug],
    queryFn: ({ pageParam }) => api<CommunityPage>(`/communities/${encodeURIComponent(slug ?? "")}`, { query: { before: pageParam } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: signedIn && !!slug,
  });
  const [section, setSection] = useState<Section>("posts");
  const isCategory = query.data?.pages[0]?.isCategory ?? false;
  const articles = useQuery({
    queryKey: ["community-articles", slug],
    queryFn: async () => (await api<{ articles: ProfileArticle[] }>(`/communities/${encodeURIComponent(slug ?? "")}/articles`)).articles,
    enabled: signedIn && !!slug && isCategory && section === "articles",
  });

  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: "Topluluk" }} />
        <SignInGate title="Topluluklar üyelere açık" body="Bu topluluğu görmek için giriş yapın." returnTo={`/community/${slug}`} />
      </>
    );
  }
  if (query.isPending) return <Loading />;
  if (query.isError) {
    return (
      <>
        <Stack.Screen options={{ title: "Topluluk" }} />
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </>
    );
  }

  const community = query.data.pages[0]!.community;
  const header = (
    <View style={styles.header}>
      <Text style={styles.name}>ps/{community.name}</Text>
      {community.description ? <Body>{community.description}</Body> : null}
      <Text style={styles.meta}>{community.memberCount} üye</Text>
      {community.archived ? (
        <Notice tone="warning" title="Bu topluluk kapatıldı">
          Arşivlenmiş topluluklara erişilemez ve yeni gönderi paylaşılamaz.
        </Notice>
      ) : (
        <Button
          label={community.isMember ? "Topluluktan ayrıl" : "Topluluğa katıl"}
          variant={community.isMember ? "secondary" : "primary"}
          onPress={() => void toggle(community)}
        />
      )}
      {isCategory ? (
        <Segmented
          value={section}
          onChange={setSection}
          options={[
            { value: "posts", label: "Gönderiler" },
            { value: "articles", label: "Dergi Yazıları" },
          ]}
        />
      ) : null}
    </View>
  );

  if (isCategory && section === "articles") {
    return (
      <View style={{ flex: 1 }}>
        <Stack.Screen options={{ title: `ps/${community.name}` }} />
        <FlatList
          data={articles.data ?? []}
          keyExtractor={(article) => article.slug}
          renderItem={({ item }) => <MagazineArticleRow article={item} />}
          ListHeaderComponent={header}
          ListEmptyComponent={
            articles.isPending ? (
              <Loading label="Yazılar yükleniyor" />
            ) : articles.isError ? (
              <ErrorState error={articles.error} onRetry={() => void articles.refetch()} />
            ) : (
              <Empty title="Bu kategoride yayımlanmış yazı yok" />
            )
          }
          refreshControl={<RefreshControl refreshing={articles.isRefetching} onRefresh={() => void articles.refetch()} tintColor={colors.wine} />}
          contentContainerStyle={{ paddingBottom: space.xxl }}
        />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen options={{ title: `ps/${community.name}` }} />
      <PostList
        query={query}
        header={header}
        empty={
          community.archived
            ? { title: "Gönderi gösterilmiyor" }
            : { title: "Henüz gönderi yok", body: community.isMember ? "İlk gönderiyi siz paylaşın." : "Katılarak bu toplulukta paylaşabilirsiniz." }
        }
      />
      {community.isMember && !community.archived ? <ComposeButton community={community.slug} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { padding: space.lg, gap: space.sm, backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  name: { fontFamily: fonts.displayBold, fontSize: 26, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});

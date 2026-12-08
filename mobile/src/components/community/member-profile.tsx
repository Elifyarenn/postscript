/**
 * A member's community profile (D1), shared by /u/[username] and the Profil
 * tab. Never an e-mail, legal name or birth date — the API does not send
 * them. Tabs: Gönderiler, Yanıtlar, Dergi Yazıları (writers, and anyone an
 * article is assigned to; D-407) and Beğeniler (own profile only, D-090).
 * Block confirms first; the posts list hides while the viewer blocks them.
 */
import { useState, type ReactNode } from "react";
import { Alert, FlatList, Pressable, RefreshControl, Share, StyleSheet, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { Image } from "expo-image";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react-native";
import { api, errorMessage, imageSource } from "@/api/client";
import type { ProfilePostsResponse, ProfileResponse, ProfileTab } from "@/api/types";
import { Avatar, Body, Button, Caps, Empty, ErrorState, IconButton, Loading, Notice, OfflineBanner, RoleBadge } from "@/components/ui";
import { postKey, uniquePosts } from "./cache";
import { go, useFollow } from "./hooks";
import { PostCard } from "./post-card";
import { MagazineArticleRow } from "./magazine-article-row";
import { ActionSheet, Segmented, type SheetAction } from "./widgets";
import { webUrlFor } from "@/lib/links";
import { dayDate } from "@/lib/time";
import { colors, fonts, gutter, space, type } from "@/theme";

type Tab = ProfileTab | "articles" | "about";

type Props = {
  username: string;
  /** On the Profil tab: the tab draws its own top bar, and these sit above the tabs. */
  embedded?: { notices?: ReactNode };
};

export function MemberProfile({ username, embedded }: Props) {
  const client = useQueryClient();
  const { follow, busy } = useFollow();
  const [tab, setTab] = useState<Tab>("posts");
  const [menu, setMenu] = useState(false);

  const profileQuery = useQuery({
    queryKey: ["profile", username],
    queryFn: () => api<ProfileResponse>(`/members/${encodeURIComponent(username)}`),
  });
  const postsTab: ProfileTab = tab === "about" || tab === "articles" ? "posts" : tab;
  const postTabOpen = tab !== "about" && tab !== "articles";
  const posts = useInfiniteQuery({
    queryKey: ["profile-posts", username, postsTab],
    queryFn: ({ pageParam }) =>
      api<ProfilePostsResponse>(`/members/${encodeURIComponent(username)}/posts`, { query: { tab: postsTab, page: pageParam } }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pageCount ? last.page + 1 : undefined),
    enabled: profileQuery.isSuccess && !profileQuery.data.profile.viewerBlocked && postTabOpen,
  });

  if (profileQuery.isPending) return <Loading />;
  if (profileQuery.isError) {
    return (
      <>
        <Stack.Screen options={{ title: `@${username}` }} />
        <ErrorState error={profileQuery.error} onRetry={() => void profileQuery.refetch()} />
      </>
    );
  }

  const { profile, articles } = profileQuery.data;

  async function setBlocked(on: boolean) {
    try {
      await api(`/members/${encodeURIComponent(username)}/block`, { method: on ? "POST" : "DELETE" });
      await client.invalidateQueries({ queryKey: ["profile", username] });
      void client.invalidateQueries({ queryKey: ["feed"] });
      void client.invalidateQueries({ queryKey: ["conversations"] });
    } catch (error) {
      Alert.alert("İşlem tamamlanamadı", errorMessage(error));
    }
  }

  const actions: SheetAction[] = [
    { label: "Profil bağlantısını paylaş", onPress: () => void Share.share({ message: webUrlFor({ kind: "member", id: profile.username }) }) },
  ];
  if (!profile.isSelf) {
    actions.push(
      profile.viewerBlocked
        ? { label: "Engeli kaldır", onPress: () => void setBlocked(false) }
        : {
            label: "Engelle",
            destructive: true,
            onPress: () =>
              Alert.alert(`@${profile.username} engellensin mi?`, "Birbirinizin gönderilerini göremez, mesajlaşamazsınız. Takipler kaldırılır.", [
                { text: "Vazgeç", style: "cancel" },
                { text: "Engelle", style: "destructive", onPress: () => void setBlocked(true) },
              ]),
          },
      { label: "Üyeyi bildir", onPress: () => router.push({ pathname: "/report", params: { target: "member", username: profile.username } }) },
    );
  }

  // Writers, and anyone an article is assigned to, have the articles tab (D-407)
  const showArticles = profile.role === "writer" || articles.length > 0;
  const tabs: { value: Tab; label: string }[] = [
    { value: "posts", label: "Gönderiler" },
    { value: "replies", label: "Yanıtlar" },
    ...(showArticles ? [{ value: "articles" as Tab, label: "Dergi Yazıları" }] : []),
    ...(profile.isSelf ? [{ value: "favorites" as Tab, label: "Beğeniler" }] : []),
    // The bio is in the header already; on one's own tab "Hakkında" adds nothing
    ...(embedded ? [] : [{ value: "about" as Tab, label: "Hakkında" }]),
  ];
  const cover = imageSource(profile.headerUrl);

  const header = (
    <View>
      <View style={styles.cover}>{cover ? <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Kapak fotoğrafı" /> : null}</View>
      <View style={styles.identity}>
        <View style={styles.avatarRing}>
          <Avatar username={profile.username} url={profile.avatarUrl} size={72} />
        </View>
        <View style={styles.nameRow}>
          <Text style={type.title}>@{profile.username}</Text>
          <RoleBadge role={profile.role} isMainEditor={profile.isMainEditor} />
        </View>
        {profile.followsViewer && !profile.isSelf ? <Text style={styles.followsYou}>Sizi takip ediyor</Text> : null}
        {profile.bio ? <Body>{profile.bio}</Body> : null}
        <View style={styles.counts}>
          <Count label="Gönderi" value={profile.postCount} />
          <Count label="Takipçi" value={profile.followerCount} onPress={() => go(`/u/${profile.username}/followers`)} />
          <Count label="Takip" value={profile.followingCount} onPress={() => go(`/u/${profile.username}/following`)} />
        </View>
        <View style={styles.buttons}>
          {profile.isSelf ? (
            <>
              <Button compact label="Profili düzenle" variant="secondary" onPress={() => go("/settings/profile")} style={{ flex: 1 }} />
            </>
          ) : profile.viewerBlocked ? null : (
            <>
              <Button
                compact
                style={{ flex: 1 }}
                label={profile.viewerFollows ? "Takibi bırak" : "Takip et"}
                variant={profile.viewerFollows ? "secondary" : "primary"}
                loading={busy === profile.username}
                onPress={() => void follow(profile.username, !profile.viewerFollows)}
              />
              <Button compact style={{ flex: 1 }} label="Mesaj" variant="secondary" onPress={() => go(`/messages/${profile.username}`)} />
            </>
          )}
        </View>
      </View>
      {embedded?.notices ? <View style={{ paddingHorizontal: gutter, paddingBottom: space.sm }}>{embedded.notices}</View> : null}
      {profile.viewerBlocked ? (
        <View style={{ padding: gutter }}>
          <Notice tone="warning" title="Bu üyeyi engellediniz">
            Gönderileri gizlendi. Engeli kaldırmak için sağ üstteki menüyü kullanın.
          </Notice>
        </View>
      ) : (
        <Segmented value={tab} onChange={setTab} options={tabs} />
      )}
    </View>
  );

  const screenOptions = embedded ? null : (
    <Stack.Screen
      options={{
        title: `@${profile.username}`,
        headerRight: () => <IconButton label="Profil işlemleri" icon={<MoreHorizontal color={colors.onAccent} size={22} />} onPress={() => setMenu(true)} />,
      }}
    />
  );
  const refresh = (
    <RefreshControl
      refreshing={profileQuery.isRefetching}
      onRefresh={() => {
        void profileQuery.refetch();
        if (postTabOpen) void posts.refetch();
      }}
      tintColor={colors.wine}
    />
  );

  if (profile.viewerBlocked || tab === "about" || tab === "articles") {
    const showArticles = !profile.viewerBlocked && tab === "articles";
    return (
      <View style={{ flex: 1 }}>
        {screenOptions}
        <OfflineBanner stale />
        <FlatList
          data={showArticles ? articles : []}
          keyExtractor={(article) => article.slug}
          ListHeaderComponent={
            <View>
              {header}
              {!profile.viewerBlocked && tab === "about" ? (
                <View style={{ paddingHorizontal: gutter, gap: space.sm, paddingBottom: space.md }}>
                  <Caps>Katılım</Caps>
                  <Body>{dayDate(profile.joinedAt)}</Body>
                  {profile.bio ? (
                    <>
                      <Caps>Hakkında</Caps>
                      <Body>{profile.bio}</Body>
                    </>
                  ) : null}
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item }) => <MagazineArticleRow article={item} />}
          refreshControl={refresh}
        />
        <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
      </View>
    );
  }

  const rows = posts.data ? uniquePosts(posts.data.pages) : [];
  const emptyTitle = tab === "replies" ? "Henüz yanıt yok" : tab === "favorites" ? "Henüz beğeni yok" : "Henüz gönderi yok";
  return (
    <View style={{ flex: 1 }}>
      {screenOptions}
      <OfflineBanner stale />
      <FlatList
        data={rows}
        keyExtractor={postKey}
        renderItem={({ item }) => <PostCard post={item} />}
        ListHeaderComponent={header}
        ListEmptyComponent={
          posts.isPending ? (
            <Loading />
          ) : posts.isError ? (
            <ErrorState error={posts.error} onRetry={() => void posts.refetch()} />
          ) : (
            <Empty
              title={emptyTitle}
              action={profile.isSelf && tab === "posts" ? { label: "İlk gönderini paylaş", onPress: () => go("/compose") } : undefined}
            />
          )
        }
        onEndReached={() => {
          if (posts.hasNextPage && !posts.isFetchingNextPage) void posts.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={refresh}
        contentContainerStyle={{ paddingBottom: space.xxl }}
      />
      <ActionSheet visible={menu} onClose={() => setMenu(false)} actions={actions} />
    </View>
  );
}

function Count({ label, value, onPress }: { label: string; value: number; onPress?: () => void }) {
  return (
    <Pressable disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? "button" : undefined} accessibilityLabel={`${value} ${label}`} style={styles.count}>
      <Text style={styles.countValue}>{value}</Text>
      <Text style={styles.countLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cover: { height: 120, backgroundColor: colors.wine },
  identity: { paddingHorizontal: gutter, gap: space.xs, marginTop: -36, paddingBottom: space.sm },
  avatarRing: { alignSelf: "flex-start", borderRadius: 40, borderWidth: 3, borderColor: colors.paper },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  followsYou: { ...type.meta },
  counts: { flexDirection: "row", gap: space.lg },
  count: { minHeight: 44, flexDirection: "row", alignItems: "baseline", gap: 4 },
  countValue: { fontFamily: fonts.bodyBold, fontSize: 15, color: colors.ink },
  countLabel: { ...type.meta, fontSize: 13 },
  buttons: { flexDirection: "row", gap: space.sm },
});

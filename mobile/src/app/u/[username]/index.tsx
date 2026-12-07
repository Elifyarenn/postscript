/**
 * A member profile (D1). Never an e-mail, legal name or birth date — the API
 * does not send them. Likes are a tab only on one's own profile (D-090); the
 * magazine articles are those an editor assigned to this profile (D-402).
 * Block confirms first; the posts list hides while the viewer blocks them.
 */
import { useState } from "react";
import { Alert, FlatList, Pressable, RefreshControl, Share, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { MoreHorizontal } from "lucide-react-native";
import { api, errorMessage, imageSource } from "@/api/client";
import type { ProfilePostsResponse, ProfileResponse, ProfileTab } from "@/api/types";
import { Avatar, Body, Button, Caps, Empty, ErrorState, IconButton, Loading, Notice, OfflineBanner, RoleBadge } from "@/components/ui";
import { postKey, uniquePosts } from "@/components/community/cache";
import { go, useFollow } from "@/components/community/hooks";
import { PostCard } from "@/components/community/post-card";
import { ActionSheet, Segmented, SignInGate, type SheetAction } from "@/components/community/widgets";
import { webUrlFor } from "@/lib/links";
import { useSession } from "@/lib/session";
import { dayDate } from "@/lib/time";
import { colors, fonts, space, type } from "@/theme";

type Tab = ProfileTab | "about";

export default function ProfileScreen() {
  const { username: raw } = useLocalSearchParams<{ username: string }>();
  const username = (raw ?? "").toLowerCase();
  const { signedIn } = useSession();

  if (!signedIn) {
    return (
      <>
        <Stack.Screen options={{ title: `@${username}` }} />
        <SignInGate title="Üye profilleri üyelere açık" body="Bu profili görmek için giriş yapın." returnTo={`/u/${username}`} />
      </>
    );
  }
  return <Profile username={username} />;
}

function Profile({ username }: { username: string }) {
  const client = useQueryClient();
  const { follow, busy } = useFollow();
  const [tab, setTab] = useState<Tab>("posts");
  const [menu, setMenu] = useState(false);

  const profileQuery = useQuery({
    queryKey: ["profile", username],
    queryFn: () => api<ProfileResponse>(`/members/${encodeURIComponent(username)}`),
  });
  const postsTab: ProfileTab = tab === "about" ? "posts" : tab;
  const posts = useInfiniteQuery({
    queryKey: ["profile-posts", username, postsTab],
    queryFn: ({ pageParam }) =>
      api<ProfilePostsResponse>(`/members/${encodeURIComponent(username)}/posts`, { query: { tab: postsTab, page: pageParam } }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.pageCount ? last.page + 1 : undefined),
    enabled: profileQuery.isSuccess && !profileQuery.data.profile.viewerBlocked && tab !== "about",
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

  const tabs: { value: Tab; label: string }[] = [
    { value: "posts", label: "Gönderiler" },
    { value: "replies", label: "Yanıtlar" },
    ...(profile.isSelf ? [{ value: "favorites" as Tab, label: "Beğeniler" }] : []),
    { value: "about", label: "Hakkında" },
  ];
  const cover = imageSource(profile.headerUrl);

  const header = (
    <View>
      <View style={styles.cover}>{cover ? <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Kapak fotoğrafı" /> : null}</View>
      <View style={styles.identity}>
        <View style={styles.avatarRing}>
          <Avatar username={profile.username} url={profile.avatarUrl} size={84} />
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
              <Button compact label="Kaydedilenler" variant="secondary" onPress={() => go("/bookmarks")} style={{ flex: 1 }} />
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
      {profile.viewerBlocked ? (
        <View style={{ padding: space.lg }}>
          <Notice tone="warning" title="Bu üyeyi engellediniz">
            Gönderileri gizlendi. Engeli kaldırmak için sağ üstteki menüyü kullanın.
          </Notice>
        </View>
      ) : (
        <Segmented value={tab} onChange={setTab} options={tabs} />
      )}
    </View>
  );

  const screenOptions = (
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
        if (tab !== "about") void posts.refetch();
      }}
      tintColor={colors.wine}
    />
  );

  if (profile.viewerBlocked || tab === "about") {
    return (
      <View style={{ flex: 1 }}>
        {screenOptions}
        <OfflineBanner stale />
        <FlatList
          data={profile.viewerBlocked ? [] : articles}
          keyExtractor={(article) => article.slug}
          ListHeaderComponent={
            <View>
              {header}
              {!profile.viewerBlocked ? (
                <View style={{ paddingHorizontal: space.lg, gap: space.sm, paddingBottom: space.md }}>
                  <Caps>Katılım</Caps>
                  <Body>{dayDate(profile.joinedAt)}</Body>
                  {profile.bio ? (
                    <>
                      <Caps>Hakkında</Caps>
                      <Body>{profile.bio}</Body>
                    </>
                  ) : null}
                  {articles.length > 0 ? <Caps>Dergideki yazıları</Caps> : null}
                </View>
              ) : null}
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${item.title}, Sayı ${item.issueNumber}`}
              onPress={() => go(`/article/${item.slug}`)}
              style={({ pressed }) => [styles.article, pressed && { backgroundColor: colors.surface }]}
            >
              <Text style={styles.articleTitle}>{item.title}</Text>
              <Text style={styles.articleMeta}>
                Sayı {item.issueNumber} · {item.issueTitle}
                {item.category ? ` · ${item.category}` : ""}
              </Text>
            </Pressable>
          )}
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
  cover: { height: 140, backgroundColor: colors.wine },
  identity: { paddingHorizontal: space.lg, gap: space.sm, marginTop: -44, paddingBottom: space.sm },
  avatarRing: { alignSelf: "flex-start", borderRadius: 48, borderWidth: 4, borderColor: colors.paper },
  nameRow: { flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" },
  followsYou: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  counts: { flexDirection: "row", gap: space.lg },
  count: { minHeight: 48, justifyContent: "center" },
  countValue: { fontFamily: fonts.bodyBold, fontSize: 17, color: colors.ink },
  countLabel: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
  buttons: { flexDirection: "row", gap: space.sm },
  article: { paddingHorizontal: space.lg, paddingVertical: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, minHeight: 56 },
  articleTitle: { fontFamily: fonts.display, fontSize: 18, color: colors.ink },
  articleMeta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});

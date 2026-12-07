/**
 * A community (B3): its description, membership and posts. Non-members read
 * but the composer appears only for members, as the service decides; an
 * archived community says it is closed instead of showing an empty list.
 */
import { StyleSheet, Text, View } from "react-native";
import { Stack, useLocalSearchParams } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { Community, Post } from "@/api/types";
import { Body, Button, ErrorState, Loading, Notice } from "@/components/ui";
import { useMembership } from "@/components/community/community-row";
import { ComposeButton } from "@/components/community/compose-button";
import { PostList } from "@/components/community/post-list";
import { SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, fonts, space } from "@/theme";

type CommunityPage = { community: Community; posts: Post[]; nextCursor: string | null };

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
    </View>
  );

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

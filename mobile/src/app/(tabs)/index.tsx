/**
 * Topluluk tab (B1): the home feed and the communities, one segment each.
 * Signed out, the tab introduces the community and offers sign-in; the
 * magazine stays readable without an account.
 */
import { useLayoutEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { FeedPage, MemberListItem } from "@/api/types";
import { BellButton, Wordmark } from "@/components/header-actions";
import { Avatar, Body, Button, Caps, Title } from "@/components/ui";
import { CommunitiesList } from "@/components/community/communities-list";
import { ComposeButton } from "@/components/community/compose-button";
import { LatestIssueBanner } from "@/components/magazine/cards";
import { go, useFollow } from "@/components/community/hooks";
import { PostList } from "@/components/community/post-list";
import { Segmented, SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, fonts, gutter, radius, space, type } from "@/theme";

type Segment = "feed" | "communities";

export default function CommunityTab() {
  const navigation = useNavigation();
  const { signedIn, me } = useSession();
  const [segment, setSegment] = useState<Segment>("feed");

  useLayoutEffect(() => {
    navigation.setOptions({ headerTitle: () => <Wordmark />, headerRight: () => <BellButton /> });
  }, [navigation]);

  if (!signedIn) return <CommunityIntro />;
  if (me && !me.settings.username) {
    return (
      <View style={{ flex: 1, padding: space.xl, justifyContent: "center", gap: space.md }}>
        <Title level={2}>Bir kullanıcı adı seçin</Title>
        <Body muted>Toplulukta görünmek, paylaşmak ve mesajlaşmak için önce bir kullanıcı adı seçmelisiniz.</Body>
        <Button label="Kullanıcı adı seç" onPress={() => go("/auth/username?returnTo=/")} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <LatestIssueBanner />
      <Segmented
        value={segment}
        onChange={setSegment}
        options={[
          { value: "feed", label: "Akış" },
          { value: "communities", label: "Topluluklar" },
        ]}
      />
      {segment === "feed" ? <Feed /> : <CommunitiesList />}
      <ComposeButton />
    </View>
  );
}

function Feed() {
  const { follow } = useFollow();
  const query = useInfiniteQuery({
    queryKey: ["feed"],
    queryFn: ({ pageParam }) => api<FeedPage>("/feed", { query: { before: pageParam } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const suggestions = query.data?.pages[0]?.suggestions ?? [];
  const [followed, setFollowed] = useState<Set<string>>(new Set());

  const toggleFollow = async (username: string, on: boolean) => {
    if (await follow(username, !on)) {
      setFollowed((current) => {
        const next = new Set(current);
        if (on) next.delete(username);
        else next.add(username);
        return next;
      });
    }
  };

  const header =
    suggestions.length > 0 ? (
      <View style={styles.suggestions}>
        <View style={styles.suggestionsHead}>
          <Caps>Takip edebileceğin üyeler</Caps>
          <Pressable accessibilityRole="link" onPress={() => go("/kesfet")} hitSlop={12}>
            <Text style={styles.more}>Tümü</Text>
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
          {suggestions.map((member) => (
            <SuggestionCard
              key={member.username}
              member={member}
              following={followed.has(member.username)}
              onToggle={() => void toggleFollow(member.username, followed.has(member.username))}
            />
          ))}
        </ScrollView>
      </View>
    ) : null;

  return (
    <PostList
      query={query}
      header={header}
      empty={{
        title: "Akışınız boş",
        body: "Üyeleri takip ettiğinizde ve paylaştığınızda gönderiler burada görünür.",
        action: { label: "Keşfet’e git", onPress: () => go("/kesfet") },
      }}
    />
  );
}

function SuggestionCard({ member, following, onToggle }: { member: MemberListItem; following: boolean; onToggle: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${member.username} profili`}
      onPress={() => go(`/u/${member.username}`)}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.8 }]}
    >
      <Avatar username={member.username} url={member.avatarUrl} size={52} />
      <Text style={styles.cardName} numberOfLines={1}>
        {member.username}
      </Text>
      <Button compact label={following ? "Takiptesin" : "Takip et"} variant={following ? "secondary" : "primary"} onPress={onToggle} style={{ alignSelf: "stretch" }} />
    </Pressable>
  );
}

function CommunityIntro() {
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} style={{ backgroundColor: colors.paper }}>
      <LatestIssueBanner />
      <View style={styles.introBand}>
        <Text style={styles.introKicker}>PostScript topluluğu</Text>
        <Text style={styles.introTitle}>Okuduklarını konuş, yazanlarla tanış.</Text>
      </View>
      <SignInGate
        title="Topluluk üyelere açık"
        body="Gönderi paylaşmak, üyeleri takip etmek, topluluklara katılmak ve mesajlaşmak için giriş yapın. Dergiyi giriş yapmadan okuyabilirsiniz."
        returnTo="/"
      />
      <View style={{ paddingHorizontal: space.xl, paddingBottom: space.xl }}>
        <Button label="Dergiyi oku" variant="ghost" onPress={() => go("/dergi")} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  suggestions: { paddingVertical: space.md, gap: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  suggestionsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: gutter },
  more: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
  rail: { paddingHorizontal: gutter, gap: space.sm },
  card: { width: 128, alignItems: "center", gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: colors.surface },
  cardName: { ...type.name, maxWidth: "100%" },
  introBand: { backgroundColor: colors.night, padding: space.xl, gap: space.sm },
  introKicker: { color: colors.paper, fontFamily: "BodoniModa_600SemiBold", letterSpacing: 1.6, textTransform: "uppercase", fontSize: 12 },
  introTitle: { color: colors.onAccent, fontFamily: "BodoniModa_700Bold", fontSize: 28, lineHeight: 34 },
});

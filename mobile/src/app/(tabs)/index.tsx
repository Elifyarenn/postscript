/**
 * Topluluk tab (B1): the home feed and the communities, one segment each.
 * Signed out, the tab introduces the community and offers sign-in; the
 * magazine stays readable without an account.
 */
import { useLayoutEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "expo-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { FeedPage } from "@/api/types";
import { BellButton, Wordmark } from "@/components/header-actions";
import { Body, Button, Card, Caps, Title } from "@/components/ui";
import { CommunitiesList } from "@/components/community/communities-list";
import { ComposeButton } from "@/components/community/compose-button";
import { go, useFollow } from "@/components/community/hooks";
import { PostList } from "@/components/community/post-list";
import { MemberRow, Segmented, SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, space } from "@/theme";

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
      <Segmented
        value={segment}
        onChange={setSegment}
        options={[
          { value: "feed", label: "Akış" },
          { value: "communities", label: "Topluluklar" },
        ]}
      />
      {segment === "feed" ? <Feed /> : <CommunitiesList />}
      {segment === "feed" ? <ComposeButton /> : null}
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

  const header =
    suggestions.length > 0 ? (
      <Card style={styles.suggestions}>
        <Caps style={{ paddingHorizontal: space.lg }}>Takip edebileceğin üyeler</Caps>
        {suggestions.map((member) => {
          const on = followed.has(member.username);
          return (
            <MemberRow
              key={member.username}
              member={member}
              right={
                <Button
                  compact
                  label={on ? "Takiptesin" : "Takip et"}
                  variant={on ? "secondary" : "primary"}
                  onPress={async () => {
                    if (await follow(member.username, !on)) {
                      setFollowed((current) => {
                        const next = new Set(current);
                        if (on) next.delete(member.username);
                        else next.add(member.username);
                        return next;
                      });
                    }
                  }}
                />
              }
            />
          );
        })}
        <Button label="Keşfet’e git" variant="ghost" onPress={() => go("/kesfet")} />
      </Card>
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

function CommunityIntro() {
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} style={{ backgroundColor: colors.paper }}>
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
  suggestions: { margin: space.md, gap: space.xs, paddingHorizontal: 0 },
  introBand: { backgroundColor: colors.night, padding: space.xl, gap: space.sm },
  introKicker: { color: colors.paper, fontFamily: "BodoniModa_600SemiBold", letterSpacing: 1.6, textTransform: "uppercase", fontSize: 12 },
  introTitle: { color: colors.onAccent, fontFamily: "BodoniModa_700Bold", fontSize: 28, lineHeight: 34 },
});

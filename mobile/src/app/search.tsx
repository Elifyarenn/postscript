/**
 * Genel arama (D-412): article titles, members and posts in one list. Typing
 * waits a moment before asking, so each letter is not a request. Guests get
 * articles only; members and posts follow the community's own rules.
 */
import { useEffect, useState } from "react";
import { SectionList, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { ArticleCard } from "@/api/magazine-types";
import type { MemberListItem, Post } from "@/api/types";
import { Empty, ErrorState, Loading, TextField } from "@/components/ui";
import { ArticleRow } from "@/components/magazine/cards";
import { MemberRow } from "@/components/community/widgets";
import { PostCard } from "@/components/community/post-card";
import { go } from "@/components/community/hooks";
import { colors, fonts, gutter, space } from "@/theme";

type Results = { articles: ArticleCard[]; members: MemberListItem[]; posts: Post[] };
type Item = { kind: "article"; value: ArticleCard } | { kind: "member"; value: MemberListItem } | { kind: "post"; value: Post };

export default function SearchScreen() {
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setTerm(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  const query = useQuery({
    queryKey: ["search", term],
    queryFn: ({ signal }) => api<Results>("/search", { query: { q: term }, signal }),
    enabled: term.length >= 2,
    staleTime: 30_000,
  });

  const sections: { title: string; data: Item[] }[] = query.data
    ? [
        { title: "Yazılar", data: query.data.articles.map((value) => ({ kind: "article" as const, value })) },
        { title: "Kişiler", data: query.data.members.map((value) => ({ kind: "member" as const, value })) },
        { title: "Gönderiler", data: query.data.posts.map((value) => ({ kind: "post" as const, value })) },
      ].filter((section) => section.data.length > 0)
    : [];

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: "Ara" }} />
      <View style={{ paddingHorizontal: gutter, paddingTop: space.md }}>
        <TextField
          label="Yazı, kişi ya da gönderi ara"
          value={text}
          onChangeText={setText}
          autoFocus
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={() => setTerm(text.trim())}
        />
      </View>
      {term.length < 2 ? (
        <Empty title="Aramaya başlayın" body="En az iki harf yazın: yazı başlıkları, kullanıcı adları ve gönderiler aranır." />
      ) : query.isPending ? (
        <Loading label="Aranıyor" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => `${item.kind}:${item.kind === "article" ? item.value.slug : item.kind === "member" ? item.value.username : item.value.id}`}
          renderSectionHeader={({ section }) => <Text style={styles.heading}>{section.title}</Text>}
          renderItem={({ item }) =>
            item.kind === "article" ? (
              <ArticleRow article={item.value} />
            ) : item.kind === "member" ? (
              <MemberRow member={item.value} onPress={() => go(`/u/${item.value.username}`)} />
            ) : (
              <PostCard post={item.value} />
            )
          }
          ListEmptyComponent={<Empty title="Sonuç yok" body="Başka bir kelime deneyin." />}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: fonts.bodySemi, fontSize: 13, letterSpacing: 1.2, textTransform: "uppercase", color: colors.muted, paddingHorizontal: gutter, paddingTop: space.lg, paddingBottom: space.xs },
});

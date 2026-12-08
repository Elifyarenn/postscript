/**
 * Keşfet (B2): the ranked posts of all time (a plain rule — likes, reposts,
 * recency — never presented as a personal recommendation), member search and
 * suggestions, and the communities. The search box belongs to Üyeler only.
 */
import { useEffect, useLayoutEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, View } from "react-native";
import { useNavigation } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { ExploreResponse, MemberListItem } from "@/api/types";
import { MEMBER_SEARCH_MAX, MEMBER_SEARCH_MIN, type MembersResponse } from "@/api/community-types";
import { BellButton } from "@/components/header-actions";
import { Caps, Empty, ErrorState, Loading, OfflineBanner, TextField } from "@/components/ui";
import { CommunityRow } from "@/components/community/community-row";
import { ComposeButton } from "@/components/community/compose-button";
import { PostCard } from "@/components/community/post-card";
import { MemberRow, Segmented, SignInGate } from "@/components/community/widgets";
import { useSession } from "@/lib/session";
import { colors, gutter, space } from "@/theme";

type Section = "posts" | "members" | "communities";

export default function ExploreTab() {
  const navigation = useNavigation();
  const { signedIn } = useSession();
  useLayoutEffect(() => {
    navigation.setOptions({ headerRight: () => <BellButton /> });
  }, [navigation]);

  if (!signedIn) {
    return <SignInGate title="Keşfet üyelere açık" body="Popüler gönderileri, üyeleri ve toplulukları görmek için giriş yapın." returnTo="/kesfet" />;
  }
  return <Explore />;
}

function useDebounced(value: string, delay = 350): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function Explore() {
  const [section, setSection] = useState<Section>("posts");
  const [search, setSearch] = useState("");
  const term = useDebounced(search.trim().slice(0, MEMBER_SEARCH_MAX));
  // Search is the members tab's; leaving the tab does not leave results behind
  const searching = section === "members" && term.length > 0;

  const explore = useQuery({ queryKey: ["explore"], queryFn: () => api<ExploreResponse>("/explore") });
  const results = useQuery({
    queryKey: ["member-search", term],
    queryFn: () => api<MembersResponse>("/members", { query: { q: term } }),
    enabled: term.length >= MEMBER_SEARCH_MIN,
  });

  const segments = (
    <Segmented
      value={section}
      onChange={setSection}
      options={[
        { value: "posts", label: "Popüler" },
        { value: "members", label: "Üyeler" },
        { value: "communities", label: "Topluluklar" },
      ]}
    />
  );

  const searchBox = (
    <View style={styles.searchBox}>
      <TextField
        label="Üye ara"
        value={search}
        onChangeText={setSearch}
        placeholder="Kullanıcı adı"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={MEMBER_SEARCH_MAX}
        returnKeyType="search"
        clearButtonMode="while-editing"
      />
    </View>
  );

  const refresh = <RefreshControl refreshing={explore.isRefetching} onRefresh={() => void explore.refetch()} tintColor={colors.wine} />;

  // Üyeler: the box stays in one place above the list, so typing never remounts it
  if (section === "members") {
    let content;
    if (searching) {
      content =
        term.length < MEMBER_SEARCH_MIN ? (
          <Empty title="Biraz daha yazın" body={`Aramak için en az ${MEMBER_SEARCH_MIN} karakter girin.`} />
        ) : results.isPending ? (
          <Loading label="Aranıyor" />
        ) : results.isError ? (
          <ErrorState error={results.error} onRetry={() => void results.refetch()} />
        ) : (
          <FlatList
            data={results.data.members}
            keyExtractor={(member) => member.username}
            renderItem={({ item }) => <MemberRow member={item} />}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Empty title="Sonuç yok" body={`“${term}” ile eşleşen bir üye bulunamadı.`} />}
          />
        );
    } else if (explore.isPending) {
      content = <Loading />;
    } else if (explore.isError) {
      content = <ErrorState error={explore.error} onRetry={() => void explore.refetch()} />;
    } else {
      content = (
        <FlatList<MemberListItem>
          data={explore.data.suggestions}
          keyExtractor={(member) => member.username}
          renderItem={({ item }) => <MemberRow member={item} />}
          ListHeaderComponent={<Caps style={styles.caps}>Önerilen üyeler</Caps>}
          ListEmptyComponent={<Empty title="Şimdilik öneri yok" body="Kullanıcı adıyla arayarak üye bulabilirsiniz." />}
          refreshControl={refresh}
          keyboardShouldPersistTaps="handled"
        />
      );
    }
    return (
      <View style={{ flex: 1 }}>
        <OfflineBanner stale={!searching} />
        {segments}
        {searchBox}
        {content}
      </View>
    );
  }

  if (explore.isPending) {
    return (
      <View style={{ flex: 1 }}>
        {segments}
        <Loading />
      </View>
    );
  }
  if (explore.isError) {
    return (
      <View style={{ flex: 1 }}>
        <OfflineBanner />
        {segments}
        <ErrorState error={explore.error} onRetry={() => void explore.refetch()} />
      </View>
    );
  }

  const data = explore.data;
  return (
    <View style={{ flex: 1 }}>
      <OfflineBanner stale />
      {section === "posts" ? (
        <FlatList
          data={data.posts}
          keyExtractor={(post) => post.id}
          renderItem={({ item }) => <PostCard post={item} />}
          ListHeaderComponent={segments}
          ListEmptyComponent={<Empty title="Henüz popüler gönderi yok" />}
          refreshControl={refresh}
          contentContainerStyle={{ paddingBottom: 96 }}
        />
      ) : (
        <FlatList
          data={data.communities.filter((community) => !community.archived)}
          keyExtractor={(community) => community.id}
          renderItem={({ item, index }) => <CommunityRow community={item} index={index} />}
          ListHeaderComponent={segments}
          ListEmptyComponent={<Empty title="Henüz topluluk açılmadı" />}
          refreshControl={refresh}
        />
      )}
      {section === "posts" ? <ComposeButton /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  searchBox: { paddingHorizontal: gutter, paddingBottom: space.sm },
  caps: { paddingHorizontal: gutter, paddingVertical: space.sm },
});

/**
 * Keşfet (B2): member search, the ranked posts of the last 30 days (a plain
 * rule — likes, reposts, recency — never presented as a personal
 * recommendation), follow suggestions and the communities.
 */
import { useEffect, useLayoutEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react-native";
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
import { colors, space } from "@/theme";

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
  const searching = term.length > 0;

  const explore = useQuery({ queryKey: ["explore"], queryFn: () => api<ExploreResponse>("/explore") });
  const results = useQuery({
    queryKey: ["member-search", term],
    queryFn: () => api<MembersResponse>("/members", { query: { q: term } }),
    enabled: term.length >= MEMBER_SEARCH_MIN,
  });

  const searchBox = (
    <View style={{ paddingHorizontal: space.lg, paddingTop: space.md }}>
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

  if (searching) {
    return (
      <View style={{ flex: 1 }}>
        <OfflineBanner />
        {searchBox}
        {term.length < MEMBER_SEARCH_MIN ? (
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
        )}
      </View>
    );
  }

  const header = (
    <View>
      {searchBox}
      <Segmented
        value={section}
        onChange={setSection}
        options={[
          { value: "posts", label: "Popüler" },
          { value: "members", label: "Üyeler" },
          { value: "communities", label: "Topluluklar" },
        ]}
      />
      {section === "posts" ? (
        <View style={styles.note}>
          <Search size={14} color={colors.muted} />
          <Text style={styles.noteText}>Son 30 günün en çok beğenilen ve paylaşılan gönderileri</Text>
        </View>
      ) : null}
    </View>
  );

  if (explore.isPending) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <Loading />
      </View>
    );
  }
  if (explore.isError) {
    return (
      <View style={{ flex: 1 }}>
        <OfflineBanner />
        {header}
        <ErrorState error={explore.error} onRetry={() => void explore.refetch()} />
      </View>
    );
  }

  const refresh = <RefreshControl refreshing={explore.isRefetching} onRefresh={() => void explore.refetch()} tintColor={colors.wine} />;
  const data = explore.data;

  return (
    <View style={{ flex: 1 }}>
      <OfflineBanner stale />
      {section === "posts" ? (
        <FlatList
          data={data.posts}
          keyExtractor={(post) => post.id}
          renderItem={({ item }) => <PostCard post={item} />}
          ListHeaderComponent={header}
          ListEmptyComponent={<Empty title="Henüz popüler gönderi yok" body="Son 30 günde öne çıkan bir gönderi olmadı." />}
          refreshControl={refresh}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: 96 }}
        />
      ) : section === "members" ? (
        <FlatList<MemberListItem>
          data={data.suggestions}
          keyExtractor={(member) => member.username}
          renderItem={({ item }) => <MemberRow member={item} />}
          ListHeaderComponent={
            <View>
              {header}
              <Caps style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>Önerilen üyeler</Caps>
            </View>
          }
          ListEmptyComponent={<Empty title="Şimdilik öneri yok" body="Kullanıcı adıyla arayarak üye bulabilirsiniz." />}
          refreshControl={refresh}
          keyboardShouldPersistTaps="handled"
        />
      ) : (
        <FlatList
          data={data.communities.filter((community) => !community.archived)}
          keyExtractor={(community) => community.id}
          renderItem={({ item }) => <CommunityRow community={item} />}
          ListHeaderComponent={header}
          ListEmptyComponent={<Empty title="Henüz topluluk açılmadı" />}
          refreshControl={refresh}
          keyboardShouldPersistTaps="handled"
        />
      )}
      {section === "posts" ? <ComposeButton /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.sm },
  noteText: { fontFamily: "SourceSerif4_400Regular", fontSize: 13, color: colors.muted, flex: 1 },
});

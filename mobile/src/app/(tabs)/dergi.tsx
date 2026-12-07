/**
 * The magazine tab (C1): the newest issue, "Rastgele Oku", the categories
 * the published articles actually use, and the newest articles with search.
 * Readable without an account.
 */
import { useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Stack, router } from "expo-router";
import { Search, Shuffle, X } from "lucide-react-native";
import type { ArticleCard } from "@/api/magazine-types";
import { BellButton, Wordmark } from "@/components/header-actions";
import { ArticleRow, CategoryChip, IssueCover, SectionHeading } from "@/components/magazine/cards";
import { useRandomRead } from "@/components/magazine/actions";
import { flattenArticlePages, useArticlePages, useCategories, useIssues } from "@/components/magazine/queries";
import { Body, Button, Empty, ErrorState, IconButton, Loading, Notice, OfflineBanner } from "@/components/ui";
import { colors, fonts, hitSize, radius, space, type } from "@/theme";

export default function MagazineHome() {
  const { width } = useWindowDimensions();
  const [draft, setDraft] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const filtered = query !== "" || category !== null;

  // A short pause before searching, so each keystroke is not a request
  useEffect(() => {
    const timer = setTimeout(() => setQuery(draft.trim()), 350);
    return () => clearTimeout(timer);
  }, [draft]);

  const issues = useIssues();
  const categories = useCategories();
  const articles = useArticlePages({ query: query || undefined, category: category ?? undefined });
  const random = useRandomRead();

  const latest = issues.data?.value[0] ?? null;
  const list: ArticleCard[] = flattenArticlePages(articles.data?.pages);
  const stale = Boolean(issues.data?.staleSince || articles.data?.pages[0]?.staleSince);
  const loadMore = () => {
    if (articles.hasNextPage && !articles.isFetchingNextPage) void articles.fetchNextPage();
  };
  const coverWidth = Math.min(220, Math.round(width * 0.42));

  const clear = () => {
    setDraft("");
    setQuery("");
    setCategory(null);
  };

  const refreshing = issues.isRefetching || articles.isRefetching || categories.isRefetching;
  const refresh = () => {
    void issues.refetch();
    void categories.refetch();
    void articles.refetch();
  };

  const header = useMemo(
    () => (
      <View style={{ gap: space.xl }}>
        {!filtered ? (
          <>
            {latest ? (
              <View style={styles.hero}>
                <IssueCover issue={latest} width={coverWidth} />
                <View style={{ flex: 1, gap: space.sm }}>
                  <Text style={type.caps}>Yeni sayı</Text>
                  <Text accessibilityRole="header" style={type.title}>
                    {latest.title}
                  </Text>
                  {latest.blurb ? (
                    <Text style={type.small} numberOfLines={5}>
                      {latest.blurb}
                    </Text>
                  ) : null}
                  <Button label="Oku" onPress={() => router.push(`/reader/${latest.number}`)} />
                  <Button label="İçindekiler" variant="secondary" onPress={() => router.push(`/issue/${latest.number}`)} />
                </View>
              </View>
            ) : issues.isPending ? (
              <Loading label="Sayılar yükleniyor" />
            ) : issues.isError ? (
              <ErrorState error={issues.error} onRetry={() => void issues.refetch()} />
            ) : null}

            <View style={styles.randomCard}>
              <View style={{ flex: 1, gap: space.xs }}>
                <Text style={[type.heading, { color: colors.paper }]}>Rastgele Oku</Text>
                <Text style={[type.small, { color: colors.paper }]}>Dergiden rastgele bir sayfa açılır.</Text>
              </View>
              <Button
                label="Aç"
                loading={random.pending}
                icon={<Shuffle color={colors.onAccent} size={18} />}
                style={{ borderColor: colors.paper }}
                onPress={() => void random.run()}
              />
            </View>
            {random.error ? <Notice tone="warning">{random.error}</Notice> : null}

            <SectionHeading title="Arşiv" action={{ label: "Tüm sayılar", onPress: () => router.push("/archive") }} />
          </>
        ) : null}

        <View style={styles.search}>
          <Search color={colors.muted} size={18} />
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder="Yazı, yazar ya da konu ara"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Yazılarda ara"
            returnKeyType="search"
            style={styles.searchInput}
            maxLength={100}
          />
          {draft ? <IconButton label="Aramayı temizle" icon={<X color={colors.muted} size={18} />} onPress={() => setDraft("")} /> : null}
        </View>

        {categories.data?.value.length ? (
          <View style={{ gap: space.sm }}>
            <SectionHeading title="Kategoriler" action={{ label: "Tümü", onPress: () => router.push("/categories") }} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {categories.data.value.map((entry) => (
                <CategoryChip
                  key={entry.category}
                  name={entry.category}
                  count={entry.count}
                  active={category === entry.category}
                  onPress={() => setCategory((current) => (current === entry.category ? null : entry.category))}
                />
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.listHead}>
          <Text accessibilityRole="header" style={type.title}>
            {filtered ? "Sonuçlar" : "Son yazılar"}
          </Text>
          {filtered ? <Button label="Filtreyi temizle" variant="ghost" compact onPress={clear} /> : null}
        </View>
      </View>
    ),
    // The header only depends on these
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtered, latest, coverWidth, issues.isPending, issues.isError, random.pending, random.error, draft, categories.data, category],
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ headerTitle: () => <Wordmark />, headerRight: () => <BellButton /> }} />
      <OfflineBanner stale={stale} />
      <FlatList
        data={list}
        keyExtractor={(item) => item.slug}
        renderItem={({ item }) => <ArticleRow article={item} />}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.wine} />}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListEmptyComponent={
          articles.isPending ? (
            <Loading label="Yazılar yükleniyor" />
          ) : articles.isError ? (
            <ErrorState error={articles.error} onRetry={() => void articles.refetch()} />
          ) : filtered ? (
            <Empty title="Sonuç yok" body="Başka bir kelime deneyin ya da filtreyi kaldırın." action={{ label: "Filtreyi temizle", onPress: clear }} />
          ) : (
            <Empty title="Henüz yayımlanmış yazı yok" />
          )
        }
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          articles.isFetchingNextPage ? (
            <Loading label="Daha fazla yazı yükleniyor" />
          ) : articles.isFetchNextPageError ? (
            <Button label="Daha fazlasını yüklemeyi tekrar dene" variant="secondary" onPress={loadMore} style={{ marginTop: space.lg }} />
          ) : list.length > 0 && !articles.hasNextPage ? (
            <Body muted style={{ marginTop: space.lg, textAlign: "center" }}>
              {filtered ? "Bütün sonuçlar bu kadar." : "Bütün yazılar bu kadar."}
            </Body>
          ) : undefined
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xxl * 2, gap: 0 },
  hero: { flexDirection: "row", gap: space.lg, alignItems: "flex-start" },
  randomCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.lg,
    borderRadius: radius.lg,
    backgroundColor: colors.wine,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingLeft: space.md,
    minHeight: hitSize,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.ink, paddingVertical: space.sm },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});

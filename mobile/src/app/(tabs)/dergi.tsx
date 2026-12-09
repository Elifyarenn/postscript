/**
 * The magazine tab (C1): the newest issue, "Rastgele Oku", the categories
 * the published articles actually use, and the newest articles with search.
 * Readable without an account.
 */
import { ComposeButton } from "@/components/community/compose-button";
import { useEffect, useMemo, useState } from "react";
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from "react-native";
import { Stack, router } from "expo-router";
import { Search, Shuffle, X } from "lucide-react-native";
import type { ArticleCard } from "@/api/magazine-types";
import { BellButton, Wordmark } from "@/components/header-actions";
import { ArticleRow, CategoryTile, IssueCover, SectionHeading, sameWords } from "@/components/magazine/cards";
import { useRandomRead } from "@/components/magazine/actions";
import { flattenArticlePages, useArticlePages, useCategories, useIssues } from "@/components/magazine/queries";
import { Body, Button, Empty, ErrorState, IconButton, Loading, Notice, OfflineBanner } from "@/components/ui";
import { categoryArt } from "@/lib/category-art";
import { colors, control, fonts, gutter, radius, space, type } from "@/theme";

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
  const coverWidth = Math.min(170, Math.round(width * 0.36));
  const archive = issues.data?.value ?? [];
  // Two tiles a row; a lone last tile keeps half the width
  const categoryRows: { category: string; count: number; index: number }[][] = [];
  (categories.data?.value ?? []).forEach((entry, index) => {
    if (index % 2 === 0) categoryRows.push([]);
    categoryRows[categoryRows.length - 1]!.push({ ...entry, index });
  });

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
      <View style={{ gap: space.lg }}>
        {!filtered ? (
          <>
            {latest ? (
              <View style={styles.hero}>
                <IssueCover issue={latest} width={coverWidth} caption="none" />
                <View style={styles.heroText}>
                  <Text style={type.caps}>Yeni sayı · {String(latest.number).padStart(2, "0")}</Text>
                  <Text accessibilityRole="header" style={type.title} numberOfLines={3}>
                    {latest.title}
                  </Text>
                  {latest.theme && !sameWords(latest.theme, latest.title) ? <Text style={type.italic}>{latest.theme}</Text> : null}
                  {latest.blurb ? (
                    <Text style={type.small} numberOfLines={4}>
                      {latest.blurb}
                    </Text>
                  ) : null}
                  <View style={styles.heroButtons}>
                    <Button label="Oku" onPress={() => router.push(`/reader/${latest.number}`)} />
                    <Button label="İçindekiler" variant="secondary" onPress={() => router.push(`/issue/${latest.number}`)} />
                  </View>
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

            {archive.length > 0 ? (
              <View style={{ gap: space.sm }}>
                <SectionHeading title="Arşiv" action={{ label: "Tüm sayılar", onPress: () => router.push("/archive") }} />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.rail}>
                  {archive.map((issue) => (
                    <IssueCover key={issue.number} issue={issue} width={96} caption="number" />
                  ))}
                </ScrollView>
              </View>
            ) : null}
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
            {categoryRows.map((row) => (
              <View key={row[0]!.category} style={styles.tileRow}>
                {row.map((entry) => (
                  <CategoryTile
                    key={entry.category}
                    name={entry.category}
                    count={entry.count}
                    image={categoryArt(entry.category, entry.index)}
                    active={category === entry.category}
                    onPress={() => setCategory((current) => (current === entry.category ? null : entry.category))}
                  />
                ))}
                {row.length === 1 ? <View style={{ flex: 1 }} /> : null}
              </View>
            ))}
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
    [filtered, latest, coverWidth, archive, issues.isPending, issues.isError, random.pending, random.error, draft, categories.data, category],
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
      <ComposeButton />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: gutter, paddingTop: space.md, paddingBottom: space.xxl * 2 },
  hero: { flexDirection: "row", gap: space.md, alignItems: "flex-start" },
  heroText: { flex: 1, gap: space.xs },
  heroButtons: { gap: space.sm, marginTop: space.sm },
  // The rail scrolls to the screen edges while its first cover lines up with the text
  bleed: { marginHorizontal: -gutter },
  rail: { paddingHorizontal: gutter, gap: space.md },
  tileRow: { flexDirection: "row", gap: space.sm },
  randomCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.wine,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingLeft: space.md,
    minHeight: control.height,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.ink, paddingVertical: space.sm },
  listHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});

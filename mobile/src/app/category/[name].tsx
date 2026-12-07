/** Published articles of one category, newest first (C6). */
import { FlatList, RefreshControl, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { ArticleRow } from "@/components/magazine/cards";
import { flattenArticlePages, useArticlePages } from "@/components/magazine/queries";
import { Body, Empty, ErrorState, Loading } from "@/components/ui";
import { colors, space } from "@/theme";

export default function CategoryScreen() {
  const params = useLocalSearchParams<{ name: string }>();
  const name = typeof params.name === "string" ? params.name.slice(0, 100) : "";
  const articles = useArticlePages({ category: name });
  const list = flattenArticlePages(articles.data?.pages);
  const loadMore = () => {
    if (articles.hasNextPage && !articles.isFetchingNextPage) void articles.fetchNextPage();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: name || "Kategori" }} />
      {articles.isPending ? (
        <Loading label="Yazılar yükleniyor" />
      ) : articles.isError ? (
        <ErrorState error={articles.error} onRetry={() => void articles.refetch()} />
      ) : (
        <FlatList
          data={list}
          keyExtractor={(item) => item.slug}
          renderItem={({ item }) => <ArticleRow article={item} />}
          contentContainerStyle={{ padding: space.lg }}
          refreshControl={<RefreshControl refreshing={articles.isRefetching} onRefresh={() => void articles.refetch()} tintColor={colors.wine} />}
          ListEmptyComponent={
            <Empty title="Bu kategoride yazı yok" action={{ label: "Tüm kategoriler", onPress: () => router.replace("/categories") }} />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListFooterComponent={
            articles.isFetchingNextPage ? (
              <Loading label="Daha fazla yazı yükleniyor" />
            ) : articles.isFetchNextPageError ? (
              <Body muted>Daha fazlası yüklenemedi; aşağı kaydırarak tekrar deneyin.</Body>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

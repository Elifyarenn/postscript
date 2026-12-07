/**
 * A cursor- or page-driven list of posts with pull-to-refresh, the next page
 * on reaching the end, and the four states. Rows are keyed by post+repost so
 * a refresh never duplicates or jumps.
 */
import { type ReactElement } from "react";
import { ActivityIndicator, FlatList, RefreshControl, View } from "react-native";
import type { UseInfiniteQueryResult, InfiniteData } from "@tanstack/react-query";
import type { Post } from "@/api/types";
import { Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { colors, space } from "@/theme";
import { postKey, uniquePosts } from "./cache";
import { PostCard } from "./post-card";

type Props<TPage extends { posts: Post[] }> = {
  query: UseInfiniteQueryResult<InfiniteData<TPage>, Error>;
  header?: ReactElement | null;
  empty: { title: string; body?: string; action?: { label: string; onPress: () => void } };
};

export function PostList<TPage extends { posts: Post[] }>({ query, header, empty }: Props<TPage>) {
  const posts = query.data ? uniquePosts(query.data.pages) : [];

  if (query.isPending) {
    return (
      <View style={{ flex: 1 }}>
        {header}
        <Loading />
      </View>
    );
  }
  if (query.isError && posts.length === 0) {
    return (
      <View style={{ flex: 1 }}>
        <OfflineBanner />
        {header}
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <OfflineBanner stale={posts.length > 0} />
      <FlatList
        data={posts}
        keyExtractor={postKey}
        renderItem={({ item }) => <PostCard post={item} />}
        ListHeaderComponent={header ?? undefined}
        ListEmptyComponent={<Empty {...empty} />}
        ListFooterComponent={
          query.isFetchingNextPage ? (
            <ActivityIndicator color={colors.wine} style={{ margin: space.lg }} />
          ) : query.isError ? (
            <ErrorState error={query.error} onRetry={() => void query.fetchNextPage()} />
          ) : undefined
        }
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage && !query.isError) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl refreshing={query.isRefetching && !query.isFetchingNextPage} onRefresh={() => void query.refetch()} tintColor={colors.wine} colors={[colors.wine]} />
        }
        contentContainerStyle={{ paddingBottom: 96, flexGrow: 1 }}
      />
    </View>
  );
}

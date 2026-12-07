/** The public archive (C2): published issues, newest first, as a cover grid. */
import { FlatList, RefreshControl, Text, View, useWindowDimensions } from "react-native";
import { Stack, router } from "expo-router";
import { IssueCover } from "@/components/magazine/cards";
import { useIssues } from "@/components/magazine/queries";
import { Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { dayDate } from "@/lib/time";
import { colors, space, type } from "@/theme";

export default function ArchiveScreen() {
  const { width } = useWindowDimensions();
  const issues = useIssues();
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const itemWidth = Math.floor((width - space.lg * 2 - space.lg * (columns - 1)) / columns);

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: "Sayı arşivi" }} />
      <OfflineBanner stale={Boolean(issues.data?.staleSince)} />
      {issues.isPending ? (
        <Loading label="Arşiv yükleniyor" />
      ) : issues.isError ? (
        <ErrorState error={issues.error} onRetry={() => void issues.refetch()} />
      ) : (
        <FlatList
          key={columns}
          data={issues.data.value}
          numColumns={columns}
          keyExtractor={(issue) => String(issue.number)}
          columnWrapperStyle={columns > 1 ? { gap: space.lg } : undefined}
          contentContainerStyle={{ padding: space.lg, gap: space.xl }}
          refreshControl={<RefreshControl refreshing={issues.isRefetching} onRefresh={() => void issues.refetch()} tintColor={colors.wine} />}
          renderItem={({ item }) => (
            <View style={{ width: itemWidth, gap: space.xs }}>
              <IssueCover issue={item} width={itemWidth} />
              {item.publishedAt ? <Text style={type.small}>{dayDate(item.publishedAt)}</Text> : null}
              {item.blurb ? (
                <Text style={type.small} numberOfLines={3}>
                  {item.blurb}
                </Text>
              ) : null}
            </View>
          )}
          ListEmptyComponent={
            <Empty title="Yayımlanmış sayı yok" body="Yeni yazılar dergi sayfasında." action={{ label: "Son yazılar", onPress: () => router.navigate("/dergi") }} />
          }
        />
      )}
    </View>
  );
}

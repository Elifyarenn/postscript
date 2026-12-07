/**
 * Category browse (C6). The list comes from what published articles actually
 * use (the category is free text), never from a fixed list in the app.
 */
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useCategories } from "@/components/magazine/queries";
import { Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { colors, fonts, hitSize, space, type } from "@/theme";

export default function CategoriesScreen() {
  const categories = useCategories();
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: "Kategoriler" }} />
      <OfflineBanner stale={Boolean(categories.data?.staleSince)} />
      {categories.isPending ? (
        <Loading label="Kategoriler yükleniyor" />
      ) : categories.isError ? (
        <ErrorState error={categories.error} onRetry={() => void categories.refetch()} />
      ) : (
        <FlatList
          data={categories.data.value}
          keyExtractor={(entry) => entry.category}
          contentContainerStyle={{ padding: space.lg }}
          refreshControl={<RefreshControl refreshing={categories.isRefetching} onRefresh={() => void categories.refetch()} tintColor={colors.wine} />}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${item.category}, ${item.count} yazı`}
              onPress={() => router.push({ pathname: "/category/[name]", params: { name: item.category } })}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
            >
              <Text style={styles.name}>{item.category}</Text>
              <Text style={type.small}>{item.count} yazı</Text>
              <ChevronRight color={colors.rule} size={20} />
            </Pressable>
          )}
          ListEmptyComponent={<Empty title="Henüz kategori yok" action={{ label: "Dergiye dön", onPress: () => router.navigate("/dergi") }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: hitSize + 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  name: { flex: 1, fontFamily: fonts.display, fontSize: 19, color: colors.ink },
});

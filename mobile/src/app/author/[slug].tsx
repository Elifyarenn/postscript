/** A public byline page: pen name, bio, links and published articles. No personal data. */
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { ExternalLink } from "lucide-react-native";
import { openMagazineLink } from "@/components/magazine/actions";
import { useAuthor } from "@/components/magazine/queries";
import { Empty, ErrorState, Loading, OfflineBanner } from "@/components/ui";
import { dayDate } from "@/lib/time";
import { colors, fonts, hitSize, space, type } from "@/theme";

export default function AuthorScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const author = useAuthor(slug);

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: author.data?.value.name ?? "Yazar" }} />
      <OfflineBanner stale={Boolean(author.data?.staleSince)} />
      {author.isPending ? (
        <Loading label="Yazar yükleniyor" />
      ) : author.isError ? (
        <ErrorState error={author.error} onRetry={() => void author.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: space.lg, gap: space.lg }}
          refreshControl={<RefreshControl refreshing={author.isRefetching} onRefresh={() => void author.refetch()} tintColor={colors.wine} />}
        >
          <Text style={type.caps}>Yazar</Text>
          <Text accessibilityRole="header" style={type.display}>
            {author.data.value.name}
          </Text>
          {author.data.value.bio ? <Text style={type.body}>{author.data.value.bio}</Text> : null}
          {author.data.value.socialLinks ? (
            <View style={styles.links}>
              {Object.entries(author.data.value.socialLinks).map(([platform, url]) => (
                <Pressable key={platform} accessibilityRole="link" accessibilityLabel={`${platform} bağlantısı`} onPress={() => openMagazineLink(url)} style={styles.link}>
                  <ExternalLink color={colors.accent} size={16} />
                  <Text style={styles.linkText}>{platform}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <Text accessibilityRole="header" style={type.title}>
            Yazılar
          </Text>
          {author.data.value.articles.length === 0 ? (
            <Empty title="Henüz yayımlanmış yazı yok" />
          ) : (
            author.data.value.articles.map((article) => (
              <Pressable
                key={article.slug}
                accessibilityRole="link"
                accessibilityLabel={article.title}
                onPress={() => router.push(`/article/${article.slug}`)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.rowTitle}>{article.title}</Text>
                <Text style={type.small}>
                  {[article.issueNumber ? `Sayı ${String(article.issueNumber).padStart(2, "0")}` : null, dayDate(article.publishedAt)].filter(Boolean).join(" · ")}
                </Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  links: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  link: { flexDirection: "row", alignItems: "center", gap: space.xs, minHeight: hitSize, paddingHorizontal: space.sm },
  linkText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.accent, textTransform: "capitalize" },
  row: { paddingVertical: space.md, gap: 2, minHeight: hitSize, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowTitle: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.ink },
});

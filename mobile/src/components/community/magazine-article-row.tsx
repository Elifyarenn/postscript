/**
 * One magazine article in a community place: a profile's or a category
 * community's "Dergi Yazıları" tab (D-405). Opens the article in the app.
 */
import { Pressable, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import type { ProfileArticle } from "@/api/types";
import { colors, fonts, hitSize, space } from "@/theme";

export function MagazineArticleRow({ article }: { article: ProfileArticle }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${article.title}, Sayı ${article.issueNumber}`}
      onPress={() => router.push(`/article/${article.slug}`)}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}
    >
      <Text style={styles.title}>{article.title}</Text>
      <Text style={styles.meta}>
        Sayı {article.issueNumber} · {article.issueTitle}
        {article.category ? ` · ${article.category}` : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: hitSize,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: 2,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  title: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  meta: { fontFamily: fonts.body, fontSize: 13, color: colors.muted },
});

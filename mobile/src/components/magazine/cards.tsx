/** Article rows, issue covers and category chips, in the magazine's look. */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { imageSource } from "@/api/client";
import type { ArticleCard, IssueCard } from "@/api/magazine-types";
import { dayDate, fullDate } from "@/lib/time";
import { colors, fonts, hitSize, radius, space, type } from "@/theme";
import { coverPath, useIssues } from "./queries";

export function ArticleRow({ article }: { article: ArticleCard }) {
  const meta = [article.authorName, dayDate(article.publishedAt)].filter(Boolean).join(" · ");
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${article.title}${article.authorName ? `, ${article.authorName}` : ""}`}
      accessibilityHint={article.publishedAt ? `Yayın tarihi ${fullDate(article.publishedAt)}` : undefined}
      onPress={() => router.push(`/article/${article.slug}`)}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      {article.category ? <Text style={type.caps}>{article.category}</Text> : null}
      <Text style={styles.rowTitle} maxFontSizeMultiplier={1.6}>
        {article.title}
      </Text>
      {article.summary ? (
        <Text style={type.small} numberOfLines={3}>
          {article.summary}
        </Text>
      ) : null}
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
    </Pressable>
  );
}

/**
 * `caption`: "full" adds number, title and theme under the cover; "number"
 * only the issue number (the archive rail); "none" leaves the cover alone, for
 * places that already print the title beside it.
 */
export function IssueCover({
  issue,
  width,
  onPress,
  caption = "full",
}: {
  issue: IssueCard;
  width: number;
  onPress?: () => void;
  caption?: "full" | "number" | "none";
}) {
  const source = imageSource(coverPath(issue));
  const height = Math.round(width * (3508 / 2480));
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Sayı ${issue.number}: ${issue.title}${issue.theme ? `, tema ${issue.theme}` : ""}`}
      onPress={onPress ?? (() => router.push(`/issue/${issue.number}`))}
      style={({ pressed }) => [{ width, gap: space.xs }, pressed && { opacity: 0.8 }]}
    >
      <View style={[styles.cover, { width, height }]}>
        {source ? (
          <Image source={source} style={{ width, height }} contentFit="cover" transition={200} accessibilityIgnoresInvertColors />
        ) : (
          <View style={styles.coverFallback}>
            <Text style={styles.coverNumber}>{String(issue.number).padStart(2, "0")}</Text>
          </View>
        )}
      </View>
      {caption !== "none" ? <Text style={type.caps}>Sayı {String(issue.number).padStart(2, "0")}</Text> : null}
      {caption === "full" ? (
        <Text style={styles.coverTitle} numberOfLines={2}>
          {issue.title}
        </Text>
      ) : null}
      {caption === "full" && issue.theme && !sameWords(issue.theme, issue.title) ? (
        <Text style={type.small} numberOfLines={1}>
          {issue.theme}
        </Text>
      ) : null}
    </Pressable>
  );
}

/** "GOTHIC" and "Gothic" say the same thing; printing both repeats the title. */
export function sameWords(a: string, b: string): boolean {
  return a.trim().toLocaleLowerCase("tr") === b.trim().toLocaleLowerCase("tr");
}

/** A category as on the website: its photo, darkened, with the name and count on it. */
export function CategoryTile({
  name,
  count,
  image,
  active,
  onPress,
}: {
  name: string;
  count?: number;
  image: number;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={count !== undefined ? `${name}, ${count} yazı` : name}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, active && styles.tileActive, pressed && { opacity: 0.85 }]}
    >
      <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <View style={styles.tileShade} />
      <Text style={styles.tileName} numberOfLines={2} maxFontSizeMultiplier={1.4}>
        {name}
      </Text>
      {count !== undefined ? <Text style={styles.tileCount}>{count} yazı</Text> : null}
    </Pressable>
  );
}

export function CategoryChip({ name, count, active, onPress }: { name: string; count?: number; active?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      accessibilityLabel={count !== undefined ? `${name}, ${count} yazı` : name}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && { opacity: 0.75 }]}
    >
      <Text style={[styles.chipText, active && { color: colors.onAccent }]}>
        {name}
        {count !== undefined ? ` · ${count}` : ""}
      </Text>
    </Pressable>
  );
}

export function SectionHeading({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.sectionHead}>
      <Text accessibilityRole="header" style={type.title}>
        {title}
      </Text>
      {action ? (
        <Pressable accessibilityRole="link" onPress={action.onPress} hitSlop={8} style={styles.sectionAction}>
          <Text style={styles.sectionActionText}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingVertical: space.md,
    gap: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
    minHeight: hitSize,
  },
  rowTitle: { fontFamily: fonts.display, fontSize: 20, lineHeight: 26, color: colors.ink },
  meta: { fontFamily: fonts.italic, fontSize: 16, color: colors.muted },
  cover: { backgroundColor: colors.night, borderRadius: radius.sm, overflow: "hidden" },
  coverFallback: { flex: 1, alignItems: "center", justifyContent: "center" },
  coverNumber: { fontFamily: fonts.displayBold, fontSize: 48, color: colors.paper },
  coverTitle: { fontFamily: fonts.bodySemi, fontSize: 14, lineHeight: 19, color: colors.ink },
  chip: {
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.rule,
    justifyContent: "center",
    marginRight: space.sm,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { fontFamily: fonts.body, fontSize: 14, color: colors.ink },
  tile: { flex: 1, height: 92, borderRadius: radius.md, overflow: "hidden", justifyContent: "flex-end", padding: space.sm + 2, backgroundColor: colors.night },
  tileActive: { borderWidth: 2, borderColor: colors.accent },
  tileShade: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(54, 11, 19, 0.5)" },
  tileName: { fontFamily: fonts.display, fontSize: 16, lineHeight: 20, color: colors.paper },
  tileCount: { ...type.meta, color: colors.paper },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  sectionAction: { minHeight: hitSize, justifyContent: "center", paddingLeft: space.sm },
  sectionActionText: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.accent },
});

/**
 * The newest issue's cover and a way into its reader, above the community
 * screens (D-412). Follows the issue list, so a new issue replaces it by itself.
 */
export function LatestIssueBanner() {
  const issues = useIssues();
  const latest =
    issues.data?.value.filter((issue) => issue.publishedAt).reduce<IssueCard | null>((best, issue) => (!best || issue.number > best.number ? issue : best), null) ?? null;
  if (!latest) return null;
  const source = imageSource(coverPath(latest));
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Son sayı: Sayı ${latest.number}, ${latest.title}. Okumaya başla`}
      onPress={() => router.push(`/reader/${latest.number}`)}
      style={({ pressed }) => [bannerStyles.banner, pressed && { opacity: 0.9 }]}
    >
      {source ? <Image source={source} style={bannerStyles.cover} contentFit="cover" accessibilityIgnoresInvertColors /> : <View style={bannerStyles.cover} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={bannerStyles.kicker}>Son sayı</Text>
        <Text style={bannerStyles.title} numberOfLines={2}>
          Sayı {latest.number} · {latest.title}
        </Text>
        {latest.theme ? (
          <Text style={bannerStyles.theme} numberOfLines={1}>
            {latest.theme}
          </Text>
        ) : null}
      </View>
      <Text style={bannerStyles.cta}>Oku ›</Text>
    </Pressable>
  );
}

const bannerStyles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: space.md, backgroundColor: colors.night, paddingHorizontal: space.lg, paddingVertical: space.sm },
  cover: { width: 44, height: Math.round(44 * (3508 / 2480)), borderRadius: 3, backgroundColor: colors.strip },
  kicker: { color: colors.paper, fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 1.2, textTransform: "uppercase", opacity: 0.8 },
  title: { color: colors.onAccent, fontFamily: fonts.display, fontSize: 16, lineHeight: 20 },
  theme: { color: colors.paper, fontFamily: fonts.body, fontSize: 12, opacity: 0.8 },
  cta: { color: colors.onAccent, fontFamily: fonts.bodySemi, fontSize: 14, paddingLeft: space.sm },
});

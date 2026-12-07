/**
 * An issue's front door (C3): cover, theme, "Oku", a resume button when this
 * phone remembers a page, and the contents in issue order.
 */
import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Stack, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Share2 } from "lucide-react-native";
import type { ReaderPosition } from "@/api/magazine-types";
import { IssueCover } from "@/components/magazine/cards";
import { IssueDownload } from "@/components/magazine/issue-download";
import { useIssue, useIssues } from "@/components/magazine/queries";
import { Button, Empty, ErrorState, IconButton, Loading, OfflineBanner } from "@/components/ui";
import { webUrlFor } from "@/lib/links";
import { getJson, keys } from "@/lib/storage";
import { dayDate } from "@/lib/time";
import { colors, fonts, hitSize, space, type } from "@/theme";

export default function IssueScreen() {
  const params = useLocalSearchParams<{ number: string }>();
  const number = Number(params.number);
  const { width } = useWindowDimensions();
  const issue = useIssue(number);
  const issues = useIssues();
  const card = issues.data?.value.find((entry) => entry.number === number) ?? null;
  const [saved, setSaved] = useState<ReaderPosition | null>(null);

  // Re-read on every visit: the reader may have moved on since
  useFocusEffect(
    useCallback(() => {
      if (Number.isInteger(number)) void getJson<ReaderPosition>(keys.readerPosition(number)).then(setSaved);
    }, [number]),
  );

  const title = Number.isInteger(number) ? `Sayı ${String(number).padStart(2, "0")}` : "Sayı";

  if (!Number.isInteger(number) || number < 1) {
    return <Empty title="Sayı bulunamadı" action={{ label: "Arşive dön", onPress: () => router.replace("/archive") }} />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen
        options={{
          title,
          headerRight: () => (
            <IconButton
              label="Sayıyı paylaş"
              icon={<Share2 color={colors.onAccent} size={20} />}
              onPress={() => void Share.share({ message: webUrlFor({ kind: "issue", id: String(number) }) })}
            />
          ),
        }}
      />
      <OfflineBanner stale={Boolean(issue.data?.staleSince)} />
      {issue.isPending ? (
        <Loading label="Sayı yükleniyor" />
      ) : issue.isError ? (
        <ErrorState error={issue.error} onRetry={() => void issue.refetch()} />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={issue.isRefetching} onRefresh={() => void issue.refetch()} tintColor={colors.wine} />}
        >
          <View style={styles.hero}>
            {card ? <IssueCover issue={card} width={Math.min(240, Math.round(width * 0.45))} onPress={() => router.push(`/reader/${number}`)} /> : null}
            <View style={{ flex: 1, gap: space.sm }}>
              <Text style={type.caps}>{title}</Text>
              <Text accessibilityRole="header" style={type.display}>
                {issue.data.value.title}
              </Text>
              {issue.data.value.theme ? <Text style={type.italic}>{issue.data.value.theme}</Text> : null}
              {issue.data.value.publishedAt ? <Text style={type.small}>{dayDate(issue.data.value.publishedAt)}</Text> : null}
            </View>
          </View>
          {card?.blurb ? <Text style={type.body}>{card.blurb}</Text> : null}

          <View style={{ gap: space.sm }}>
            <Button label="Oku" onPress={() => router.push(`/reader/${number}`)} />
            {saved ? (
              <Button
                label={`Kaldığın yerden devam et (sayfa ${saved.index + 1})`}
                variant="secondary"
                onPress={() => router.push(`/reader/${number}?s=${saved.pageId}`)}
              />
            ) : null}
          </View>

          <IssueDownload issue={number} />

          <Text accessibilityRole="header" style={type.title}>
            İçindekiler
          </Text>
          {issue.data.value.articles.length === 0 ? (
            <Text style={type.small}>Bu sayının yazıları henüz listelenmedi.</Text>
          ) : (
            issue.data.value.articles.map((article, index) => (
              <Pressable
                key={article.slug}
                accessibilityRole="link"
                accessibilityLabel={`${article.title}${article.author ? `, ${article.author}` : ""}`}
                onPress={() => router.push(`/article/${article.slug}`)}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
              >
                <Text style={styles.order}>{String(article.order ?? index + 1).padStart(2, "0")}</Text>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowTitle}>{article.title}</Text>
                  {article.author ? <Text style={type.italic}>{article.author}</Text> : null}
                  {article.summary ? (
                    <Text style={type.small} numberOfLines={2}>
                      {article.summary}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  hero: { flexDirection: "row", gap: space.lg, alignItems: "flex-start" },
  row: {
    flexDirection: "row",
    gap: space.md,
    paddingVertical: space.md,
    minHeight: hitSize,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  order: { fontFamily: fonts.display, fontSize: 20, color: colors.rule, minWidth: 32 },
  rowTitle: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, color: colors.ink },
});

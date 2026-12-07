/**
 * A page without a designed picture: its words, blocks, picks and playlist,
 * drawn natively. Audio and video never play by themselves; a media block is
 * a link the reader chooses to open.
 */
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { imageSource } from "@/api/client";
import type { PageBlock, Quiz, ReaderPageData } from "@/api/magazine-types";
import { Button } from "@/components/ui";
import { htmlToBlocks } from "@/lib/html-text";
import { webUrlFor } from "@/lib/links";
import { colors, fonts, hitSize, radius, space, type } from "@/theme";
import { openMagazineLink } from "./actions";
import { pageLabel, sizedPicture } from "./reader-logic";
import { TextBlocks } from "./text-blocks";

export function TextPage({
  page,
  issueNumber,
  total,
  width,
  height,
  quizzes,
  onOpenQuiz,
  onTap,
}: {
  page: ReaderPageData;
  issueNumber: number;
  total: number;
  width: number;
  height: number;
  quizzes: Quiz[];
  onOpenQuiz: (quiz: Quiz) => void;
  onTap: () => void;
}) {
  const body = useMemo(() => htmlToBlocks(page.bodyHtml), [page.bodyHtml]);
  const articleBody = useMemo(() => htmlToBlocks(page.article?.bodyHtml), [page.article?.bodyHtml]);
  const dark = page.template === "cover" || page.template === "back_cover" || page.template === "ps_closing";
  const ink = dark ? colors.paper : colors.ink;

  return (
    <ScrollView
      style={{ width, height, backgroundColor: dark ? colors.night : colors.page }}
      contentContainerStyle={styles.content}
      accessibilityLabel={pageLabel(page, total)}
    >
      <Pressable onPress={onTap} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.tapZone} />
      {page.section ? <Text style={[type.caps, dark && { color: colors.paper }]}>{page.section}</Text> : null}
      {page.heading ? (
        <Text accessibilityRole="header" style={[type.display, { color: ink }]}>
          {page.heading}
        </Text>
      ) : null}
      {page.standfirst ? <Text style={[type.italic, { color: dark ? colors.paper : colors.muted }]}>{page.standfirst}</Text> : null}
      {page.byline ? <Text style={[styles.byline, { color: ink }]}>{page.byline}</Text> : null}
      {body.length ? <TextBlocks blocks={body} light={dark} /> : null}
      {page.article ? (
        <View style={{ gap: space.md }}>
          {articleBody.length ? <TextBlocks blocks={articleBody} light={dark} /> : null}
          {page.article.slug ? (
            <Button label={`Yazıyı aç: ${page.article.title}`} variant="secondary" onPress={() => router.push(`/article/${page.article!.slug}`)} />
          ) : null}
        </View>
      ) : null}
      {page.blocks.map((block, index) => (
        <BlockView key={index} block={block} page={page} issueNumber={issueNumber} quizzes={quizzes} onOpenQuiz={onOpenQuiz} dark={dark} />
      ))}
      {page.extras?.picks.length ? (
        <View style={{ gap: space.md }}>
          {page.extras.picks.map((pick, index) => (
            <View key={index} style={styles.card}>
              <Text style={type.caps}>{pick.kind}</Text>
              <Text style={type.heading}>{pick.title}</Text>
              <Text style={type.small}>
                {pick.credit} · {pick.year}
              </Text>
              <Text style={type.body}>{pick.text}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {page.extras?.playlist ? (
        <View style={styles.card}>
          <Text style={type.heading}>{page.extras.playlist.name ?? "Çalma listesi"}</Text>
          {page.extras.playlist.tracks.map((track, index) => (
            <Text key={index} style={type.body}>
              {index + 1}. {track.title} — {track.artist} ({track.duration})
            </Text>
          ))}
        </View>
      ) : null}
      {page.caption ? <Text style={[type.small, dark && { color: colors.paper }]}>{page.caption}</Text> : null}
      {page.transcript ? (
        <View style={styles.card}>
          <Text style={type.caps}>Sayfa metni</Text>
          <Text selectable style={type.body}>
            {page.transcript}
          </Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

function BlockView({
  block,
  page,
  issueNumber,
  quizzes,
  onOpenQuiz,
  dark,
}: {
  block: PageBlock;
  page: ReaderPageData;
  issueNumber: number;
  quizzes: Quiz[];
  onOpenQuiz: (quiz: Quiz) => void;
  dark: boolean;
}) {
  switch (block.kind) {
    case "aside":
      return block.title || block.body ? (
        <View style={styles.card}>
          {block.title ? <Text style={type.heading}>{block.title}</Text> : null}
          {block.body ? <Text style={type.body}>{block.body}</Text> : null}
        </View>
      ) : null;
    case "quote":
      return block.text ? (
        <View style={[styles.quote, { borderLeftColor: dark ? colors.paper : colors.rule }]}>
          <Text style={[type.italic, { fontSize: 22, lineHeight: 28, color: dark ? colors.paper : colors.ink }]}>“{block.text}”</Text>
          {block.source ? <Text style={type.small}>— {block.source}</Text> : null}
        </View>
      ) : null;
    case "media":
      return block.url ? (
        <Button
          label={`${block.media === "video" ? "Videoyu aç" : "Sesi aç"}${block.title ? `: ${block.title}` : ""}`}
          variant="secondary"
          onPress={() => openMagazineLink(block.url)}
        />
      ) : null;
    case "zoom":
      return block.mediaId ? <BlockPicture url={page.mediaUrls[block.mediaId]} caption={block.caption} /> : null;
    case "gallery":
      return (
        <View style={{ gap: space.md }}>
          {block.mediaIds.map((id) => (
            <BlockPicture key={id} url={page.mediaUrls[id]} caption={null} />
          ))}
          {block.caption ? <Text style={type.small}>{block.caption}</Text> : null}
        </View>
      );
    case "quiz":
      return <InlineQuestion block={block} />;
    case "test": {
      const quiz = quizzes.find((candidate) => candidate.id === block.quizId);
      return quiz ? <Button label={`Testi çöz: ${quiz.title}`} onPress={() => onOpenQuiz(quiz)} /> : null;
    }
    case "game":
      return (
        <View style={styles.card}>
          <Text style={type.heading}>Oyun</Text>
          <Text style={type.body}>Bu sayfadaki oyun şimdilik web okuyucusunda oynanabiliyor.</Text>
          {/* Straight to the browser: the app's link handling would bring this address back here */}
          <Button
            label="Web'de aç"
            variant="secondary"
            onPress={() => void WebBrowser.openBrowserAsync(webUrlFor({ kind: "reader", id: String(issueNumber), page: page.id })).catch(() => {})} />
        </View>
      );
    default:
      return null;
  }
}

function BlockPicture({ url, caption }: { url: string | undefined; caption: string | null }) {
  const source = imageSource(sizedPicture(url, 1280));
  if (!source) return null;
  return (
    <View style={{ gap: space.xs }}>
      <Image source={source} style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.sm }} contentFit="contain" accessibilityLabel={caption ?? "Sayfa görseli"} />
      {caption ? <Text style={type.small}>{caption}</Text> : null}
    </View>
  );
}

/** A one-question block: its answer travels with the page by design (D-234), so it is checked here. */
function InlineQuestion({ block }: { block: Extract<PageBlock, { kind: "quiz" }> }) {
  const [chosen, setChosen] = useState<number | null>(null);
  if (!block.question || block.options.length === 0) return null;
  return (
    <View style={styles.card} accessibilityRole="radiogroup" accessibilityLabel={block.question}>
      <Text style={type.heading}>{block.question}</Text>
      {block.options.map((option, index) => {
        const picked = chosen === index;
        const right = chosen !== null && block.answer === index;
        return (
          <Pressable
            key={index}
            accessibilityRole="radio"
            accessibilityState={{ checked: picked }}
            accessibilityLabel={`${option}${right ? ", doğru cevap" : picked && chosen !== block.answer ? ", yanlış" : ""}`}
            onPress={() => setChosen(index)}
            style={[styles.option, picked && { borderColor: colors.accent, borderWidth: 2 }, right && { borderColor: colors.success, borderWidth: 2 }]}
          >
            <Text style={type.body}>
              {right ? "✓ " : picked && chosen !== block.answer ? "✗ " : ""}
              {option}
            </Text>
          </Pressable>
        );
      })}
      {chosen !== null && block.explanation ? <Text style={type.small}>{block.explanation}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.xl, paddingTop: space.xxl * 2, gap: space.lg, paddingBottom: space.xxl * 3 },
  tapZone: { position: "absolute", left: 0, right: 0, top: 0, height: space.xxl * 2 },
  byline: { fontFamily: fonts.bodySemi, fontSize: 15 },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: space.lg, gap: space.sm },
  quote: { borderLeftWidth: 3, paddingLeft: space.md, gap: space.xs },
  option: { minHeight: hitSize, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: space.md, justifyContent: "center" },
});

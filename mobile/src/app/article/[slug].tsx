/**
 * An article (C5). Anyone can read it; saving and commenting go through the
 * sign-in gate, and an unsent comment is kept as a draft across it. A
 * withdrawn article says so plainly (410) instead of looking missing.
 */
import { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AArrowDown, AArrowUp, Bookmark, BookmarkCheck, BookOpen, Copy, Flag, Share2 } from "lucide-react-native";
import { api, errorMessage, isApiError } from "@/api/client";
import type { ArticleResponse, Comment } from "@/api/magazine-types";
import type { Cached } from "@/components/magazine/queries";
import { useArticle } from "@/components/magazine/queries";
import { TextBlocks } from "@/components/magazine/text-blocks";
import { Body, Button, ErrorState, IconButton, Loading, Notice, OfflineBanner } from "@/components/ui";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { htmlToBlocks, htmlToPlainText } from "@/lib/html-text";
import { appRouteFor, webUrlFor } from "@/lib/links";
import { useSession } from "@/lib/session";
import { getJson, keys, removeKey, setJson } from "@/lib/storage";
import { dayDate, fullDate, relativeTime } from "@/lib/time";
import { colors, fonts, hitSize, radius, space, type } from "@/theme";

const SCALES = [0.9, 1, 1.15, 1.3, 1.5] as const;
const MAX_COMMENT = 2000;

export default function ArticleScreen() {
  const params = useLocalSearchParams<{ slug: string }>();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const article = useArticle(slug);
  const [scaleIndex, setScaleIndex] = useState(1);

  useEffect(() => {
    void getJson<number>(keys.articleFontScale).then((stored) => {
      if (typeof stored === "number" && stored >= 0 && stored < SCALES.length) setScaleIndex(stored);
    });
  }, []);

  const changeScale = (delta: number) => {
    setScaleIndex((current) => {
      const next = Math.max(0, Math.min(SCALES.length - 1, current + delta));
      void setJson(keys.articleFontScale, next);
      return next;
    });
  };

  if (article.isPending) {
    return (
      <Shell>
        <Loading label="Yazı yükleniyor" />
      </Shell>
    );
  }
  if (article.isError) {
    const gone = isApiError(article.error) && article.error.code === "gone";
    return (
      <Shell>
        {gone ? (
          <View style={{ padding: space.xl, gap: space.md }}>
            <Text accessibilityRole="header" style={type.title}>
              Bu yazı geri çekildi
            </Text>
            <Body muted>Yazı yayından kaldırıldığı için artık okunamıyor.</Body>
            <Button label="Dergiye dön" variant="secondary" onPress={() => router.navigate("/dergi")} />
          </View>
        ) : (
          <ErrorState error={article.error} onRetry={() => void article.refetch()} />
        )}
      </Shell>
    );
  }

  return <ArticleView slug={slug} data={article.data} refreshing={article.isRefetching} onRefresh={() => void article.refetch()} scale={SCALES[scaleIndex]!} onScale={changeScale} scaleIndex={scaleIndex} />;
}

function Shell({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: title ?? "Yazı" }} />
      {children}
    </View>
  );
}

function ArticleView({
  slug,
  data,
  refreshing,
  onRefresh,
  scale,
  scaleIndex,
  onScale,
}: {
  slug: string;
  data: Cached<ArticleResponse>;
  refreshing: boolean;
  onRefresh: () => void;
  scale: number;
  scaleIndex: number;
  onScale: (delta: number) => void;
}) {
  const { article, comments, bookmarked } = data.value;
  const { signedIn } = useSession();
  const requireAuth = useRequireAuth();
  const queryClient = useQueryClient();
  const body = useMemo(() => htmlToBlocks(article.html), [article.html]);
  const references = useMemo(() => htmlToBlocks(article.referencesHtml), [article.referencesHtml]);
  const [copied, setCopied] = useState(false);
  const returnTo = `/article/${slug}`;
  const queryKey = ["magazine", "article", slug, signedIn];

  const bookmark = useMutation({
    mutationFn: (on: boolean) => api(`/magazine/articles/${encodeURIComponent(slug)}/bookmark`, { method: on ? "POST" : "DELETE" }),
    onMutate: async (on) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<Cached<ArticleResponse>>(queryKey);
      if (previous) queryClient.setQueryData(queryKey, { ...previous, value: { ...previous.value, bookmarked: on } });
      return { previous };
    },
    // An optimistic change that failed is put back
    onError: (_error, _on, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: ["bookmarks"] }),
  });

  // The byline links only where the server says (the assigned community profile, D-405); never the pen-name page
  const authorRoute = appRouteFor(article.authorHref);
  const meta = [article.category, dayDate(article.publishedAt)].filter(Boolean).join(" · ");

  const share = () => void Share.share({ title: article.title, message: `${article.title}\n${webUrlFor({ kind: "article", id: article.slug })}` });
  const copy = async () => {
    await Clipboard.setStringAsync(`${article.title}\n\n${htmlToPlainText(article.html)}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen
        options={{
          title: article.category ?? "Yazı",
          headerRight: () => (
            <View style={{ flexDirection: "row" }}>
              <IconButton
                label={bookmarked ? "Kaydedilenlerden çıkar" : "Kaydet"}
                icon={bookmarked ? <BookmarkCheck color={colors.onAccent} size={21} /> : <Bookmark color={colors.onAccent} size={21} />}
                disabled={bookmark.isPending}
                onPress={() => {
                  if (requireAuth(returnTo)) bookmark.mutate(!bookmarked);
                }}
              />
              <IconButton label="Paylaş" icon={<Share2 color={colors.onAccent} size={21} />} onPress={share} />
            </View>
          ),
        }}
      />
      <OfflineBanner stale={data.staleSince !== null} />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.wine} />}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        {meta ? <Text style={type.caps}>{meta}</Text> : null}
        <Text accessibilityRole="header" selectable style={[type.display, { fontSize: 30 * Math.min(scale, 1.2), lineHeight: 36 * Math.min(scale, 1.2) }]}>
          {article.title}
        </Text>
        {article.summary ? <Text style={[type.italic, { fontSize: 19 * scale, lineHeight: 26 * scale }]}>{article.summary}</Text> : null}
        <View style={styles.byline}>
          {article.author ? (
            authorRoute ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Yazar: ${article.author.name}`} onPress={() => router.push(authorRoute as never)} style={styles.inlineLink}>
                <Text style={styles.linkText}>{article.author.name}</Text>
              </Pressable>
            ) : (
              <Text style={styles.bylineText}>{article.author.name}</Text>
            )
          ) : null}
          {article.issueNumber ? (
            <Pressable accessibilityRole="link" accessibilityLabel={`Sayı ${article.issueNumber}`} onPress={() => router.push(`/issue/${article.issueNumber}`)} style={styles.inlineLink}>
              <Text style={styles.linkText}>
                Sayı {String(article.issueNumber).padStart(2, "0")}
                {article.issueTitle ? ` · ${article.issueTitle}` : ""}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {article.publishedAt ? <Text style={type.small}>{fullDate(article.publishedAt)}</Text> : null}

        <View style={styles.tools}>
          {article.reader && article.issueNumber ? (
            <Button
              label="Sayıda oku"
              compact
              icon={<BookOpen color={colors.onAccent} size={18} />}
              onPress={() => router.push(`/reader/${article.issueNumber}?s=${article.reader!.pageId}`)}
            />
          ) : null}
          <View style={{ flex: 1 }} />
          <IconButton label="Yazıyı küçült" disabled={scaleIndex === 0} icon={<AArrowDown color={colors.accent} size={22} />} onPress={() => onScale(-1)} />
          <IconButton label="Yazıyı büyüt" disabled={scaleIndex === SCALES.length - 1} icon={<AArrowUp color={colors.accent} size={22} />} onPress={() => onScale(1)} />
          <IconButton label={copied ? "Kopyalandı" : "Metni kopyala"} icon={<Copy color={colors.accent} size={20} />} onPress={() => void copy()} />
        </View>
        {copied ? (
          <Text style={type.small} accessibilityLiveRegion="polite">
            Metin panoya kopyalandı.
          </Text>
        ) : null}

        <TextBlocks blocks={body} scale={scale} />

        {references.length ? (
          <View style={styles.references}>
            <Text accessibilityRole="header" style={type.heading}>
              Kaynaklar
            </Text>
            <TextBlocks blocks={references} scale={Math.max(0.85, scale * 0.85)} />
          </View>
        ) : null}

        {article.author?.bio ? (
          <View style={styles.bio}>
            <Text style={type.caps}>Yazar hakkında</Text>
            <Text style={type.body}>{article.author.bio}</Text>
          </View>
        ) : null}

        <Comments slug={slug} comments={comments} signedIn={signedIn} offline={data.staleSince !== null} />
      </ScrollView>
    </View>
  );
}

function Comments({ slug, comments, signedIn, offline }: { slug: string; comments: Comment[] | null; signedIn: boolean; offline: boolean }) {
  const requireAuth = useRequireAuth();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const draftKey = keys.draft(`comment.${slug}`);
  const returnTo = `/article/${slug}`;

  useEffect(() => {
    void getJson<string>(draftKey).then((stored) => {
      if (stored) setDraft(stored);
    });
  }, [draftKey]);

  const changeDraft = (text: string) => {
    setDraft(text);
    void (text ? setJson(draftKey, text) : removeKey(draftKey));
  };

  const send = useMutation({
    mutationFn: (body: string) => api<{ id: string }>(`/magazine/articles/${encodeURIComponent(slug)}/comments`, { method: "POST", body: { body } }),
    onSuccess: () => {
      setDraft("");
      void removeKey(draftKey);
      void queryClient.invalidateQueries({ queryKey: ["magazine", "article", slug] });
    },
  });

  const trimmed = draft.trim();

  return (
    <View style={styles.comments}>
      <Text accessibilityRole="header" style={type.title}>
        Yorumlar
      </Text>
      {!signedIn ? (
        <View style={{ gap: space.sm }}>
          <Body muted>Yorumları görmek ve yorum yazmak için giriş yapın.</Body>
          <Button label="Giriş yap" variant="secondary" onPress={() => requireAuth(returnTo)} />
        </View>
      ) : comments === null ? (
        <Body muted>{offline ? "Yorumlar çevrimdışıyken gösterilmiyor." : "Yorumlar yüklenemedi."}</Body>
      ) : comments.length === 0 ? (
        <Body muted>İlk yorumu siz yazın.</Body>
      ) : (
        comments.map((comment) => (
          <View key={comment.id} style={styles.comment}>
            <View style={styles.commentHead}>
              <Text style={styles.commentAuthor}>{comment.authorName ?? "Üye"}</Text>
              <Text style={type.small} accessibilityLabel={fullDate(comment.createdAt)}>
                {relativeTime(comment.createdAt)}
              </Text>
              <View style={{ flex: 1 }} />
              <IconButton
                label="Yorumu bildir"
                icon={<Flag color={colors.muted} size={16} />}
                onPress={() => router.push({ pathname: "/report", params: { target: "comment", id: comment.id } })}
              />
            </View>
            <Text selectable style={type.body}>
              {comment.body}
            </Text>
          </View>
        ))
      )}

      {signedIn ? (
        <View style={{ gap: space.sm }}>
          <TextInput
            value={draft}
            onChangeText={changeDraft}
            placeholder="Yorumunuzu yazın"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Yorum"
            multiline
            maxLength={MAX_COMMENT + 100}
            style={styles.composer}
            editable={!send.isPending}
          />
          <Text style={[type.small, trimmed.length > MAX_COMMENT && { color: colors.danger }]}>{MAX_COMMENT - trimmed.length} karakter kaldı</Text>
          {send.isError ? <Notice tone="danger">{errorMessage(send.error)}</Notice> : null}
          {send.isSuccess ? <Notice tone="success">Yorumunuz gönderildi.</Notice> : null}
          <Button
            label="Gönder"
            loading={send.isPending}
            disabled={!trimmed || trimmed.length > MAX_COMMENT || offline}
            onPress={() => {
              if (requireAuth(returnTo)) send.mutate(trimmed);
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 3 },
  byline: { flexDirection: "row", flexWrap: "wrap", gap: space.md, alignItems: "center" },
  bylineText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.ink },
  inlineLink: { minHeight: hitSize, justifyContent: "center" },
  linkText: { fontFamily: fonts.bodySemi, fontSize: 16, color: colors.accent, textDecorationLine: "underline" },
  tools: { flexDirection: "row", alignItems: "center", gap: space.xs, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.line, paddingVertical: space.xs },
  references: { gap: space.sm, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: space.lg },
  bio: { gap: space.sm, backgroundColor: colors.surface, padding: space.lg, borderRadius: radius.md },
  comments: { gap: space.md, borderTopWidth: 1, borderTopColor: colors.rule, paddingTop: space.lg },
  comment: { gap: space.xs, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  commentHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  commentAuthor: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.ink },
  composer: {
    minHeight: 100,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    padding: space.md,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
    textAlignVertical: "top",
  },
});

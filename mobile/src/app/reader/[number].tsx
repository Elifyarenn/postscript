/**
 * The issue reader (C4): the magazine's own pages, swiped one at a time on a
 * phone and as facing spreads on a wide landscape screen. Opens on the page a
 * link names (`?s=`) or on the cover; a remembered position is offered, never
 * jumped to. Every gesture has a button: close, contents, previous/next,
 * fit-to-screen.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  FlatList,
  Pressable,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import { BookOpen, ChevronLeft, ChevronRight, Columns2, FileText, ListOrdered, Minimize2, Share2, X } from "lucide-react-native";
import { imageSource } from "@/api/client";
import type { Hotspot, Quiz, ReaderPageData, ReaderPosition } from "@/api/magazine-types";
import { Body, Button, Empty, ErrorState, IconButton, Loading, OfflineBanner } from "@/components/ui";
import { openMagazineLink } from "@/components/magazine/actions";
import { useReader } from "@/components/magazine/queries";
import { QuizSheet } from "@/components/magazine/quiz-sheet";
import {
  contentsEntries,
  groupIndexOf,
  groupPages,
  pageLabel,
  resumeOffer,
  sizedPicture,
  startPageId,
} from "@/components/magazine/reader-logic";
import { Sheet } from "@/components/magazine/sheet";
import { TextPage } from "@/components/magazine/text-page";
import { ZoomablePages } from "@/components/magazine/zoomable-pages";
import { webUrlFor } from "@/lib/links";
import { readsOnWeb } from "@/lib/web-issues";
import { InAppWeb } from "@/components/magazine/in-app-web";
import { getJson, keys, setJson } from "@/lib/storage";
import { colors, fonts, hitSize, radius, space, type } from "@/theme";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default function ReaderScreen() {
  const params = useLocalSearchParams<{ number: string; s?: string }>();
  const issueNumber = Number(params.number);
  const requested = typeof params.s === "string" && UUID.test(params.s) ? params.s : null;
  // Issues 1 and 2: the web reader inside the app, nothing kept offline (D-412)
  if (readsOnWeb(issueNumber)) {
    return <InAppWeb path={`/magazine/issues/${issueNumber}/oku${requested ? `?s=${requested}` : ""}`} issue={issueNumber} title={`Sayı ${issueNumber}`} />;
  }
  return <NativeReader issueNumber={issueNumber} requested={requested} />;
}

function NativeReader({ issueNumber, requested }: { issueNumber: number; requested: string | null }) {
  const reader = useReader(issueNumber);

  if (!Number.isInteger(issueNumber) || issueNumber < 1) {
    return (
      <Dark>
        <Empty title="Sayı bulunamadı" />
        <CloseRow />
      </Dark>
    );
  }
  if (reader.isPending) {
    return (
      <Dark>
        <Loading label="Sayı yükleniyor" />
      </Dark>
    );
  }
  if (reader.isError) {
    return (
      <Dark>
        <View style={styles.errorWrap}>
          <ErrorState error={reader.error} onRetry={() => void reader.refetch()} />
        </View>
        <CloseRow />
      </Dark>
    );
  }
  const { value, staleSince } = reader.data;
  if (value.pages.length === 0) {
    return (
      <Dark>
        <Empty title="Bu sayının okunabilir sayfası yok" body="Sayı detayından içindekilere göz atabilirsiniz." action={{ label: "Sayıya dön", onPress: () => router.replace(`/issue/${issueNumber}`) }} />
        <CloseRow />
      </Dark>
    );
  }
  return (
    <Reader
      issueNumber={issueNumber}
      title={value.issue.title}
      pages={value.pages}
      quizzes={value.quizzes}
      requested={requested}
      stale={staleSince !== null}
    />
  );
}

function Reader({
  issueNumber,
  title,
  pages,
  quizzes,
  requested,
  stale,
}: {
  issueNumber: number;
  title: string;
  pages: ReaderPageData[];
  quizzes: Quiz[];
  requested: string | null;
  stale: boolean;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<ReaderPageData[]>>(null);
  const total = pages.length;

  const spreadAllowed = width >= 900 && width > height;
  const [spreadChoice, setSpreadChoice] = useState(true);
  const spread = spreadAllowed && spreadChoice;
  const groups = useMemo(() => groupPages(pages, spread), [pages, spread]);

  const openingId = useMemo(() => startPageId(pages, requested), [pages, requested]);
  const [currentId, setCurrentId] = useState<string>(openingId ?? pages[0]!.id);
  const index = groupIndexOf(groups, currentId);
  const currentGroup = groups[index] ?? groups[0]!;
  const current = currentGroup[0]!;

  const [chrome, setChrome] = useState(true);
  const [zoomed, setZoomed] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [info, setInfo] = useState<Hotspot | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [offer, setOffer] = useState<ReaderPageData | null>(null);
  // Nothing is written until the reader actually moves, so a quick look does not erase a saved place
  const moved = useRef(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void getJson<ReaderPosition>(keys.readerPosition(issueNumber)).then((stored) => {
      if (!cancelled) setOffer(resumeOffer(pages, stored, openingId));
    });
    return () => {
      cancelled = true;
    };
  }, [issueNumber, pages, openingId]);

  useEffect(() => {
    if (!moved.current) return;
    const page = pages.find((candidate) => candidate.id === currentId);
    if (page) void setJson(keys.readerPosition(issueNumber), { pageId: page.id, index: page.position - 1, at: new Date().toISOString() } satisfies ReaderPosition);
  }, [currentId, issueNumber, pages]);

  // A rotation or a spread toggle changes the item width: keep the same page in view
  useEffect(() => {
    const target = groupIndexOf(groups, currentId);
    requestAnimationFrame(() => listRef.current?.scrollToIndex({ index: target, animated: false }));
    // Only layout changes should re-anchor
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height, spread]);

  const goToGroup = useCallback(
    (target: number) => {
      const bounded = Math.max(0, Math.min(groups.length - 1, target));
      const group = groups[bounded];
      if (!group) return;
      moved.current = true;
      setCurrentId(group[0]!.id);
      setResetKey((key) => key + 1);
      listRef.current?.scrollToIndex({ index: bounded, animated: !reduceMotion });
      AccessibilityInfo.announceForAccessibility(pageLabel(group[0]!, total));
    },
    [groups, reduceMotion, total],
  );

  const goToPage = useCallback((pageId: string) => goToGroup(groupIndexOf(groups, pageId)), [goToGroup, groups]);

  const onMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(event.nativeEvent.contentOffset.x / width);
    const group = groups[next];
    if (group && group[0]!.id !== currentId) {
      moved.current = true;
      setCurrentId(group[0]!.id);
      setResetKey((key) => key + 1);
    }
  };

  const onHotspot = useCallback(
    (area: Hotspot) => {
      switch (area.kind) {
        case "link":
          openMagazineLink(area.url);
          break;
        case "page":
          if (area.targetPageId) goToPage(area.targetPageId);
          break;
        case "info":
          setInfo(area);
          break;
        case "quiz": {
          const found = quizzes.find((candidate) => candidate.id === area.quizId);
          if (found) setQuiz(found);
          break;
        }
      }
    },
    [goToPage, quizzes],
  );

  const toggleChrome = useCallback(() => setChrome((visible) => !visible), []);

  const renderGroup = ({ item }: ListRenderItemInfo<ReaderPageData[]>) => {
    const allPictures = item.every((page) => page.imageUrl);
    if (allPictures) {
      return (
        <ZoomablePages
          pages={item}
          total={total}
          width={width}
          height={height}
          reduceMotion={reduceMotion}
          resetKey={item.some((page) => page.id === currentId) ? resetKey : 0}
          onTap={toggleChrome}
          onHotspot={onHotspot}
          onZoomChange={setZoomed}
        />
      );
    }
    const columnWidth = width / item.length;
    return (
      <View style={{ width, height, flexDirection: "row" }}>
        {item.map((page) =>
          page.imageUrl ? (
            <ZoomablePages
              key={page.id}
              pages={[page]}
              total={total}
              width={columnWidth}
              height={height}
              reduceMotion={reduceMotion}
              resetKey={resetKey}
              onTap={toggleChrome}
              onHotspot={onHotspot}
              onZoomChange={setZoomed}
            />
          ) : (
            <TextPage
              key={page.id}
              page={page}
              issueNumber={issueNumber}
              total={total}
              width={columnWidth}
              height={height}
              quizzes={quizzes}
              onOpenQuiz={setQuiz}
              onTap={toggleChrome}
            />
          ),
        )}
      </View>
    );
  };

  const entries = useMemo(() => contentsEntries(pages), [pages]);
  const progress = total > 1 ? (current.position - 1) / (total - 1) : 1;
  const transcriptPage = currentGroup.find((page) => page.transcript && page.imageUrl);
  const articlePage = currentGroup.find((page) => page.article?.slug);
  const positionText = currentGroup.length > 1 ? `${currentGroup[0]!.position}–${currentGroup[currentGroup.length - 1]!.position} / ${total}` : `${current.position} / ${total}`;

  return (
    <View style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar hidden={!chrome} barStyle="light-content" animated />
      <FlatList
        ref={listRef}
        data={groups}
        keyExtractor={(group) => group.map((page) => page.id).join("+")}
        renderItem={renderGroup}
        horizontal
        pagingEnabled
        scrollEnabled={!zoomed}
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={index}
        getItemLayout={(_data, itemIndex) => ({ length: width, offset: width * itemIndex, index: itemIndex })}
        onMomentumScrollEnd={onMomentumEnd}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        removeClippedSubviews
        extraData={`${currentId}|${resetKey}|${width}`}
        onScrollToIndexFailed={({ index: failed }) => setTimeout(() => listRef.current?.scrollToIndex({ index: failed, animated: false }), 50)}
      />

      {chrome ? (
        <>
          <View style={[styles.topBar, { paddingTop: insets.top + space.xs }]}>
            <IconButton label="Okuyucuyu kapat" icon={<X color={colors.paper} size={24} />} onPress={() => router.back()} />
            <View style={{ flex: 1 }}>
              <Text style={styles.topTitle} numberOfLines={1}>
                Sayı {String(issueNumber).padStart(2, "0")} · {title}
              </Text>
            </View>
            {entries.length ? <IconButton label="İçindekiler" icon={<ListOrdered color={colors.paper} size={22} />} onPress={() => setContentsOpen(true)} /> : null}
            {spreadAllowed ? (
              <IconButton
                label={spread ? "Tek sayfa göster" : "Çift sayfa göster"}
                icon={<Columns2 color={colors.paper} size={22} />}
                onPress={() => setSpreadChoice((value) => !value)}
              />
            ) : null}
            {zoomed ? <IconButton label="Sayfayı ekrana sığdır" icon={<Minimize2 color={colors.paper} size={22} />} onPress={() => setResetKey((key) => key + 1)} /> : null}
            <IconButton
              label="Bu sayfayı paylaş"
              icon={<Share2 color={colors.paper} size={22} />}
              onPress={() => void Share.share({ message: webUrlFor({ kind: "reader", id: String(issueNumber), page: current.id }) })}
            />
          </View>

          {stale ? (
            <View style={[styles.staleWrap, { top: insets.top + hitSize + space.sm }]}>
              <OfflineBanner stale />
            </View>
          ) : null}

          {offer ? (
            <View style={[styles.offer, { top: insets.top + hitSize + space.xl }]} accessibilityLiveRegion="polite">
              <Body style={{ color: colors.paper, flex: 1 }}>Kaldığınız yer: sayfa {offer.position}</Body>
              <Button
                label="Devam et"
                compact
                onPress={() => {
                  goToPage(offer.id);
                  setOffer(null);
                }}
              />
              <IconButton label="Teklifi kapat" icon={<X color={colors.paper} size={18} />} onPress={() => setOffer(null)} />
            </View>
          ) : null}

          <View style={[styles.bottomBar, { paddingBottom: insets.bottom + space.xs }]}>
            <View style={styles.progressTrack} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: total, now: current.position }}>
              <View style={[styles.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
            <View style={styles.bottomRow}>
              <IconButton label="Önceki sayfa" disabled={index === 0} icon={<ChevronLeft color={colors.paper} size={26} />} onPress={() => goToGroup(index - 1)} />
              <Text style={styles.position} accessibilityLabel={`Sayfa ${positionText.replace("/", "toplam")}`}>
                {positionText}
              </Text>
              {transcriptPage ? <IconButton label="Sayfa metnini oku" icon={<FileText color={colors.paper} size={22} />} onPress={() => setTranscriptOpen(true)} /> : null}
              {articlePage ? (
                <IconButton label={`Yazıyı aç: ${articlePage.article!.title}`} icon={<BookOpen color={colors.paper} size={22} />} onPress={() => router.push(`/article/${articlePage.article!.slug}`)} />
              ) : null}
              <IconButton label="Sonraki sayfa" disabled={index >= groups.length - 1} icon={<ChevronRight color={colors.paper} size={26} />} onPress={() => goToGroup(index + 1)} />
            </View>
          </View>
        </>
      ) : null}

      <Sheet visible={contentsOpen} title="İçindekiler" onClose={() => setContentsOpen(false)} reduceMotion={reduceMotion}>
        {entries.map((entry) => (
          <Pressable
            key={entry.pageId}
            accessibilityRole="button"
            accessibilityLabel={`${entry.title}, sayfa ${entry.position}`}
            accessibilityState={{ selected: currentGroup.some((page) => page.id === entry.pageId) }}
            onPress={() => {
              setContentsOpen(false);
              goToPage(entry.pageId);
            }}
            style={({ pressed }) => [styles.tocRow, pressed && { opacity: 0.7 }]}
          >
            <Text style={[type.body, { flex: 1 }]}>{entry.title}</Text>
            <Text style={styles.tocNumber}>{entry.position}</Text>
          </Pressable>
        ))}
      </Sheet>

      <Sheet visible={info !== null} title={info?.infoTitle || "Bilgi"} onClose={() => setInfo(null)} reduceMotion={reduceMotion}>
        {info?.infoImageUrl ? (
          <Image
            source={imageSource(sizedPicture(info.infoImageUrl, 1280))}
            style={{ width: "100%", aspectRatio: 4 / 3, borderRadius: radius.sm }}
            contentFit="contain"
            accessibilityLabel={info.infoTitle ?? "Bilgi görseli"}
          />
        ) : null}
        {info?.infoBody ? (
          <Text selectable style={type.body}>
            {info.infoBody}
          </Text>
        ) : null}
      </Sheet>

      <Sheet visible={transcriptOpen} title="Sayfa metni" onClose={() => setTranscriptOpen(false)} reduceMotion={reduceMotion}>
        <Text selectable style={type.body}>
          {transcriptPage?.transcript ?? ""}
        </Text>
      </Sheet>

      <QuizSheet quiz={quiz} onClose={() => setQuiz(null)} reduceMotion={reduceMotion} />
    </View>
  );
}

function Dark({ children }: { children: React.ReactNode }) {
  return (
    <View style={[styles.root, { justifyContent: "center" }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.darkCard}>{children}</View>
    </View>
  );
}

function CloseRow() {
  return (
    <View style={{ alignItems: "center", paddingBottom: space.xl }}>
      <Button label="Kapat" variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace("/dergi"))} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.night },
  darkCard: { margin: space.lg, backgroundColor: colors.paper, borderRadius: radius.lg, overflow: "hidden" },
  errorWrap: { minHeight: 280 },
  topBar: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: space.xs,
    paddingBottom: space.xs,
    backgroundColor: "rgba(54, 11, 19, 0.92)",
  },
  topTitle: { color: colors.paper, fontFamily: fonts.display, fontSize: 16 },
  staleWrap: { position: "absolute", left: 0, right: 0 },
  offer: {
    position: "absolute",
    left: space.lg,
    right: space.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: space.sm,
    paddingLeft: space.md,
    borderRadius: radius.md,
    backgroundColor: colors.strip,
    borderWidth: 1,
    borderColor: colors.rule,
  },
  bottomBar: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: "rgba(54, 11, 19, 0.92)" },
  progressTrack: { height: 3, backgroundColor: colors.strip },
  progressFill: { height: 3, backgroundColor: colors.paper },
  bottomRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.xs },
  position: { color: colors.paper, fontFamily: fonts.bodySemi, fontSize: 15, flex: 1, textAlign: "center" },
  tocRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    minHeight: hitSize,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  tocNumber: { fontFamily: fonts.display, fontSize: 16, color: colors.rule },
});

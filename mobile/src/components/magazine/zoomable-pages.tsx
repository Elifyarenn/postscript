/**
 * One or two page pictures that can be pinched, double-tapped and panned.
 * The hotspots sit inside the transformed layer, so they stay on the same
 * part of the design at any zoom. Taps are hit-tested against the hotspots
 * in page coordinates; a tap elsewhere toggles the reader's chrome.
 *
 * Every gesture has a button elsewhere (zoom reset, page buttons), and every
 * hotspot is also an accessibility element a screen reader can activate.
 */
import { useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { RefreshCw } from "lucide-react-native";
import { imageSource } from "@/api/client";
import type { Hotspot, ReaderPageData } from "@/api/magazine-types";
import { Button } from "@/components/ui";
import { colors, fonts, space } from "@/theme";
import { clampTranslate, containRect, hotspotAt, hotspotLabel, pageLabel, sizedPicture, untransformPoint, type Rect } from "./reader-logic";

const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

type Slot = { page: ReaderPageData; rect: Rect };

export function ZoomablePages({
  pages,
  total,
  width,
  height,
  reduceMotion,
  resetKey,
  onTap,
  onHotspot,
  onZoomChange,
}: {
  pages: ReaderPageData[];
  total: number;
  width: number;
  height: number;
  reduceMotion: boolean;
  /** Changing this value resets the zoom (page change, "Sığdır" button). */
  resetKey: number;
  onTap: () => void;
  onHotspot: (area: Hotspot, page: ReaderPageData) => void;
  onZoomChange: (zoomed: boolean) => void;
}) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const savedTx = useSharedValue(0);
  const savedTy = useSharedValue(0);
  const [zoomed, setZoomed] = useState(false);
  const duration = reduceMotion ? 0 : 220;

  // Facing pages meet at the spine; a single page is centred
  const slots = useMemo<Slot[]>(() => {
    const columnWidth = width / pages.length;
    return pages.map((page, index) => {
      const rect = containRect({ width: columnWidth, height }, { width: page.imageWidth, height: page.imageHeight });
      let x = index * columnWidth + rect.x;
      if (pages.length === 2) x = index === 0 ? columnWidth - rect.width : columnWidth;
      return { page, rect: { ...rect, x } };
    });
  }, [pages, width, height]);

  const setZoomState = (next: boolean) => {
    setZoomed(next);
    onZoomChange(next);
  };

  const reset = () => {
    scale.set(withTiming(1, { duration }));
    tx.set(withTiming(0, { duration }));
    ty.set(withTiming(0, { duration }));
    savedScale.set(1);
    savedTx.set(0);
    savedTy.set(0);
  };

  useEffect(() => {
    reset();
    // Mirrors the shared values back to React after an outside reset request or a new size
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setZoomState(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, width, height]);

  const handleTap = (x: number, y: number) => {
    const point = untransformPoint({ x, y }, { width, height }, { scale: scale.get(), translateX: tx.get(), translateY: ty.get() });
    for (const slot of slots) {
      const area = hotspotAt(point, slot.rect, slot.page.hotspots);
      if (area) {
        onHotspot(area, slot.page);
        return;
      }
    }
    onTap();
  };

  const handleDoubleTap = (x: number, y: number) => {
    if (scale.get() > 1.05) {
      reset();
      setZoomState(false);
      return;
    }
    const next = DOUBLE_TAP_SCALE;
    const nextTx = clampTranslate((x - width / 2) * (1 - next), width, next);
    const nextTy = clampTranslate((y - height / 2) * (1 - next), height, next);
    scale.set(withTiming(next, { duration }));
    tx.set(withTiming(nextTx, { duration }));
    ty.set(withTiming(nextTy, { duration }));
    savedScale.set(next);
    savedTx.set(nextTx);
    savedTy.set(nextTy);
    setZoomState(true);
  };

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      scale.set(Math.min(MAX_SCALE, Math.max(1, savedScale.get() * event.scale)));
      tx.set(clampTranslate(savedTx.get(), width, scale.get()));
      ty.set(clampTranslate(savedTy.get(), height, scale.get()));
    })
    .onEnd(() => {
      savedScale.set(scale.get());
      savedTx.set(tx.get());
      savedTy.set(ty.get());
      runOnJS(setZoomState)(scale.get() > 1.05);
    });

  // Panning only while zoomed, so a flat page leaves horizontal swipes to the pager
  const pan = Gesture.Pan()
    .enabled(zoomed)
    .averageTouches(true)
    .onUpdate((event) => {
      tx.set(clampTranslate(savedTx.get() + event.translationX, width, scale.get()));
      ty.set(clampTranslate(savedTy.get() + event.translationY, height, scale.get()));
    })
    .onEnd(() => {
      savedTx.set(tx.get());
      savedTy.set(ty.get());
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(250)
    .runOnJS(true)
    .onEnd((event, success) => {
      if (success) handleDoubleTap(event.x, event.y);
    });

  const singleTap = Gesture.Tap()
    .maxDuration(250)
    .runOnJS(true)
    .onEnd((event, success) => {
      if (success) handleTap(event.x, event.y);
    });

  const gesture = Gesture.Simultaneous(Gesture.Simultaneous(pinch, pan), Gesture.Exclusive(doubleTap, singleTap));

  const layer = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.get() }, { translateY: ty.get() }, { scale: scale.get() }],
  }));

  return (
    <GestureDetector gesture={gesture}>
      <View style={{ width, height, overflow: "hidden", backgroundColor: colors.night }} collapsable={false}>
        <Animated.View style={[{ width, height }, layer]}>
          {slots.map((slot) => (
            <PagePicture key={slot.page.id} slot={slot} total={total} onHotspot={onHotspot} />
          ))}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

function PagePicture({ slot, total, onHotspot }: { slot: Slot; total: number; onHotspot: (area: Hotspot, page: ReaderPageData) => void }) {
  const { page, rect } = slot;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const path = sizedPicture(page.imageUrl, 1280);
  const source = imageSource(path ? (attempt ? `${path}${path.includes("?") ? "&" : "?"}r=${attempt}` : path) : null);

  return (
    <View
      style={{ position: "absolute", left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
      accessible={page.hotspots.length === 0}
      accessibilityRole="image"
      accessibilityLabel={pageLabel(page, total)}
    >
      {failed || !source ? (
        <View style={styles.failed}>
          <Text style={styles.failedText}>Sayfa görseli yüklenemedi.</Text>
          <Button
            label="Tekrar yükle"
            variant="secondary"
            compact
            icon={<RefreshCw color={colors.paper} size={16} />}
            style={{ borderColor: colors.paper }}
            onPress={() => {
              setFailed(false);
              setAttempt((count) => count + 1);
            }}
          />
        </View>
      ) : (
        <Image
          source={source}
          style={StyleSheet.absoluteFill}
          contentFit="fill"
          transition={150}
          recyclingKey={page.id}
          onError={() => setFailed(true)}
          accessibilityIgnoresInvertColors
        />
      )}
      {page.hotspots
        .filter((area) => area.ready !== false)
        .map((area) => (
          <View
            key={area.id}
            accessible
            accessibilityRole={area.kind === "link" ? "link" : "button"}
            accessibilityLabel={hotspotLabel(area)}
            accessibilityActions={[{ name: "activate" }]}
            onAccessibilityAction={() => onHotspot(area, page)}
            onAccessibilityTap={() => onHotspot(area, page)}
            style={[
              styles.hotspot,
              {
                left: area.x * rect.width,
                top: area.y * rect.height,
                width: area.w * rect.width,
                height: area.h * rect.height,
              },
              area.showMarker ? styles.marker : null,
            ]}
          >
            {area.showMarker ? <View style={styles.dot} /> : null}
          </View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, padding: space.lg, backgroundColor: colors.strip },
  failedText: { color: colors.paper, fontFamily: fonts.body, fontSize: 15, textAlign: "center" },
  hotspot: { position: "absolute" },
  // A visible outline plus a dot, so the affordance does not rely on colour alone
  marker: { borderWidth: 1.5, borderColor: "rgba(222, 210, 199, 0.85)", borderStyle: "dashed", borderRadius: 4, backgroundColor: "rgba(109, 30, 46, 0.12)" },
  dot: {
    position: "absolute",
    right: -6,
    top: -6,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.wine,
    borderWidth: 2,
    borderColor: colors.paper,
  },
});

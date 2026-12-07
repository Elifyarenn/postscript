/**
 * The reader's pure arithmetic: where a page image sits on screen, which
 * hotspot a tap lands on, how pages pair into spreads and where reading
 * starts. Kept free of React so it can be tested and reasoned about alone.
 */
import type { Hotspot, ReaderPageData, ReaderPosition } from "@/api/magazine-types";

export type Rect = { x: number; y: number; width: number; height: number };

/** The rectangle a `contain`-fitted image occupies inside its box. */
export function containRect(box: { width: number; height: number }, image: { width: number | null; height: number | null }): Rect {
  const iw = image.width && image.width > 0 ? image.width : 2480;
  const ih = image.height && image.height > 0 ? image.height : 3508;
  if (box.width <= 0 || box.height <= 0) return { x: 0, y: 0, width: 0, height: 0 };
  const scale = Math.min(box.width / iw, box.height / ih);
  const width = iw * scale;
  const height = ih * scale;
  return { x: (box.width - width) / 2, y: (box.height - height) / 2, width, height };
}

/**
 * Undoes the zoom transform (scale about the box centre, then translate) so a
 * tap on screen can be compared with the page's own coordinates.
 */
export function untransformPoint(
  point: { x: number; y: number },
  box: { width: number; height: number },
  transform: { scale: number; translateX: number; translateY: number },
): { x: number; y: number } {
  const cx = box.width / 2;
  const cy = box.height / 2;
  const scale = transform.scale || 1;
  return {
    x: (point.x - cx - transform.translateX) / scale + cx,
    y: (point.y - cy - transform.translateY) / scale + cy,
  };
}

/** The topmost hotspot under a point in box coordinates, or null. */
export function hotspotAt(point: { x: number; y: number }, rect: Rect, hotspots: Hotspot[]): Hotspot | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const fx = (point.x - rect.x) / rect.width;
  const fy = (point.y - rect.y) / rect.height;
  if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
  // Later areas are drawn on top, so they win an overlap
  for (let i = hotspots.length - 1; i >= 0; i -= 1) {
    const area = hotspots[i]!;
    if (area.ready === false) continue;
    if (fx >= area.x && fx <= area.x + area.w && fy >= area.y && fy <= area.y + area.h) return area;
  }
  return null;
}

/** Keeps a pan inside the zoomed page so it cannot be dragged off screen. */
export function clampTranslate(value: number, boxSide: number, scale: number): number {
  "worklet";
  const limit = Math.max(0, (boxSide * scale - boxSide) / 2);
  return Math.min(limit, Math.max(-limit, value));
}

/**
 * Pages grouped for display. Single mode: one page each. Spread mode: the
 * cover alone (as in print), then facing pairs, the back cover alone when it
 * falls on the left.
 */
export function groupPages(pages: ReaderPageData[], spread: boolean): ReaderPageData[][] {
  if (!spread) return pages.map((page) => [page]);
  const groups: ReaderPageData[][] = [];
  if (pages[0]) groups.push([pages[0]]);
  for (let i = 1; i < pages.length; i += 2) {
    const left = pages[i]!;
    const right = pages[i + 1];
    groups.push(right ? [left, right] : [left]);
  }
  return groups;
}

/** The group that shows a given page. */
export function groupIndexOf(groups: ReaderPageData[][], pageId: string): number {
  const index = groups.findIndex((group) => group.some((page) => page.id === pageId));
  return index < 0 ? 0 : index;
}

/**
 * Where the reader opens: a deep-linked page wins; otherwise the start. A
 * stored position is only offered (resume banner), never jumped to (C4).
 */
export function startPageId(pages: ReaderPageData[], requested: string | null | undefined): string | null {
  if (requested && pages.some((page) => page.id === requested)) return requested;
  return pages[0]?.id ?? null;
}

/** A stored position worth offering: still in the issue and not the page already open. */
export function resumeOffer(pages: ReaderPageData[], stored: ReaderPosition | null, openPageId: string | null): ReaderPageData | null {
  if (!stored) return null;
  const page = pages.find((candidate) => candidate.id === stored.pageId);
  if (!page || page.id === openPageId || page.position <= 1) return null;
  return page;
}

/** The contents list: only pages marked for it, titled by their contents title. */
export function contentsEntries(pages: ReaderPageData[]): { pageId: string; title: string; position: number }[] {
  return pages
    .filter((page) => page.inContents)
    .map((page) => ({
      pageId: page.id,
      title: page.tocTitle || page.heading || page.article?.title || `Sayfa ${page.position}`,
      position: page.position,
    }));
}

/** A spoken name for a page: its number and what it is about. */
export function pageLabel(page: ReaderPageData, total: number): string {
  const title = page.heading || page.tocTitle || page.article?.title || page.templateLabel;
  const alt = page.imageAlt ? `. ${page.imageAlt}` : "";
  return `Sayfa ${page.position} / ${total}${title ? `: ${title}` : ""}${alt}`;
}

/** The spoken name and hint of a hotspot. */
export function hotspotLabel(area: Hotspot): string {
  if (area.ariaLabel) return area.ariaLabel;
  if (area.name) return area.name;
  switch (area.kind) {
    case "link":
      return "Dış bağlantı";
    case "page":
      return "Dergide başka sayfaya git";
    case "info":
      return area.infoTitle || "Bilgi kutusu";
    case "quiz":
      return "Testi aç";
  }
}

/** Asks the panel for the phone-sized copy of a page picture (D-394). */
export function sizedPicture(url: string | null | undefined, width: 720 | 1280): string | null {
  if (!url) return null;
  if (!url.startsWith("/api/issue-pages/")) return url;
  return url.includes("?") ? url : `${url}?w=${width}`;
}

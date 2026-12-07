import type { Hotspot, ReaderPageData } from "@/api/magazine-types";
import {
  clampTranslate,
  containRect,
  contentsEntries,
  groupIndexOf,
  groupPages,
  hotspotAt,
  resumeOffer,
  sizedPicture,
  startPageId,
  untransformPoint,
} from "../reader-logic";

function page(position: number, extra: Partial<ReaderPageData> = {}): ReaderPageData {
  return {
    id: `p${position}`,
    position,
    template: "full_bleed",
    templateLabel: "Tam sayfa",
    bleed: true,
    inContents: false,
    tocTitle: null,
    heading: null,
    standfirst: null,
    byline: null,
    bodyHtml: null,
    caption: null,
    section: null,
    imageUrl: null,
    imageAlt: null,
    imageWidth: 1000,
    imageHeight: 2000,
    label: null,
    transcript: null,
    blocks: [],
    hotspots: [],
    article: null,
    mediaUrls: {},
    extras: null,
    ...extra,
  };
}

function area(extra: Partial<Hotspot>): Hotspot {
  return {
    id: "h",
    kind: "info",
    name: null,
    ariaLabel: null,
    showMarker: true,
    x: 0,
    y: 0,
    w: 0.5,
    h: 0.5,
    url: null,
    openInNewTab: false,
    targetPageId: null,
    infoTitle: "Not",
    infoBody: null,
    infoImageUrl: null,
    quizId: null,
    ...extra,
  };
}

describe("containRect", () => {
  it("fits a tall page into a wide box, centred", () => {
    expect(containRect({ width: 400, height: 400 }, { width: 1000, height: 2000 })).toEqual({ x: 100, y: 0, width: 200, height: 400 });
  });
});

describe("hotspotAt", () => {
  const rect = { x: 100, y: 0, width: 200, height: 400 };
  it("finds the area under a tap and prefers the one drawn last", () => {
    const first = area({ id: "a" });
    const second = area({ id: "b", x: 0.25, y: 0.25 });
    expect(hotspotAt({ x: 160, y: 120 }, rect, [first, second])?.id).toBe("b");
    expect(hotspotAt({ x: 110, y: 20 }, rect, [first, second])?.id).toBe("a");
  });
  it("ignores taps outside the picture and unfinished areas", () => {
    expect(hotspotAt({ x: 50, y: 20 }, rect, [area({})])).toBeNull();
    expect(hotspotAt({ x: 110, y: 20 }, rect, [area({ ready: false })])).toBeNull();
  });
});

describe("untransformPoint", () => {
  it("maps a tap on a zoomed page back to page coordinates", () => {
    const box = { width: 400, height: 400 };
    expect(untransformPoint({ x: 200, y: 200 }, box, { scale: 2, translateX: 0, translateY: 0 })).toEqual({ x: 200, y: 200 });
    expect(untransformPoint({ x: 300, y: 200 }, box, { scale: 2, translateX: 0, translateY: 0 })).toEqual({ x: 250, y: 200 });
    expect(untransformPoint({ x: 300, y: 200 }, box, { scale: 2, translateX: 100, translateY: 0 })).toEqual({ x: 200, y: 200 });
  });
});

describe("clampTranslate", () => {
  it("keeps a zoomed page within its edges", () => {
    expect(clampTranslate(500, 400, 2)).toBe(200);
    expect(clampTranslate(-500, 400, 2)).toBe(-200);
    expect(clampTranslate(50, 400, 1)).toBe(0);
  });
});

describe("groupPages", () => {
  const pages = [page(1), page(2), page(3), page(4)];
  it("shows the cover alone and pairs the rest", () => {
    expect(groupPages(pages, true).map((group) => group.map((p) => p.position))).toEqual([[1], [2, 3], [4]]);
    expect(groupPages(pages, false)).toHaveLength(4);
    expect(groupIndexOf(groupPages(pages, true), "p3")).toBe(1);
  });
});

describe("start and resume", () => {
  const pages = [page(1), page(2), page(3)];
  it("opens a deep-linked page, else the cover", () => {
    expect(startPageId(pages, "p3")).toBe("p3");
    expect(startPageId(pages, "missing")).toBe("p1");
  });
  it("offers a stored page only when it differs from the open one", () => {
    expect(resumeOffer(pages, { pageId: "p3", index: 2, at: "" }, "p1")?.id).toBe("p3");
    expect(resumeOffer(pages, { pageId: "p3", index: 2, at: "" }, "p3")).toBeNull();
    expect(resumeOffer(pages, { pageId: "gone", index: 9, at: "" }, "p1")).toBeNull();
  });
});

describe("contentsEntries", () => {
  it("lists only pages marked for the contents", () => {
    const pages = [page(1), page(2, { inContents: true, tocTitle: "Editörden" }), page(3, { inContents: true, heading: "Söyleşi" })];
    expect(contentsEntries(pages).map((entry) => entry.title)).toEqual(["Editörden", "Söyleşi"]);
  });
});

describe("sizedPicture", () => {
  it("asks for the phone copy of panel page pictures only", () => {
    expect(sizedPicture("/api/issue-pages/a/media/b", 1280)).toBe("/api/issue-pages/a/media/b?w=1280");
    expect(sizedPicture("https://cdn.example.com/x.jpg", 720)).toBe("https://cdn.example.com/x.jpg");
    expect(sizedPicture(null, 720)).toBeNull();
  });
});

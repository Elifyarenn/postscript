import type { ReaderPayload, ReaderPageData } from "@/api/magazine-types";
import {
  buildManifest,
  collectPictures,
  formatBytes,
  hasRoomFor,
  localizePayload,
  parseManifest,
  pictureFileName,
  DISK_RESERVE_BYTES,
} from "../offline-issues";

const A = "/api/issue-pages/11111111-1111-1111-1111-111111111111/media/22222222-2222-2222-2222-222222222222";
const B = "/api/issue-pages/33333333-3333-3333-3333-333333333333/media/44444444-4444-4444-4444-444444444444";

function page(overrides: Partial<ReaderPageData>): ReaderPageData {
  return {
    id: "p",
    position: 1,
    template: "full_bleed",
    templateLabel: "",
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
    imageWidth: null,
    imageHeight: null,
    label: null,
    transcript: null,
    blocks: [],
    hotspots: [],
    article: null,
    mediaUrls: {},
    extras: null,
    ...overrides,
  };
}

const payload: ReaderPayload = {
  issue: { number: 2, title: "Obsession", theme: null, blurb: null },
  pages: [
    page({ id: "1", imageUrl: A }),
    page({ id: "2", imageUrl: A, mediaUrls: { m: B } }),
    page({ id: "3", imageUrl: "https://elsewhere.example/x.png" }),
  ],
  quizzes: [],
};

describe("collectPictures", () => {
  it("lists each of our pictures once, phone-sized, and skips outside addresses", () => {
    expect(collectPictures(payload)).toEqual([`${A}?w=1280`, `${B}?w=1280`]);
  });
});

describe("localizePayload", () => {
  it("points saved pictures at local files and leaves the rest alone", () => {
    const local = localizePayload(payload, (url) => (url === `${A}?w=1280` ? "file:///doc/issues/2/p0000.img" : null));
    expect(local.pages[0]!.imageUrl).toBe("file:///doc/issues/2/p0000.img");
    expect(local.pages[1]!.mediaUrls.m).toBe(B);
    expect(local.pages[2]!.imageUrl).toBe("https://elsewhere.example/x.png");
  });
});

describe("manifest", () => {
  it("round-trips and totals the bytes", () => {
    const manifest = buildManifest({
      payload,
      files: [{ url: `${A}?w=1280`, name: pictureFileName(0), bytes: 1000 }],
      missing: [`${B}?w=1280`],
      savedAt: new Date("2026-12-07T10:00:00Z"),
    });
    expect(manifest.totalBytes).toBe(1000);
    expect(manifest.pages).toBe(3);
    expect(parseManifest(JSON.parse(JSON.stringify(manifest)))).toEqual(manifest);
  });

  it("refuses something it did not write", () => {
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({ version: 99, issue: 2, files: [] })).toBeNull();
  });
});

describe("hasRoomFor", () => {
  it("keeps a reserve free on the phone", () => {
    expect(hasRoomFor(10, DISK_RESERVE_BYTES)).toBe(false);
    expect(hasRoomFor(10, DISK_RESERVE_BYTES * 2)).toBe(true);
    expect(hasRoomFor(10, null)).toBe(true);
  });
});

describe("formatBytes", () => {
  it("reads in Turkish style", () => {
    expect(formatBytes(1536 * 1024)).toBe("1,5 MB");
    expect(pictureFileName(7)).toBe("p0007.img");
  });
});

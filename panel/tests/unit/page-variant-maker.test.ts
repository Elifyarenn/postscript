import { beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";
import { MemoryStorageAdapter, setStorageAdapter } from "@/lib/storage";
import { storePageVariants } from "@/lib/page-variant-maker";

// D-394: a page uploaded from the panel gets the reader's smaller copies
let storage: MemoryStorageAdapter;

beforeEach(() => {
  storage = new MemoryStorageAdapter();
  setStorageAdapter(storage);
});

const page = (width: number) =>
  sharp({ create: { width, height: Math.round(width * 1.4142), channels: 3, background: "#6d1e2e" } })
    .webp()
    .toBuffer();

describe("storePageVariants", () => {
  it("stores a 720 and a 1280 copy next to an A4 page", async () => {
    const original = await page(2480);
    const made = await storePageVariants("issue-pages/2026-12-05/a.webp", original, 2480);
    expect([...made.keys()]).toEqual([720, 1280]);
    const small = await storage.get({ bucket: "media", key: "issue-pages/2026-12-05/a.w720.webp" });
    expect((await sharp(small).metadata()).width).toBe(720);
    const large = await storage.get({ bucket: "media", key: "issue-pages/2026-12-05/a.w1280.webp" });
    expect((await sharp(large).metadata()).width).toBe(1280);
  });

  it("makes no copy wider than the original", async () => {
    const made = await storePageVariants("issue-pages/x/b.webp", await page(1000), 1000);
    expect([...made.keys()]).toEqual([720]);
  });

  it("makes only the width asked for", async () => {
    const made = await storePageVariants("issue-pages/x/c.webp", await page(2480), 2480, [1280]);
    expect([...made.keys()]).toEqual([1280]);
  });

  it("leaves a PNG or JPG page to its original, as the route already does", async () => {
    const made = await storePageVariants("issue-pages/x/d.png", await page(2480), 2480);
    expect(made.size).toBe(0);
  });

  it("makes nothing when the width is unknown", async () => {
    const made = await storePageVariants("issue-pages/x/e.webp", await page(2480), null);
    expect(made.size).toBe(0);
  });
});

import "server-only";
import { getStorage } from "@/lib/storage";
import { PAGE_VARIANT_WIDTHS, variantName, type PageVariantWidth } from "@/lib/issue-page-variants";

/** The same copy the design import ships (scripts/issue-design-variants.ts). */
const QUALITY = 82;

/**
 * sharp is loaded only when a copy is made: if its native part ever failed to
 * load on the server, the reader would lose only the copy, not every page.
 */
export async function makePageVariant(original: Buffer, width: PageVariantWidth): Promise<Buffer> {
  const { default: sharp } = await import("sharp");
  return sharp(original, { limitInputPixels: false })
    .resize({ width })
    .webp({ quality: QUALITY, effort: 4, smartSubsample: true })
    .toBuffer();
}

/**
 * Stores the reader's smaller copies next to a page picture (D-313, D-394).
 * Only the design import used to make them, so every page uploaded from the
 * panel sent a phone the full scan. A copy that cannot be made is logged and
 * skipped: the reader then gets the original, as before.
 */
export async function storePageVariants(
  storageKey: string,
  original: Buffer,
  originalWidth: number | null,
  only: readonly PageVariantWidth[] = PAGE_VARIANT_WIDTHS,
): Promise<Map<PageVariantWidth, Buffer>> {
  const made = new Map<PageVariantWidth, Buffer>();
  for (const width of only) {
    const key = variantName(storageKey, width);
    if (!key || !originalWidth || width >= originalWidth) continue;
    try {
      const body = await makePageVariant(original, width);
      await getStorage().put({ bucket: "media", key, body, mime: "image/webp" });
      made.set(width, body);
    } catch (error) {
      console.error(`Page copy ${key} could not be made: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return made;
}

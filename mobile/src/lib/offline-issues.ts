/**
 * Downloaded issues, the pure part: which pictures an issue needs, how they
 * are named on disk, the manifest that says what was saved, and turning the
 * saved reader payload back into one that points at local files. The file
 * work itself is in `offline-store.ts`.
 *
 * File names are stored, never absolute paths: iOS moves the app container on
 * updates, so a saved `file://` path would go stale. Local URIs are rebuilt
 * from the current document directory each time an issue is opened.
 */
import type { ReaderPayload } from "@/api/magazine-types";
import { sizedPicture } from "@/components/magazine/reader-logic";

export const MANIFEST_VERSION = 1;

export type ManifestFile = { url: string; name: string; bytes: number };

export type IssueManifest = {
  version: number;
  issue: number;
  title: string;
  savedAt: string;
  pages: number;
  files: ManifestFile[];
  /** Pictures that could not be saved; the reader shows a retry for them. */
  missing: string[];
  totalBytes: number;
};

/** Every picture the reader may show for this issue, phone-sized, once each. */
export function collectPictures(payload: ReaderPayload): string[] {
  const urls = new Set<string>();
  const add = (url: string | null | undefined) => {
    const sized = sizedPicture(url, 1280);
    if (sized && sized.startsWith("/")) urls.add(sized);
  };
  for (const page of payload.pages) {
    add(page.imageUrl);
    for (const url of Object.values(page.mediaUrls ?? {})) add(url);
    for (const spot of page.hotspots ?? []) add(spot.infoImageUrl);
  }
  return [...urls];
}

/** A stable, safe file name for the n-th picture. */
export function pictureFileName(index: number): string {
  return `p${String(index).padStart(4, "0")}.img`;
}

/** Room a download asks for before it starts: a rough per-picture size plus a reserve for the phone. */
export const BYTES_PER_PICTURE_ESTIMATE = 900 * 1024;
export const DISK_RESERVE_BYTES = 200 * 1024 * 1024;

export function hasRoomFor(pictureCount: number, availableBytes: number | null | undefined): boolean {
  if (availableBytes === null || availableBytes === undefined || !Number.isFinite(availableBytes)) return true;
  return availableBytes >= pictureCount * BYTES_PER_PICTURE_ESTIMATE + DISK_RESERVE_BYTES;
}

export function buildManifest(input: {
  payload: ReaderPayload;
  files: ManifestFile[];
  missing: string[];
  savedAt?: Date;
}): IssueManifest {
  return {
    version: MANIFEST_VERSION,
    issue: input.payload.issue.number,
    title: input.payload.issue.title,
    savedAt: (input.savedAt ?? new Date()).toISOString(),
    pages: input.payload.pages.length,
    files: input.files,
    missing: input.missing,
    totalBytes: input.files.reduce((sum, file) => sum + file.bytes, 0),
  };
}

/** A manifest read from disk, or null when it is not one this app wrote. */
export function parseManifest(raw: unknown): IssueManifest | null {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<IssueManifest>;
  if (value.version !== MANIFEST_VERSION || typeof value.issue !== "number" || !Array.isArray(value.files)) return null;
  return {
    version: value.version,
    issue: value.issue,
    title: typeof value.title === "string" ? value.title : `Sayı ${value.issue}`,
    savedAt: typeof value.savedAt === "string" ? value.savedAt : new Date(0).toISOString(),
    pages: typeof value.pages === "number" ? value.pages : 0,
    files: value.files.filter(
      (file): file is ManifestFile => !!file && typeof file.url === "string" && typeof file.name === "string" && typeof file.bytes === "number",
    ),
    missing: Array.isArray(value.missing) ? value.missing.filter((url): url is string => typeof url === "string") : [],
    totalBytes: typeof value.totalBytes === "number" ? value.totalBytes : 0,
  };
}

/**
 * The saved payload with its pictures pointing at local files. A picture that
 * was not saved keeps its server address, so it still loads when online.
 */
export function localizePayload(payload: ReaderPayload, localUriOf: (url: string) => string | null): ReaderPayload {
  const swap = (url: string | null | undefined): string | null => {
    if (!url) return url ?? null;
    const sized = sizedPicture(url, 1280);
    return (sized && localUriOf(sized)) ?? url;
  };
  return {
    ...payload,
    pages: payload.pages.map((page) => ({
      ...page,
      imageUrl: swap(page.imageUrl),
      mediaUrls: Object.fromEntries(Object.entries(page.mediaUrls ?? {}).map(([id, url]) => [id, swap(url) ?? url])),
      hotspots: (page.hotspots ?? []).map((spot) => ({ ...spot, infoImageUrl: swap(spot.infoImageUrl) })),
    })),
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2).replace(".", ",")} GB`;
}

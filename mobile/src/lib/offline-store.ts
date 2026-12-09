/**
 * Downloaded issues on disk: `Documents/issues/<n>/` holds `reader.json`
 * (the payload as the server sent it), `manifest.json` and the pictures.
 * The manifest is written last, so a download cut short never looks
 * complete. Magazine pages are public, so nothing here is member data and a
 * sign-out leaves the downloads in place.
 */
import { readsOnWeb } from "@/lib/web-issues";
import { Directory, File, Paths } from "expo-file-system";
import type { ReaderPayload } from "@/api/magazine-types";
import { imageSource } from "@/api/client";
import {
  buildManifest,
  collectPictures,
  hasRoomFor,
  localizePayload,
  parseManifest,
  pictureFileName,
  type IssueManifest,
  type ManifestFile,
} from "./offline-issues";

function rootDir(): Directory {
  return new Directory(Paths.document, "issues");
}

function issueDir(issue: number): Directory {
  return new Directory(Paths.document, "issues", String(issue));
}

export class DownloadError extends Error {
  constructor(
    readonly reason: "no_space" | "failed" | "cancelled",
    message: string,
  ) {
    super(message);
  }
}

export type DownloadProgress = { done: number; total: number };

export async function readManifest(issue: number): Promise<IssueManifest | null> {
  try {
    const file = new File(issueDir(issue), "manifest.json");
    if (!file.exists) return null;
    return parseManifest(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}

/** The saved issue with its pictures pointing at this phone's files, or null. */
export async function loadDownloadedIssue(issue: number): Promise<{ payload: ReaderPayload; manifest: IssueManifest } | null> {
  const manifest = await readManifest(issue);
  if (!manifest) return null;
  try {
    const dir = issueDir(issue);
    const payload = JSON.parse(await new File(dir, "reader.json").text()) as ReaderPayload;
    const byUrl = new Map(manifest.files.map((file) => [file.url, file.name]));
    const localized = localizePayload(payload, (url) => {
      const name = byUrl.get(url);
      if (!name) return null;
      const picture = new File(dir, name);
      return picture.exists ? picture.uri : null;
    });
    return { payload: localized, manifest };
  } catch {
    return null;
  }
}

/**
 * Saves every picture of the issue and then the manifest. Pictures that fail
 * are listed as missing instead of failing the whole download; refused up
 * front when the phone is short of space.
 */
export async function downloadIssue(
  payload: ReaderPayload,
  onProgress: (progress: DownloadProgress) => void,
  signal?: AbortSignal,
): Promise<IssueManifest> {
  if (readsOnWeb(payload.issue.number)) throw new DownloadError("failed", "Bu sayı yalnızca çevrimiçi okunabilir.");
  const urls = collectPictures(payload);
  let available: number | null = null;
  try {
    available = Paths.availableDiskSpace;
  } catch {
    available = null;
  }
  if (!hasRoomFor(urls.length, available)) {
    throw new DownloadError("no_space", "Telefonda yeterli boş alan yok. Biraz yer açıp tekrar deneyin.");
  }

  const dir = issueDir(payload.issue.number);
  try {
    // A previous, possibly partial copy is replaced as a whole
    if (dir.exists) dir.delete();
    dir.create({ intermediates: true });
  } catch {
    throw new DownloadError("failed", "Sayı için klasör oluşturulamadı.");
  }

  const files: ManifestFile[] = [];
  const missing: string[] = [];
  onProgress({ done: 0, total: urls.length });
  for (const [index, url] of urls.entries()) {
    if (signal?.aborted) {
      safeDelete(dir);
      throw new DownloadError("cancelled", "İndirme durduruldu.");
    }
    const source = imageSource(url);
    const name = pictureFileName(index);
    try {
      if (!source) throw new Error("no source");
      const saved = await File.downloadFileAsync(source.uri, new File(dir, name), { headers: source.headers, idempotent: true, signal });
      files.push({ url, name, bytes: saved.size ?? 0 });
    } catch {
      if (signal?.aborted) {
        safeDelete(dir);
        throw new DownloadError("cancelled", "İndirme durduruldu.");
      }
      missing.push(url);
    }
    onProgress({ done: index + 1, total: urls.length });
  }

  if (urls.length > 0 && files.length === 0) {
    safeDelete(dir);
    throw new DownloadError("failed", "Sayfalar indirilemedi. Bağlantınızı kontrol edip tekrar deneyin.");
  }

  const manifest = buildManifest({ payload, files, missing });
  try {
    new File(dir, "reader.json").write(JSON.stringify(payload));
    new File(dir, "manifest.json").write(JSON.stringify(manifest));
  } catch {
    safeDelete(dir);
    throw new DownloadError("failed", "İndirilen sayı kaydedilemedi.");
  }
  return manifest;
}

export async function listDownloads(): Promise<IssueManifest[]> {
  const root = rootDir();
  if (!root.exists) return [];
  const manifests: IssueManifest[] = [];
  for (const entry of root.list()) {
    if (!(entry instanceof Directory)) continue;
    const issue = Number(entry.name);
    if (!Number.isInteger(issue)) continue;
    // A copy of issue 1 or 2 from before D-412 is removed: those issues are never kept offline
    if (readsOnWeb(issue)) {
      safeDelete(entry);
      continue;
    }
    const manifest = await readManifest(issue);
    // A folder without a manifest is unfinished (or still downloading): not listed
    if (manifest) manifests.push(manifest);
  }
  return manifests.sort((a, b) => b.issue - a.issue);
}

export function deleteDownload(issue: number): void {
  safeDelete(issueDir(issue));
}

function safeDelete(dir: Directory): void {
  try {
    if (dir.exists) dir.delete();
  } catch {
    // Left for the next listing to sweep
  }
}

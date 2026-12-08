/**
 * Picking and preparing files for the panel's upload actions: PDFs and images
 * from the phone, checked for type and size before they are sent, so a wrong
 * file is refused here and not after a long upload. The server checks the
 * bytes again.
 */
import * as DocumentPicker from "expo-document-picker";
import * as Crypto from "expo-crypto";

export type PickedFile = { uri: string; name: string; mime: string; size: number };

export async function pickFile(options: { types: string[]; maxMb: number }): Promise<PickedFile | { error: string } | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: options.types, copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets?.[0]) return null;
  const asset = result.assets[0];
  const mime = asset.mimeType ?? "application/octet-stream";
  if (!options.types.some((type) => (type.endsWith("/*") ? mime.startsWith(type.slice(0, -1)) : mime === type))) {
    return { error: "Bu dosya türü kabul edilmiyor." };
  }
  const size = asset.size ?? 0;
  if (size > options.maxMb * 1024 * 1024) return { error: `Dosya en fazla ${options.maxMb} MB olabilir.` };
  return { uri: asset.uri, name: asset.name, mime, size };
}

/** React Native's FormData takes a file as { uri, name, type }. */
export function appendFile(form: FormData, key: string, file: PickedFile): void {
  form.append(key, { uri: file.uri, name: file.name, type: file.mime } as unknown as Blob);
}

/** The SHA-256 the drawing licence is tied to (D-387); the server hashes the upload again. */
export async function sha256Of(file: PickedFile): Promise<string> {
  const bytes = await (await fetch(file.uri)).arrayBuffer();
  const digest = await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Opens one of the panel's private files (a contract PDF, a licence, a drawing):
 * downloaded with the session into the cache, then handed to the system viewer
 * or share sheet. The cache copy is removed on the next open.
 */
export async function openPanelFile(
  kind: "contributor-document" | "licence" | "media" | "illustration" | "export",
  id: string,
  fileName: string,
  query?: Record<string, string>,
): Promise<void> {
  const { Directory, File, Paths } = await import("expo-file-system");
  const Sharing = await import("expo-sharing");
  const { API_BASE } = await import("./config");
  const { bearerHeaders } = await import("@/api/client");
  const dir = new Directory(Paths.cache, "team-files");
  if (dir.exists) dir.delete();
  dir.create();
  const safeName = fileName.replace(/[^\p{L}\p{N}._-]+/gu, "_").slice(0, 80) || "dosya";
  const saved = await File.downloadFileAsync(`${API_BASE}/team/files/${kind}/${id}${query && Object.keys(query).length ? `?${new URLSearchParams(query)}` : ""}`, new File(dir, safeName), { headers: bearerHeaders() });
  await Sharing.shareAsync(typeof saved === "string" ? saved : (saved as { uri: string }).uri, { dialogTitle: fileName });
}

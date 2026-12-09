/**
 * On-device storage. Two classes, two stores:
 *  - the session token lives in the OS keystore (expo-secure-store: iOS
 *    Keychain, Android Keystore) and nowhere else;
 *  - everything else (reader position, reader preferences, unsent drafts,
 *    the last public magazine payloads for offline reading) is plain
 *    AsyncStorage, the app's counterpart of the web's localStorage.
 * Signing out wipes every key that belongs to a member (`clearPrivateData`).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";

const TOKEN_KEY = "pst.session";

export async function readToken(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    return null;
  }
}

export async function writeToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
}

export async function deleteToken(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
}

/** Keys under this prefix are a member's own data and go on sign-out. */
const PRIVATE_PREFIX = "pst.private.";
/** Keys under this prefix are public magazine data and device preferences; they stay. */
const PUBLIC_PREFIX = "pst.public.";

export async function getJson<T>(key: string): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export async function setJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A full disk must not break the screen that wanted to remember something
  }
}

export async function removeKey(key: string): Promise<void> {
  await AsyncStorage.removeItem(key).catch(() => {});
}

export const keys = {
  /** Reading position per issue: `{ pageId, index, at }`. Like the web's ps-reader. */
  readerPosition: (issue: number) => `${PUBLIC_PREFIX}reader.${issue}`,
  readerPrefs: `${PUBLIC_PREFIX}reader.prefs`,
  articleFontScale: `${PUBLIC_PREFIX}article.fontScale`,
  randomSeen: `${PUBLIC_PREFIX}random.seen`,
  /** Last successful public payloads, shown offline with a "may be stale" note. */
  publicCache: (name: string) => `${PUBLIC_PREFIX}cache.${name}`,
  /** Unsent post / reply / message / comment / anon drafts. */
  draft: (scope: string) => `${PRIVATE_PREFIX}draft.${scope}`,
  pushToken: `${PRIVATE_PREFIX}push.token`,
  pushAsked: `${PUBLIC_PREFIX}push.asked`,
  /**
   * This phone's own push switch. Public on purpose: it belongs to the device,
   * not the member, so a sign-out and the next sign-in keep the choice.
   */
  pushEnabled: `${PUBLIC_PREFIX}push.enabled`,
  /** This phone's app lock (Face ID / fingerprint) switch (D-413); the device's, like pushEnabled. */
  appLock: `${PUBLIC_PREFIX}appLock.enabled`,
  /** The last store version this phone was told about, so the notice is not repeated daily. */
  updateSeen: `${PUBLIC_PREFIX}update.seen`,
  /** Whether the first-sign-in push explanation was already offered on this phone. */
  pushIntroShown: `${PUBLIC_PREFIX}push.introShown`,
  /** A server-side unregister that failed and is retried: the token it was for. */
  pushPendingUnregister: `${PUBLIC_PREFIX}push.pendingUnregister`,
};

/* Drafts ---------------------------------------------------------------- */

/**
 * Private messages and anonymous-box text are kept in the keystore, not in
 * plain AsyncStorage; post, reply and comment drafts are public-bound text
 * and may stay in AsyncStorage.
 */
export function isSensitiveDraft(scope: string): boolean {
  return scope === "anon" || scope.startsWith("dm.");
}

/** Keystore values should stay small; a longer draft lives only in memory. */
export const MAX_SECURE_DRAFT_CHARS = 2000;

const SECURE_DRAFT_INDEX = "pst.draft.index";

/** Keystore keys allow letters, digits, dot, dash and underscore only. */
export function secureDraftKey(scope: string): string {
  return `pst.draft.${scope.replace(/[^A-Za-z0-9._-]/g, "_")}`;
}

async function readDraftIndex(): Promise<string[]> {
  try {
    const raw = await SecureStore.getItemAsync(SECURE_DRAFT_INDEX);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((key): key is string => typeof key === "string") : [];
  } catch {
    return [];
  }
}

async function writeDraftIndex(index: string[]): Promise<void> {
  if (index.length === 0) await SecureStore.deleteItemAsync(SECURE_DRAFT_INDEX);
  else await SecureStore.setItemAsync(SECURE_DRAFT_INDEX, JSON.stringify(index));
}

export async function readDraft(scope: string): Promise<string | null> {
  if (!isSensitiveDraft(scope)) return getJson<string>(keys.draft(scope));
  try {
    return await SecureStore.getItemAsync(secureDraftKey(scope));
  } catch {
    return null;
  }
}

export async function writeDraft(scope: string, text: string): Promise<void> {
  if (!isSensitiveDraft(scope)) return setJson(keys.draft(scope), text);
  const key = secureDraftKey(scope);
  try {
    if (text.length > MAX_SECURE_DRAFT_CHARS) {
      // Too long for the keystore: not written at all, and an older copy goes
      await SecureStore.deleteItemAsync(key);
      return;
    }
    await SecureStore.setItemAsync(key, text, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
    const index = await readDraftIndex();
    if (!index.includes(key)) await writeDraftIndex([...index, key]);
  } catch {
    // A draft that could not be kept is still on screen
  }
}

export async function deleteDraft(scope: string): Promise<void> {
  if (!isSensitiveDraft(scope)) return removeKey(keys.draft(scope));
  const key = secureDraftKey(scope);
  try {
    await SecureStore.deleteItemAsync(key);
    const index = await readDraftIndex();
    if (index.includes(key)) await writeDraftIndex(index.filter((item) => item !== key));
  } catch {
    // Sign-out sweeps the index again
  }
}

export type CleanupResult = { ok: boolean; failures: string[] };

/**
 * Sign-out: every member key in AsyncStorage and every keystore draft in the
 * index. Failures are returned by store name (never a key or a value), so the
 * caller can say the cleanup was incomplete instead of pretending.
 */
export async function clearPrivateData(): Promise<CleanupResult> {
  const failures: string[] = [];
  try {
    const all = await AsyncStorage.getAllKeys();
    const mine = all.filter((key) => key.startsWith(PRIVATE_PREFIX));
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch {
    failures.push("async-storage");
  }
  const index = await readDraftIndex();
  const left: string[] = [];
  for (const key of index) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      left.push(key);
    }
  }
  try {
    await writeDraftIndex(left);
  } catch {
    failures.push("draft-index");
  }
  if (left.length > 0) failures.push(`secure-drafts:${left.length}`);
  return { ok: failures.length === 0, failures };
}

/** A tiny cache for the last good public payload, for offline reading. */
export async function rememberPublic<T>(name: string, data: T): Promise<void> {
  await setJson(keys.publicCache(name), { data, savedAt: new Date().toISOString() });
}

export async function recallPublic<T>(name: string): Promise<{ data: T; savedAt: string } | null> {
  return getJson<{ data: T; savedAt: string }>(keys.publicCache(name));
}

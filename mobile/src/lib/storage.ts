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

const TOKEN_KEY = "ps.session";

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
const PRIVATE_PREFIX = "ps.private.";
/** Keys under this prefix are public magazine data and device preferences; they stay. */
const PUBLIC_PREFIX = "ps.public.";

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
};

export async function clearPrivateData(): Promise<void> {
  try {
    const all = await AsyncStorage.getAllKeys();
    const mine = all.filter((key) => key.startsWith(PRIVATE_PREFIX));
    if (mine.length) await AsyncStorage.multiRemove(mine);
  } catch {
    // Nothing more to do; the token is already gone
  }
}

/** A tiny cache for the last good public payload, for offline reading. */
export async function rememberPublic<T>(name: string, data: T): Promise<void> {
  await setJson(keys.publicCache(name), { data, savedAt: new Date().toISOString() });
}

export async function recallPublic<T>(name: string): Promise<{ data: T; savedAt: string } | null> {
  return getJson<{ data: T; savedAt: string }>(keys.publicCache(name));
}

/**
 * Mağaza güncelleme kontrolü (D-413). On iOS the App Store's public lookup
 * answers the latest version of this bundle; nothing about the member is
 * sent. Android has no public equivalent, so there the check is skipped and
 * small fixes keep arriving as OTA updates.
 */
import { Platform } from "react-native";
import Constants from "expo-constants";
import { getJson, keys, setJson } from "./storage";
import { isNewer } from "./version";

export const IOS_BUNDLE_ID = "com.postscriptmag.team";

export type StoreUpdate = { version: string; url: string };

export function installedVersion(): string {
  return Constants.expoConfig?.version ?? "0.0.0";
}

export async function checkStoreUpdate(fetcher: typeof fetch = fetch): Promise<StoreUpdate | null> {
  if (Platform.OS !== "ios") return null;
  try {
    const response = await fetcher(`https://itunes.apple.com/lookup?bundleId=${IOS_BUNDLE_ID}&country=tr`, { headers: { accept: "application/json" } });
    if (!response.ok) return null;
    const body = (await response.json()) as { results?: { version?: string; trackViewUrl?: string }[] };
    const latest = body.results?.[0];
    if (!latest?.version || !latest.trackViewUrl) return null;
    if (!isNewer(latest.version, installedVersion())) return null;
    if ((await getJson<string>(keys.updateSeen)) === latest.version) return null;
    return { version: latest.version, url: latest.trackViewUrl };
  } catch {
    return null;
  }
}

/** "Sonra" hides the notice until the store has an even newer version. */
export async function dismissStoreUpdate(version: string): Promise<void> {
  await setJson(keys.updateSeen, version);
}

/**
 * Magazine actions shared by several screens: "Rastgele Oku" and opening a
 * link found inside the magazine.
 */
import { useCallback, useState } from "react";
import { Alert } from "react-native";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { api, errorMessage } from "@/api/client";
import type { RandomTarget } from "@/api/magazine-types";
import { appRouteFor } from "@/lib/links";
import { getJson, keys, setJson } from "@/lib/storage";

const SEEN_LIMIT = 20;

/**
 * Asks the panel for the same pick as the web button and opens the issue
 * reader on that page (C7). The last picks are sent back as `exclude` so a
 * second press does not repeat the first. A failure is shown, never turned
 * into a silent jump to some other page.
 */
export function useRandomRead() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const seen = (await getJson<string[]>(keys.randomSeen)) ?? [];
      const target = await api<RandomTarget>("/magazine/random", { query: { exclude: seen.join(",") } });
      if (!target.issueNumber) {
        setError("Şu an okuyucuda açılabilecek bir sayfa bulunamadı.");
        return;
      }
      if (target.slug) await setJson(keys.randomSeen, [target.slug, ...seen.filter((slug) => slug !== target.slug)].slice(0, SEEN_LIMIT));
      router.push(target.pageId ? `/reader/${target.issueNumber}?s=${target.pageId}` : `/reader/${target.issueNumber}`);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }, [pending]);

  return { run, pending, error };
}

/**
 * A link from the magazine: our own pages open in the app; anything else is
 * shown first and opened in the in-app browser only after the reader agrees.
 * Only http(s) is ever opened.
 */
export function openMagazineLink(url: string | null | undefined): void {
  if (!url) return;
  const inApp = appRouteFor(url);
  if (inApp) {
    router.push(inApp as never);
    return;
  }
  if (!/^https?:\/\//i.test(url)) return;
  let host = url;
  try {
    host = new URL(url).host;
  } catch {
    return;
  }
  Alert.alert("Dış bağlantı", `${host} adresi tarayıcıda açılsın mı?`, [
    { text: "Vazgeç", style: "cancel" },
    { text: "Aç", onPress: () => void WebBrowser.openBrowserAsync(url).catch(() => {}) },
  ]);
}

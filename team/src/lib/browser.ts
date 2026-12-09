/**
 * Web pages open in the in-app browser (SFSafariViewController / Custom Tabs)
 * so the reader stays in the app and comes back with one tap (D-413). Phone,
 * WhatsApp and authenticator links still go to their own apps.
 */
import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { SITE_ORIGIN } from "@/lib/config";
import { colors } from "@/theme";

export async function openInApp(href: string): Promise<void> {
  // A panel path ("/editor/rehber") is a page of our own site
  const url = href.startsWith("/") && !href.startsWith("//") ? `${SITE_ORIGIN}${href}` : href;
  if (!/^https?:\/\//i.test(url) || /^https:\/\/wa\.me\//i.test(url)) {
    await Linking.openURL(url).catch(() => {});
    return;
  }
  await WebBrowser.openBrowserAsync(url, {
    presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
    controlsColor: colors.wine,
    toolbarColor: colors.night,
    dismissButtonStyle: "close",
    readerMode: false,
  }).catch(() => Linking.openURL(url).catch(() => {}));
}

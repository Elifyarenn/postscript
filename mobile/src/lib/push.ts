/**
 * Push notifications (D-406).
 *
 * The OS prompt is never shown on launch: the app first explains what it would
 * send (the "Bildirimler" card in Settings or the inbox) and asks only when the
 * member taps "İzin ver". A refusal is not asked again; the screen offers the
 * system settings instead. The in-app inbox works with or without permission.
 *
 * The token is registered against the current session, so signing out (here
 * or by revocation on the server) stops delivery. A tap opens only routes that
 * `appRouteFor` accepts; anything else falls back to the inbox.
 */
import { Linking, Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { AndroidImportance } from "expo-notifications";
import { api } from "@/api/client";
import { APP_VERSION, EAS_PROJECT_ID } from "./config";
import { appRouteFor } from "./links";
import { getJson, keys, removeKey, setJson } from "./storage";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export type PushPermission = "granted" | "denied" | "undetermined" | "unavailable";

export async function pushPermission(): Promise<PushPermission> {
  if (!Device.isDevice) return "unavailable";
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted) return "granted";
  return settings.canAskAgain ? "undetermined" : "denied";
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "PostScript",
    importance: AndroidImportance.DEFAULT,
    lightColor: "#6D1E2E",
  });
}

/**
 * Asks the OS (only after the member chose to) and registers the token.
 * Returns the resulting permission.
 */
export async function enablePush(): Promise<PushPermission> {
  if (!Device.isDevice) return "unavailable";
  await ensureAndroidChannel();
  let status = await pushPermission();
  if (status === "undetermined") {
    const answer = await Notifications.requestPermissionsAsync();
    status = answer.granted ? "granted" : answer.canAskAgain ? "undetermined" : "denied";
  }
  await setJson(keys.pushAsked, true);
  if (status === "granted") await registerCurrentToken();
  return status;
}

/** Re-registers on launch when permission already exists (tokens can rotate). */
export async function syncPushRegistration(): Promise<void> {
  if ((await pushPermission()) !== "granted") return;
  await ensureAndroidChannel();
  await registerCurrentToken().catch(() => {});
}

async function registerCurrentToken(): Promise<void> {
  const token = (
    await Notifications.getExpoPushTokenAsync(EAS_PROJECT_ID ? { projectId: EAS_PROJECT_ID } : undefined)
  ).data;
  await api("/me/push-devices", {
    method: "POST",
    body: { token, platform: Platform.OS === "ios" ? "ios" : "android", appVersion: APP_VERSION },
  });
  await setJson(keys.pushToken, token);
}

/** Stops pushes to this phone while staying signed in (the switch in Settings). */
export async function disablePush(): Promise<void> {
  const token = await getJson<string>(keys.pushToken);
  if (token) await api("/me/push-devices", { method: "DELETE", body: { token } }).catch(() => {});
  await removeKey(keys.pushToken);
}

/** Part of sign-out; the server also silences the session's devices on logout. */
export async function unregisterPushForSignOut(): Promise<void> {
  await disablePush();
  await Notifications.setBadgeCountAsync(0).catch(() => {});
}

export function openSystemSettings(): void {
  void Linking.openSettings();
}

/** Where a tapped push should go; unknown targets open the inbox. */
export function routeForPush(data: unknown): string {
  const href = data && typeof data === "object" ? (data as { href?: unknown }).href : null;
  return appRouteFor(typeof href === "string" ? href : null) ?? "/notifications";
}

/**
 * Listens for taps (also the one that launched the app) and for token
 * rotation. Returns the cleanup. `navigate` lets the root decide about the
 * sign-in gate before opening the target.
 */
export function listenForPushTaps(navigate: (route: string) => void): () => void {
  const last = Notifications.getLastNotificationResponse();
  if (last) {
    navigate(routeForPush(last.notification.request.content.data));
    Notifications.clearLastNotificationResponse();
  }
  const tap = Notifications.addNotificationResponseReceivedListener((response) => {
    navigate(routeForPush(response.notification.request.content.data));
  });
  const rotation = Notifications.addPushTokenListener(() => {
    void syncPushRegistration();
  });
  return () => {
    tap.remove();
    rotation.remove();
  };
}

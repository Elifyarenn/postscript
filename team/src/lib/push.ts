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

/** One channel per push category (D-411): Android groups and mutes them separately; the server names the channel. */
const CATEGORY_CHANNELS: [string, string][] = [
  ["team_work", "İşler"],
  ["team_documents", "Sözleşme ve belgeler"],
  ["team_announcements", "Duyurular"],
  ["team_admin", "Yönetim"],
];

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "PostScript Team",
    importance: AndroidImportance.DEFAULT,
    lightColor: "#6D1E2E",
  });
  for (const [id, name] of CATEGORY_CHANNELS) {
    await Notifications.setNotificationChannelAsync(id, { name, importance: AndroidImportance.DEFAULT, lightColor: "#6D1E2E" });
  }
}

/**
 * This phone's own switch, separate from the OS permission: turning pushes
 * off in the app must hold even though the OS still allows them. Unset means
 * "on" so a phone that granted permission before the switch existed keeps it.
 */
export async function pushSwitchOn(): Promise<boolean> {
  return (await getJson<boolean>(keys.pushEnabled)) !== false;
}

export type PushSwitchState = { on: boolean; pendingOff: boolean };

export async function pushSwitchState(): Promise<PushSwitchState> {
  return { on: await pushSwitchOn(), pendingOff: (await getJson<string>(keys.pushPendingUnregister)) !== null };
}

/**
 * Asks the OS (only after the member chose to) and registers the token.
 * Returns the resulting permission.
 */
export async function enablePush(): Promise<PushPermission> {
  if (!Device.isDevice) return "unavailable";
  await setJson(keys.pushEnabled, true);
  await removeKey(keys.pushPendingUnregister);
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

/**
 * On launch, on return to the app and on token rotation: finishes an
 * unregister that failed earlier, and re-registers only while this phone's
 * switch is on and the OS allows it.
 */
export async function syncPushRegistration(): Promise<void> {
  await retryPendingUnregister();
  if (!(await pushSwitchOn())) return;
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
    body: { token, platform: Platform.OS === "ios" ? "ios" : "android", appVersion: APP_VERSION, app: "team" },
  });
  await setJson(keys.pushToken, token);
}

/**
 * Stops pushes to this phone while staying signed in (the switch in
 * Settings). The choice is stored first, so nothing re-registers meanwhile.
 * When the server could not be told, the token is kept and the unregister is
 * retried later: "pending" means the server may still send until then.
 */
export async function disablePush(): Promise<"off" | "pending"> {
  await setJson(keys.pushEnabled, false);
  const token = await getJson<string>(keys.pushToken);
  if (!token) return "off";
  try {
    await api("/me/push-devices", { method: "DELETE", body: { token } });
  } catch {
    await setJson(keys.pushPendingUnregister, token);
    return "pending";
  }
  await removeKey(keys.pushToken);
  await removeKey(keys.pushPendingUnregister);
  return "off";
}

/** Tries a failed unregister again; true when nothing is left pending. */
export async function retryPendingUnregister(): Promise<boolean> {
  const token = await getJson<string>(keys.pushPendingUnregister);
  if (!token) return true;
  try {
    await api("/me/push-devices", { method: "DELETE", body: { token } });
  } catch {
    return false;
  }
  await removeKey(keys.pushPendingUnregister);
  if ((await getJson<string>(keys.pushToken)) === token) await removeKey(keys.pushToken);
  return true;
}

/**
 * Part of sign-out. The device switch is left as it is (it is the phone's,
 * not the member's); the server also silences the session's devices on
 * logout, so a failed DELETE here leaves nothing behind.
 */
export async function unregisterPushForSignOut(): Promise<void> {
  const token = await getJson<string>(keys.pushToken);
  if (token) await api("/me/push-devices", { method: "DELETE", body: { token } }).catch(() => {});
  await removeKey(keys.pushToken);
  await removeKey(keys.pushPendingUnregister);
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

/**
 * Whether to offer the first-sign-in explanation (D-413): once per phone,
 * only while iOS/Android have not been asked yet and the switch is off.
 */
export async function shouldOfferPushIntro(): Promise<boolean> {
  if (!Device.isDevice) return false;
  if ((await getJson<boolean>(keys.pushIntroShown)) === true) return false;
  // Unset reads as "on" for pushSwitchOn; here only a switch already turned on counts
  if ((await getJson<boolean>(keys.pushEnabled)) === true) return false;
  return (await pushPermission()) === "undetermined";
}

export async function markPushIntroShown(): Promise<void> {
  await setJson(keys.pushIntroShown, true);
}

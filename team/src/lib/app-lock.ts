/**
 * Uygulama kilidi (D-413): an optional Face ID / Touch ID / fingerprint check
 * on opening the app and on coming back after a minute away. The phone's own
 * passcode is the fallback, so a failed face scan never locks anyone out. The
 * switch belongs to the phone; the session token itself stays in the keychain
 * either way, so this is a screen lock, not a second sign-in.
 */
import * as LocalAuthentication from "expo-local-authentication";
import { getJson, keys, setJson } from "./storage";

/** Away for longer than this and the lock asks again. */
export const RELOCK_AFTER_MS = 60_000;

export type LockSupport = { available: boolean; label: string };

export async function lockSupport(): Promise<LockSupport> {
  try {
    const [hardware, enrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    return { available: hardware && enrolled, label: face ? "Face ID" : "Parmak izi" };
  } catch {
    return { available: false, label: "Biyometrik kilit" };
  }
}

export async function isLockEnabled(): Promise<boolean> {
  return (await getJson<boolean>(keys.appLock)) === true;
}

export async function unlock(reason = "PostScript Team'i açın"): Promise<boolean> {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: "Vazgeç",
      fallbackLabel: "Cihaz şifresi",
      disableDeviceFallback: false,
    });
    return result.success;
  } catch {
    return false;
  }
}

/** Turning the lock on asks once, so nobody enables a lock they cannot open. */
export async function setLockEnabled(next: boolean): Promise<boolean> {
  if (next && !(await unlock("Uygulama kilidini açmak için doğrulayın"))) return false;
  await setJson(keys.appLock, next);
  return true;
}

/** Whether coming back to the app needs the check again. */
export function needsRelock(backgroundedAt: number | null, now: number): boolean {
  return backgroundedAt !== null && now - backgroundedAt >= RELOCK_AFTER_MS;
}

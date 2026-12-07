/**
 * Values passed between auth screens in memory instead of route params, so a
 * login challenge or a bot-check token never ends up in a URL, the navigation
 * state or a crash report.
 */
import { router } from "expo-router";

let loginChallenge: string | null = null;

export function setLoginChallenge(value: string | null): void {
  loginChallenge = value;
}

/** Read once: a challenge is single-use on the server too (A5). */
export function takeLoginChallenge(): string | null {
  return loginChallenge;
}

export type BotCheckResult = { kind: "token"; token: string } | { kind: "disabled" } | { kind: "cancelled" } | { kind: "error"; message: string };

let pendingBotCheck: ((result: BotCheckResult) => void) | null = null;

/** Opens the bot-check modal and waits for its answer. Each call gets a fresh, one-time token. */
export function requestBotToken(action: "register" | "resend"): Promise<BotCheckResult> {
  pendingBotCheck?.({ kind: "cancelled" });
  return new Promise((resolve) => {
    pendingBotCheck = resolve;
    router.push({ pathname: "/auth/bot-check", params: { a: action } });
  });
}

export function resolveBotCheck(result: BotCheckResult): void {
  const resolve = pendingBotCheck;
  pendingBotCheck = null;
  resolve?.(result);
}

/** What the register form sends as `botToken`: null when Turnstile is not set up. */
export function botTokenOf(result: BotCheckResult): string | null | undefined {
  if (result.kind === "token") return result.token;
  if (result.kind === "disabled") return null;
  return undefined;
}

/**
 * Environment configuration.
 *
 * Every secret enters the application here and nowhere else, so a missing or
 * malformed variable fails loudly at boot instead of at the first request.
 */
import "server-only";
import { z } from "zod";

const booleanish = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => v === "true" || v === "1");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_URL: z.string().url().default("http://localhost:3001"),
  // Canonical host of the public site; sitemap and robots reference it, so the
  // panel's own origin (APP_URL) never leaks into crawler-facing URLs.
  SITE_URL: z.string().url().default("https://www.postscriptmag.com"),

  DATABASE_URL: z.string().min(1),

  SESSION_SECRET: z.string().min(16, "SESSION_SECRET must be at least 16 characters"),
  SESSION_MAX_AGE_DAYS: z.coerce.number().int().positive().default(30),
  SESSION_IDLE_DAYS: z.coerce.number().int().positive().default(7),

  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_SECURE: booleanish,
  MAIL_FROM: z.string().default("postscript <noreply@postscript.local>"),

  S3_ENDPOINT: z.string().default("http://localhost:9000"),
  S3_REGION: z.string().default("us-east-1"),
  S3_ACCESS_KEY_ID: z.string().default("postscript"),
  S3_SECRET_ACCESS_KEY: z.string().default("postscript"),
  S3_BUCKET: z.string().default("postscript"),
  S3_FORCE_PATH_STYLE: booleanish,
  // Published issue pictures straight from R2 (D-353), in two steps. The public
  // bucket alone turns on the copying; its public address on top turns on the
  // reader using it. Both empty: everything goes through the guarded route.
  S3_PUBLIC_BUCKET: z.string().default(""),
  PUBLIC_MEDIA_URL: z
    .string()
    .default("")
    .refine((value) => value === "" || /^https:\/\/[^/]+$/.test(value), "PUBLIC_MEDIA_URL must be https://host with no path"),

  REVALIDATE_WEBHOOK_URL: z.string().optional(),
  REVALIDATE_WEBHOOK_SECRET: z.string().optional(),

  // Optional so local runs boot without it; the cron route stays closed while unset
  CRON_SECRET: z.string().optional(),

  // Cloudflare Turnstile on the forms that mail a typed-in address (D-111); the
  // check is skipped until both are set, so a deploy cannot close registration
  TURNSTILE_SITE_KEY: z.string().optional(),
  TURNSTILE_SECRET_KEY: z.string().optional(),

  // Vercel Speed Insights (D-313). "on" in production since D-315; anywhere
  // it is not set, nothing is measured
  SPEED_INSIGHTS: z.enum(["on", "off"]).default("off"),

  // Mobile app (D-406). The Expo access token is optional: it only hardens the
  // push service once "enhanced security" is switched on in the Expo account.
  EXPO_ACCESS_TOKEN: z.string().optional(),
  // Universal / App Links: the app ids and the Android signing fingerprints.
  // While unset, the association files answer 404 and links open in the browser.
  MOBILE_IOS_APP_IDS: z.string().optional(),
  MOBILE_ANDROID_PACKAGE: z.string().optional(),
  MOBILE_ANDROID_CERT_SHA256: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

/**
 * Parsed environment. Lazy so that importing this module in a test file does
 * not require a full production environment to be present.
 */
export function env(): Env {
  if (cached) return cached;

  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".") || "(root)"}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  cached = parsed.data;
  return cached;
}

/** Only for tests: forget the memoised value after changing process.env. */
export function resetEnvCache(): void {
  cached = null;
}

export function isProduction(): boolean {
  return env().NODE_ENV === "production";
}

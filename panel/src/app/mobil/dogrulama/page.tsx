import { turnstileSiteKey } from "@/lib/turnstile";
import { MobileBotCheck } from "./mobile-bot-check";

export const metadata = { title: "Doğrulama", robots: { index: false, follow: false } };

const ACTIONS = new Set(["register", "resend"]);

/**
 * The bot check the mobile app shows in a web view before registering (D-406).
 * Turnstile only runs on our own hostname, so the app cannot render it
 * natively; this page renders it and hands the one-time token to the app.
 * The token is still verified on the server by the registration endpoint.
 */
export default async function MobileBotCheckPage({ searchParams }: { searchParams: Promise<{ a?: string }> }) {
  const { a } = await searchParams;
  const action = a && ACTIONS.has(a) ? a : "register";
  return (
    <main style={{ display: "grid", placeItems: "center", minHeight: "100vh", background: "#DED2C7", fontFamily: "Georgia, serif" }}>
      <MobileBotCheck siteKey={turnstileSiteKey()} action={action} />
    </main>
  );
}

import type { Metadata } from "next";
import { z } from "zod";
import Link from "next/link";
import { guardManorGame } from "@/lib/auth/guard";
import { bodyFont, capsFont, italicFont } from "@/lib/fonts";
import { NO_INDEX } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { manorCover } from "@/services/manor-game";
import { manorGameIsPublic } from "@/services/issue-pages";
import { ManorGame } from "@/components/manor-game";
import { Wordmark } from "@/components/site-ui";

// Out of search and out of the sitemap: a closed preview until a published
// issue carries the game's page (D-263, D-389), and after that a page of the
// issue rather than a destination of its own. The guard is the lock.
export const metadata: Metadata = {
  title: "Lanetli Malikâneden Çıkabilecek Misin?",
  robots: NO_INDEX,
};

/**
 * The game's own dark frame (D-263), holding one magazine page that never
 * scrolls (D-266). The wordmark, the faces and the burgundy are the
 * magazine's, so it still reads as PostScript.
 */
/** The issue the reader came from, as the game page's link names it (D-389). */
const issueParam = z.coerce.number().int().min(1).max(9999);

export default async function ManorGamePage({
  searchParams,
}: {
  searchParams: Promise<{ sayi?: string | string[] }>;
}) {
  const open = await manorGameIsPublic();
  if (!open) await guardManorGame();

  const { sayi } = await searchParams;
  const from = issueParam.safeParse(Array.isArray(sayi) ? sayi[0] : sayi);
  // Only a number goes into the address, so the link cannot be pointed elsewhere
  const returnTo = from.success
    ? { href: `/magazine/issues/${from.data}/oku`, label: "Dergiye dön" }
    : undefined;

  return (
    <div className={cn("manor", bodyFont.variable, capsFont.variable, italicFont.variable)}>
      <a href="#manor-main" className="manor-skip">
        Oyuna geç
      </a>
      <header className="manor-bar">
        <Link href="/" className="manor-brand" aria-label="PostScript Dergi ana sayfa">
          <Wordmark />
        </Link>
        {returnTo ? (
          <Link href={returnTo.href} className="manor-badge">
            ‹ {returnTo.label}
          </Link>
        ) : (
          !open && <p className="manor-badge">Kapalı önizleme</p>
        )}
      </header>

      <main id="manor-main" tabIndex={-1} className="manor-main">
        <ManorGame cover={manorCover()} returnTo={returnTo} />
      </main>

      <footer className="manor-foot">
        <p>PostScript Dergi · Eğlence &amp; Dedikodu</p>
        <p>
          Designed by{" "}
          <a href="https://www.elifyarencekic.com/" target="_blank" rel="noopener noreferrer">
            Elif Yaren Çekiç
          </a>{" "}
          &amp; Tuanna Demir
        </p>
      </footer>
    </div>
  );
}

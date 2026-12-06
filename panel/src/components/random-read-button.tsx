"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Shuffle } from "lucide-react";

/**
 * What this tab was given lately, newest last. Kept in the page's memory and
 * nowhere else (only localStorage is allowed, and this is not worth a line in
 * the privacy notice): moving around the site keeps it, a reload forgets it.
 */
const recent: string[] = [];
const REMEMBERED = 5;

/** "Rastgele Oku" (D-401): a random published article, opened at its first page in the magazine. */
export function RandomReadButton({ className }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <a
      href="/rastgele"
      className={className}
      aria-busy={busy || undefined}
      onClick={async (event) => {
        // A new tab or window keeps the plain address
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          const response = await fetch(`/api/rastgele?haric=${encodeURIComponent(recent.join(","))}`, { cache: "no-store" });
          const picked = (await response.json()) as { slug: string | null; href: string };
          if (picked.slug) {
            recent.push(picked.slug);
            if (recent.length > REMEMBERED) recent.shift();
          }
          router.push(picked.href);
        } catch {
          router.push("/rastgele");
        } finally {
          setBusy(false);
        }
      }}
    >
      <Shuffle aria-hidden />
      {busy ? "Seçiliyor…" : "Rastgele oku"}
    </a>
  );
}

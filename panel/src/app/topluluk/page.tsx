import Link from "next/link";
import { redirect } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { readerSession } from "@/lib/auth/guard";
import { SiteShell } from "@/components/site-shell";
import { SiteTitle } from "@/components/site-ui";

export const metadata = pageMetadata({
  title: "Topluluk",
  description: "PostScript topluluğu: okurların paylaşımları, konu toplulukları, mesajlar ve kaydedilen yazılar.",
  path: "/topluluk",
});

/** What a member finds behind the door; each line is a part of /social that exists. */
const FEATURES = [
  { title: "Akış ve Keşfet", text: "Takip ettiğin üyelerin paylaşımları ve son 30 günün öne çıkanları." },
  { title: "Konu toplulukları", text: "İlgi alanına göre gruplar; katıldığın toplulukta sen de paylaşırsın." },
  { title: "Mesajlar ve Anonim Kutu", text: "Üyelerle birebir yazış, istersen adını vermeden soru al." },
  { title: "Kaydedilenler", text: "Beğendiğin yazıları kaydet, kaldığın yerden okumaya devam et." },
] as const;

/**
 * The header's "Topluluk" for a visitor without a session (D-401). The
 * community itself (/social) asks for a session and sent a visitor straight to
 * the bare sign-in form, which said nothing about why; this page says what is
 * there and how to get in. A member is sent on to the community at once.
 */
export default async function CommunityWelcomePage() {
  if (await readerSession()) redirect("/social");

  return (
    <SiteShell user={null}>
      <SiteTitle description="Okurların, yazarların ve çizerlerin buluştuğu yer.">Topluluk</SiteTitle>

      <div className="community-welcome">
        <p className="community-welcome-lead">
          Dergiyi okumak için hesap gerekmez. Topluluk ise üyelere açık: paylaşmak, yazışmak ve yazıları kaydetmek için
          ücretsiz bir hesapla giriş yapman yeterli.
        </p>

        <ul className="community-welcome-list">
          {FEATURES.map((feature) => (
            <li key={feature.title}>
              <h2>{feature.title}</h2>
              <p>{feature.text}</p>
            </li>
          ))}
        </ul>

        <div className="community-welcome-actions">
          <Link href="/register" className="site-button">
            Hemen katıl
          </Link>
          <Link href="/login" className="site-more">
            Zaten üyeyim, giriş yap
          </Link>
        </div>
      </div>
    </SiteShell>
  );
}

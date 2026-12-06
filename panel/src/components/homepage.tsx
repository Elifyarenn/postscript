/**
 * The magazine's front page (D-112), drawn from the "ana sayfa" designs: the
 * issue over the collage, the writing areas with their pictures and the
 * issue's movie, series, book and artwork cards beside its playlist.
 *
 * A server component; the header and the member menu come from `SiteShell`.
 * Of the session one fact reaches this file: whether the reader is a signed-in
 * member, the only kind of reader who may open the playlist (D-132).
 */
import Image, { type StaticImageData } from "next/image";
import { formatReleaseMoment } from "@/lib/countdown";
import { areaNameLang } from "@/lib/writer-areas";
import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import heroCollage from "@/assets/design/hero-collage.webp";
import artworkWeiss from "@/assets/design/artwork-weiss-obsession.webp";
import bookMasumiyet from "@/assets/design/book-masumiyet-muzesi.webp";
import movieBlackSwan from "@/assets/design/movie-black-swan.webp";
import seriesYou from "@/assets/design/series-you.webp";
import { CARD_LABELS, type IssueCard, type IssueCardImage, type IssueExtras } from "@/lib/issue-extras";
import { formatIssueNumber } from "@/lib/site";
import { spotifyEmbedUrl } from "@/lib/spotify";
import { IssueCardRail } from "./issue-card-rail";
import { SpotifyPlayer } from "./spotify-player";
import { CategoryCard } from "./category-card";
import { CollageCredit, Sparkle } from "./site-ui";
import { RandomReadButton } from "./random-read-button";
import { formatDate } from "@/lib/utils";

/** An article as the front page lists it (D-401). */
export type HomeArticle = {
  title: string;
  slug: string;
  category: string | null;
  authorName: string | null;
  readerHref: string | null;
};

/** A published issue in the front page's archive (D-401). */
export type HomeArchiveIssue = {
  number: number;
  title: string;
  publishedAt: Date | null;
  coverUrl: string | null;
};

function HomeArticleList({ items, label }: { items: HomeArticle[]; label: string }) {
  return (
    <ul className="home-articles" aria-label={label}>
      {items.map((item) => (
        <li key={item.slug} className="home-article">
          {item.category && (
            <Link href={`/magazine?kategori=${encodeURIComponent(item.category)}`} className="home-article-kicker" lang={areaNameLang(item.category)}>
              {item.category}
            </Link>
          )}
          <h3 className="home-article-title">
            <Link href={`/magazine/articles/${item.slug}`}>{item.title}</Link>
          </h3>
          <p className="home-article-meta">
            {item.authorName && <span>{item.authorName}</span>}
            {item.readerHref && (
              <Link href={item.readerHref} className="home-article-read">
                Dergide oku
              </Link>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}

const CARD_IMAGES: Record<IssueCardImage, StaticImageData> = {
  "black-swan": movieBlackSwan,
  you: seriesYou,
  "masumiyet-muzesi": bookMasumiyet,
  "weiss-obsession": artworkWeiss,
};

function cardImageAlt(card: IssueCard): string {
  const name = `${card.title} (${card.year})`;
  if (card.kind === "book") return `${card.credit}, ${name} kitap kapağı`;
  if (card.kind === "artwork") return `${card.credit}, ${name}`;
  return `${name} afişi`;
}

export type HomeIssue = {
  number: number;
  /** False for the announced issue before it is out: nothing to read yet (D-187). */
  published: boolean;
  title: string;
  theme: string | null;
  href: string;
  /** The title's language when it is not Turkish; it is set in capitals. */
  titleLang?: string;
};

export function HomePage({
  issue,
  areas,
  extras,
  member,
  recent,
  selection,
  archive,
}: {
  issue: HomeIssue;
  /** Active writing area names, in the admin's order. */
  areas: string[];
  extras: IssueExtras | null;
  /** A signed-in member, who accepted the privacy notice on joining. */
  member: boolean;
  /** The newest published web articles. */
  recent: HomeArticle[];
  /** Published articles of the issue on the banner, in page order. */
  selection: HomeArticle[];
  /** Every published issue, newest first. */
  archive: HomeArchiveIssue[];
}) {
  const playlistEmbed = extras?.playlist ? spotifyEmbedUrl(extras.playlist.spotifyUrl) : null;
  const cards = extras?.cards ?? [];
  const releaseText =
    !issue.published && extras?.release ? `${formatReleaseMoment(extras.release.at)}'de yayında` : null;
  const hasExtras = extras !== null && (cards.length > 0 || Boolean(extras.playlist));
  // Issue 2 is "Gotizm" in both fields; the banner says it once (D-390)
  const theme =
    issue.theme && issue.theme.trim().toLocaleLowerCase("tr") !== issue.title.trim().toLocaleLowerCase("tr")
      ? issue.theme
      : null;

  return (
    <>
      <h1 className="sr-only">PostScript Dergi</h1>

      <section className="home-hero" aria-labelledby="home-issue-title">
        <Image
          src={heroCollage}
          alt=""
          fill
          sizes="(min-width: 1320px) 1320px, 100vw"
          className="home-hero-art"
          placeholder="blur"
          loading="eager"
          fetchPriority="high"
        />
        <CollageCredit />

        <div className="home-hero-copy">
          <p className="hero-issue">Sayı {formatIssueNumber(issue.number)}</p>
          <h2 id="home-issue-title" className="hero-title fit-line" lang={issue.titleLang}>
            {issue.title}
          </h2>
          {/* Before launch the front page never said when (D-254); the same words
              as the countdown on the issues page */}
          {(theme || releaseText) && (
            <p className="hero-theme">
              {theme}
              {theme && releaseText && <br />}
              {releaseText}
            </p>
          )}
          {issue.published ? (
            <Link href={issue.href} className="site-outline-button">
              Hemen oku!
            </Link>
          ) : (
            // Nothing to open before the issue is out, so no link that leads
            // nowhere (D-390); publishing turns it into "Hemen oku!" by itself
            <span className="site-outline-button is-disabled" aria-disabled="true">
              Yakında
            </span>
          )}
        </div>

        <div className="hero-side">
          <Sparkle className="hero-star" />
          {areas.length > 0 && (
            <ul className="hero-categories" aria-label="Yazı alanları">
              {areas.slice(0, 4).map((name) => (
                <li key={name}>
                  <Link href={`/magazine?kategori=${encodeURIComponent(name)}`} lang={areaNameLang(name)}>
                    {name}
                  </Link>
                </li>
              ))}
              {areas.length > 4 && (
                <li>
                  <Link href="/kategoriler">Ve dahası…</Link>
                </li>
              )}
            </ul>
          )}
        </div>
      </section>

      <section className="home-section" id="kategoriler" aria-labelledby="home-categories-title">
        <div className="site-section-head">
          <h2 id="home-categories-title" className="site-caps-title fit-line">
            Kategoriler
          </h2>
          <Link href="/kategoriler" className="site-more">
            Tümünü gör <ArrowRight aria-hidden />
          </Link>
        </div>

        {areas.length === 0 ? (
          <p className="home-empty">Yazı alanları çok yakında burada.</p>
        ) : (
          <ul className="category-rail">
            {areas.map((name, index) => (
              <li key={name}>
                <CategoryCard name={name} index={index} sizes="(min-width: 1280px) 14rem, 12rem" />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="home-section" aria-labelledby="home-recent-title">
        <div className="site-section-head">
          <h2 id="home-recent-title" className="site-caps-title fit-line">
            Son yazılar
          </h2>
          <Link href="/magazine" className="site-more">
            Tümünü gör <ArrowRight aria-hidden />
          </Link>
        </div>
        {recent.length === 0 ? (
          <p className="home-empty">Web yazıları yakında burada; sayıları şimdiden okuyabilirsiniz.</p>
        ) : (
          <HomeArticleList items={recent} label="Son yayımlanan yazılar" />
        )}
      </section>

      {recent.length > 0 && (
        <section className="home-section home-random" aria-labelledby="home-random-title">
          <Sparkle className="home-random-star" />
          <div>
            <h2 id="home-random-title" className="home-random-title">
              Ne okuyacağına karar veremedin mi?
            </h2>
            <p>Yayımlanmış yazılardan birini seçelim; dergide başladığı sayfada açılsın.</p>
          </div>
          <RandomReadButton className="site-outline-button home-random-button" />
        </section>
      )}

      <section className="home-section home-about" aria-labelledby="home-about-title">
        <h2 id="home-about-title" className="site-caps-title fit-line">
          <span lang="en">PostScript</span> nedir?
        </h2>
        <p>
          <span lang="en">PostScript</span>, hayalperestler, aşırı düşünenler, maceracılar ve meraklı zihinler için
          oluşturulmuş dijital bir dergi topluluğudur. Edebiyat, psikoloji ve kültür üzerine yazılar yayımlayan, kâr
          amacı gütmeyen Türkçe bir e-dergiyiz.
        </p>
        <Link href="/hakkinda" className="site-more">
          Hakkımızda <ArrowRight aria-hidden />
        </Link>
      </section>

      {archive.length > 0 && (
        <section className="home-section" aria-labelledby="home-archive-title">
          <div className="site-section-head">
            <h2 id="home-archive-title" className="site-caps-title fit-line">
              Sayı arşivi
            </h2>
            <Link href="/magazine/issues" className="site-more">
              Tüm sayılar <ArrowRight aria-hidden />
            </Link>
          </div>
          <ul className="home-archive">
            {archive.map((row) => (
              <li key={row.number}>
                <Link href={`/magazine/issues/${row.number}`} className="home-archive-item">
                  <span className={row.coverUrl ? "issue-cover has-image" : "issue-cover"}>
                    {row.coverUrl ? (
                      // The issue's first page, the cover the reader opens on (D-400)
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={row.coverUrl} alt="" loading="lazy" decoding="async" />
                    ) : (
                      <span>{formatIssueNumber(row.number)}</span>
                    )}
                  </span>
                  <span className="home-archive-number">Sayı {formatIssueNumber(row.number)}</span>
                  <span className="home-archive-title">{row.title}</span>
                  {row.publishedAt && <span className="home-archive-date">{formatDate(row.publishedAt)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selection.length > 0 && (
        <section className="home-section" aria-labelledby="home-selection-title">
          <div className="site-section-head">
            <h2 id="home-selection-title" className="site-caps-title fit-line">
              Sayı {formatIssueNumber(issue.number)} seçkisi
            </h2>
            <Link href={issue.href} className="site-more">
              Sayıya git <ArrowRight aria-hidden />
            </Link>
          </div>
          <HomeArticleList items={selection} label={`Sayı ${formatIssueNumber(issue.number)} yazıları`} />
        </section>
      )}

      {hasExtras && (
        // The design keeps the playlist still at the right while the issue's cards slide
        // past it; on a phone the playlist drops below the rail (D-119)
        <section className="issue-extras-row" aria-label={`Sayı ${formatIssueNumber(issue.number)} seçkisi`}>
          {cards.length > 0 && (
            // Opens at the first card; the reader slides on to the rest (D-121).
            // The rail carries its own dots and moves on by itself (D-225)
            <IssueCardRail count={cards.length}>
              {cards.map((card) => {
                const image = CARD_IMAGES[card.image];
                // Posters and covers stand upright; the painting lies flat and gets a wider card
                const upright = image.height > image.width;
                return (
                  <article
                    key={`${card.kind}-${card.title}`}
                    className={`extra-panel ${upright ? "extra-poster" : "extra-art"}`}
                  >
                    <div className="extra-artwork">
                      <Image
                        src={image}
                        alt={cardImageAlt(card)}
                        // Measured drawn widths (D-313): a poster is 201 px at every
                        // width, the painting 274–507 px; "90vw" fetched twice that
                        sizes={upright ? "13rem" : "(min-width: 1280px) 26rem, (min-width: 640px) 23rem, 85vw"}
                      />
                      <div className="space-y-4">
                        <h3 className="extra-heading" lang={card.lang}>
                          {card.title} ({card.year}) - {card.credit}
                        </h3>
                        <p className="extra-text">{card.text}</p>
                      </div>
                    </div>
                    <p className="extra-label">{CARD_LABELS[card.kind]}</p>
                  </article>
                );
              })}
            </IssueCardRail>
          )}

          {extras.playlist && (
            <article className="extra-player" aria-labelledby="player-title">
              <SpotifyPlayer
                // A visitor is never handed the player's address, so nothing of theirs reaches Spotify
                embedUrl={member ? playlistEmbed : null}
                locked={!member && playlistEmbed !== null}
                title={`Sayı ${formatIssueNumber(issue.number)} çalma listesi (Spotify)`}
                headingId="player-title"
                listName={extras.playlist.name}
                tracks={extras.playlist.tracks}
                heading={
                  <>
                    <Star aria-hidden fill="currentColor" /> Çalma listesi
                  </>
                }
              />
            </article>
          )}
        </section>
      )}
    </>
  );
}

/**
 * Turns the reader's raw issue into the serialisable pages the reader draws
 * (D-234, D-240). Shared by the web reader and the mobile API (D-406), so both
 * sanitise markdown, pick the extras and resolve block pictures the same way.
 */
import "server-only";
import { renderMarkdown } from "@/lib/markdown";
import { CARD_LABELS, issueExtrasFor } from "@/lib/issue-extras";
import { templateOf } from "@/lib/issue-templates";
import type { ReaderExtras, ReaderPage } from "@/lib/issue-reader";
import type { IssueReader } from "@/services/issue-pages";

export async function toReaderPages(reader: IssueReader): Promise<ReaderPage[]> {
  const extrasSource = issueExtrasFor(reader.issue.number);
  const extras: ReaderExtras | null = extrasSource
    ? {
        picks: (extrasSource.cards ?? []).map((card) => ({
          kind: CARD_LABELS[card.kind] ?? card.kind,
          title: card.title,
          credit: card.credit,
          year: card.year,
          text: card.text,
        })),
        playlist: extrasSource.playlist
          ? {
              name: extrasSource.playlist.name ?? null,
              tracks: extrasSource.playlist.tracks ?? [],
            }
          : null,
      }
    : null;

  return Promise.all(
    reader.pages.map(async (page) => {
      const template = templateOf(page.template);
      // Only the pages that show them carry the issue's picks and playlist
      const wantsExtras = page.template === "picks" || page.template === "playlist";
      const hasPlaylistBlock = page.blocks.some((block) => block.kind === "playlist");

      return {
        id: page.id,
        position: page.position,
        template: page.template,
        templateLabel: template.label,
        bleed: template.bleed ?? false,
        inContents: page.inContents,
        tocTitle: page.tocTitle,
        heading: page.heading,
        standfirst: page.standfirst,
        byline: page.byline,
        bodyHtml: page.body ? await renderMarkdown(page.body) : null,
        caption: page.caption,
        section: page.section,
        imageUrl: page.imageUrl,
        imageAlt: page.imageAlt,
        imageWidth: page.imageWidth,
        imageHeight: page.imageHeight,
        label: page.label,
        transcript: page.transcript,
        blocks: page.blocks,
        hotspots: page.hotspots,
        article: page.article
          ? {
              title: page.article.title,
              slug: page.article.slug,
              authorName: page.article.authorName,
              // A designed page is its picture; the linked article's words reach it as
              // the text layer, so they are not sent a second time (D-401)
              bodyHtml: page.article.body && !page.imageUrl ? await renderMarkdown(page.article.body) : null,
            }
          : null,
        // Block pictures follow the page picture: the guarded route, or the public copy (D-353)
        mediaUrls: Object.fromEntries(
          page.blocks.flatMap((block) => {
            if (block.kind === "zoom" && block.mediaId) {
              return [[block.mediaId, reader.pictureUrl(page.id, block.mediaId)]];
            }
            if (block.kind === "gallery") {
              return block.mediaIds.map((id) => [id, reader.pictureUrl(page.id, id)]);
            }
            return [];
          }),
        ),
        extras: wantsExtras || hasPlaylistBlock ? extras : null,
      };
    }),
  );

}

/**
 * Which issue the front page banner shows (D-390): the issue being made while
 * it is not out yet, otherwise the newest published one. Pure, so the choice
 * is unit tested; the view reads the rows.
 *
 * The issue being made is announced only once its pages are in. Publishing
 * an issue moves the active issue on to the next open one at once (D-330);
 * without this, a next issue created early would take the banner the moment
 * the last one came out, and the banner would never say "Hemen oku!".
 */
type IssueLike = { number: number };

export function pickBannerIssue<P extends IssueLike, A extends IssueLike>(
  newestPublished: P | undefined,
  active: A | null,
  activeHasPages: boolean,
): { issue: A; upcoming: true } | { issue: P; upcoming: false } | null {
  // The active issue is never a published one (D-330); a lower number would be
  // a stale setting pointing behind what readers already have
  if (active && activeHasPages && (!newestPublished || active.number > newestPublished.number)) return { issue: active, upcoming: true };
  return newestPublished ? { issue: newestPublished, upcoming: false } : null;
}

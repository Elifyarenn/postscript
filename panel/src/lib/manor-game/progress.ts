/**
 * What the player's own browser remembers about the manor game (D-396), so
 * the count can tell a first time from a repeat. It is kept in the browser
 * (localStorage, `ps-manor`). A start says only "first time" or not; a choice
 * carries the list of endings reached before, which the server reads to tell
 * a first ending and does not store (the KVKK notice says so). A browser that
 * keeps nothing counts every start as a first one.
 */
export const MANOR_PROGRESS_KEY = "ps-manor";

export type ManorProgress = { played: boolean; endings: string[] };

const EMPTY: ManorProgress = { played: false, endings: [] };

/** Whatever is stored, even something broken or written by hand, reads safely. */
export function parseManorProgress(raw: string | null): ManorProgress {
  if (!raw) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return EMPTY;
    const { played, endings } = value as { played?: unknown; endings?: unknown };
    return {
      played: played === true,
      endings: Array.isArray(endings)
        ? endings.filter((id): id is string => typeof id === "string" && id.length <= 96).slice(0, 64)
        : [],
    };
  } catch {
    return EMPTY;
  }
}

export function withEnding(progress: ManorProgress, id: string): ManorProgress {
  return progress.endings.includes(id) ? progress : { ...progress, endings: [...progress.endings, id].slice(0, 64) };
}

export function readManorProgress(): ManorProgress {
  try {
    return parseManorProgress(window.localStorage.getItem(MANOR_PROGRESS_KEY));
  } catch {
    return EMPTY;
  }
}

export function writeManorProgress(progress: ManorProgress): void {
  try {
    window.localStorage.setItem(MANOR_PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Storage off or full: the next start simply counts as a first one again
  }
}

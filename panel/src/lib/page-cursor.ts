/**
 * Keyset cursors for the mobile lists (D-406). A page ends at a (time, key)
 * pair rather than a bare time: rows sharing a timestamp at the page edge used
 * to fall between pages. Times compare at millisecond precision because the
 * cursor travels as an ISO string (JS dates stop at milliseconds, Postgres
 * keeps microseconds); the cursor is cast in SQL rather than bound as a Date,
 * so PGlite and postgres.js read it alike (D-078).
 *
 * Wire form: `<ISO time>~<kind>~<uuid>`. A bare ISO time (the first app
 * builds) still works and means "strictly older".
 */
import { and, desc, lt, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

export type PageCursor = { at: Date; kind: string | null; id: string | null };

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const COMPOSITE = new RegExp(`^(\\d{4}-\\d{2}-\\d{2}T[0-9:.]+(?:Z|[+-]\\d{2}:\\d{2}))~([a-z])~(${UUID})$`);
const ISO = /^\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:\d{2})$/;

export function encodeCursor(at: Date, kind: string, id: string): string {
  return `${at.toISOString()}~${kind}~${id}`;
}

/** The cursor, null when absent, or undefined when malformed (the caller answers 400). */
export function parseCursor(raw: string | null): PageCursor | null | undefined {
  if (!raw) return null;
  const composite = COMPOSITE.exec(raw);
  if (composite) {
    const at = new Date(composite[1]!);
    return Number.isNaN(at.getTime()) ? undefined : { at, kind: composite[2]!, id: composite[3]! };
  }
  if (ISO.test(raw)) {
    const at = new Date(raw);
    return Number.isNaN(at.getTime()) ? undefined : { at, kind: null, id: null };
  }
  return undefined;
}

function millis(column: AnyColumn): SQL {
  return sql`date_trunc('milliseconds', ${column})`;
}

/**
 * Rows of one table (`kind`) that come after the cursor in the order
 * (time desc, kind desc, id desc). With several tables merged into one list,
 * each gets its own kind letter; at equal times a later letter sorts first.
 */
export function afterCursor(cursor: PageCursor | null, time: AnyColumn, id: AnyColumn, kind: string): SQL | undefined {
  if (!cursor) return undefined;
  const at = sql`${cursor.at.toISOString()}::timestamptz`;
  const older = lt(millis(time), at);
  if (!cursor.kind || !cursor.id) return older;
  const same = sql`${millis(time)} = ${at}`;
  if (kind < cursor.kind) return or(older, same);
  if (kind > cursor.kind) return older;
  return or(older, and(same, sql`${id} < ${cursor.id}::uuid`));
}

/** The matching ORDER BY for one table. */
export function cursorOrder(time: AnyColumn, id: AnyColumn): SQL[] {
  return [desc(millis(time)), desc(id)];
}

/** Sorts merged entries the way `afterCursor` pages them. */
export function compareEntries(a: { at: Date; kind: string; id: string }, b: { at: Date; kind: string; id: string }): number {
  return b.at.getTime() - a.at.getTime() || (a.kind === b.kind ? (a.id < b.id ? 1 : a.id > b.id ? -1 : 0) : a.kind < b.kind ? 1 : -1);
}

/**
 * "@handle" detection, the same rule as panel/src/lib/post-text.ts (D-294), so
 * the app links exactly the mentions the web links and the server notified.
 */
const MENTION = /(^|[^a-z0-9_@./])@([a-z0-9_]{3,20})(?![a-z0-9_])/gi;

export type PostSegment = { type: "text"; value: string } | { type: "mention"; username: string; value: string };

export function segmentPostBody(body: string): PostSegment[] {
  const segments: PostSegment[] = [];
  let last = 0;
  for (const match of body.matchAll(MENTION)) {
    const start = match.index! + match[1]!.length;
    if (start > last) segments.push({ type: "text", value: body.slice(last, start) });
    const value = `@${match[2]!}`;
    segments.push({ type: "mention", username: match[2]!.toLowerCase(), value });
    last = start + value.length;
  }
  if (last < body.length) segments.push({ type: "text", value: body.slice(last) });
  return segments;
}

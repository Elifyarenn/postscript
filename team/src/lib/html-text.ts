/**
 * The panel sends article and page bodies as sanitised HTML (rehype-sanitize).
 * The app draws them as native text instead of embedding a web view, so the
 * markup is reduced to a few block kinds here. Nothing is ever executed or
 * rendered as markup: tags are dropped and entities decoded to plain text.
 */

export type TextBlock =
  | { kind: "heading"; level: 2 | 3; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "item"; text: string; ordinal: number | null };

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  shy: "",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const value = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      // Out-of-range or control code points would break the text layout
      return Number.isFinite(value) && value > 31 && value < 0x110000 ? String.fromCodePoint(value) : "";
    }
    return NAMED[code.toLowerCase()] ?? whole;
  });
}

/** Tags out, entities decoded, whitespace collapsed; `<br>` kept as a newline. */
export function stripTags(html: string): string {
  const withBreaks = html.replace(/<br\s*\/?>/gi, "\n");
  const bare = withBreaks.replace(/<[^>]*>/g, "");
  return decodeEntities(bare)
    .replace(/[ \t\r\f\v]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();
}

/** Splits sanitised HTML into native-renderable blocks, in document order. */
export function htmlToBlocks(html: string | null | undefined): TextBlock[] {
  if (!html) return [];
  // Scripts and styles cannot survive the panel's sanitiser, but their text must never show if one did
  const clean = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, "");
  const blocks: TextBlock[] = [];
  const pattern = /<(h[1-6]|p|blockquote|li|ol|ul|pre)(\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  let ordinal = 0;
  let inOrdered = false;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushLoose = (chunk: string) => {
    const text = stripTags(chunk);
    if (text) blocks.push({ kind: "paragraph", text });
  };

  while ((match = pattern.exec(clean))) {
    pushLoose(clean.slice(lastIndex, match.index));
    lastIndex = pattern.lastIndex;
    const tag = match[1]!.toLowerCase();
    const inner = match[3] ?? "";
    if (tag === "ol" || tag === "ul") {
      // Lists hold <li>s: walk them in place so the numbering follows the list kind
      inOrdered = tag === "ol";
      ordinal = 0;
      for (const item of inner.matchAll(/<li(\s[^>]*)?>([\s\S]*?)<\/li>/gi)) {
        const text = stripTags(item[2] ?? "");
        if (!text) continue;
        ordinal += 1;
        blocks.push({ kind: "item", text, ordinal: inOrdered ? ordinal : null });
      }
      continue;
    }
    const text = stripTags(inner);
    if (!text) continue;
    if (tag.startsWith("h")) blocks.push({ kind: "heading", level: tag === "h1" || tag === "h2" ? 2 : 3, text });
    else if (tag === "blockquote") blocks.push({ kind: "quote", text });
    else if (tag === "li") blocks.push({ kind: "item", text, ordinal: null });
    else blocks.push({ kind: "paragraph", text });
  }
  pushLoose(clean.slice(lastIndex));
  return blocks;
}

/** One plain string, for sharing, accessibility labels and short previews. */
export function htmlToPlainText(html: string | null | undefined): string {
  return htmlToBlocks(html)
    .map((block) => block.text)
    .join("\n\n");
}

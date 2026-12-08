/** A copy of panel/src/lib/word-count.ts (D-330): the same count while typing as in the queues. */
export function countWords(markdown: string | null | undefined): number {
  if (!markdown) return 0;
  const text = markdown
    // Comments and tags: raw HTML is never rendered (D-012), but pasted text
    // may still carry it and a tag is not a word
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/?[a-zA-Z][^>]*>/g, " ")
    .replace(/&(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    // A reference definition ("[1]: https://…") is a target, not text
    .replace(/^\s*\[[^\]]+\]:\s*\S+.*$/gm, " ")
    .replace(/<?https?:\/\/\S+>?/g, " ")
    // "1." opening a numbered list item is a mark, not a number in the text
    .replace(/^(\s*(?:>\s*)*)\d+[.)](?=\s)/gm, "$1 ")
    // Hyphens inside a word ("e-posta") keep it one word; marks around it go
    .replace(/[#>*_`~|=+]/g, " ")
    .replace(/(^|\s)[-–—]+(?=\s|$)/g, " ");
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

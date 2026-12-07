import { decodeEntities, htmlToBlocks, htmlToPlainText, stripTags } from "../html-text";

describe("stripTags", () => {
  it("drops markup, keeps line breaks and decodes entities", () => {
    expect(stripTags("<strong>Kalın</strong> &amp; <em>eğik</em><br/>ikinci")).toBe("Kalın & eğik\nikinci");
  });

  it("never lets a tag through as text", () => {
    expect(stripTags('<img src=x onerror="alert(1)">merhaba')).toBe("merhaba");
  });
});

describe("decodeEntities", () => {
  it("handles named and numeric forms and refuses control characters", () => {
    expect(decodeEntities("&laquo;a&raquo; &#8212; &#x15F; &#7;")).toBe("«a» — ş ");
    expect(decodeEntities("&unknown;")).toBe("&unknown;");
  });
});

describe("htmlToBlocks", () => {
  it("keeps the document order of headings, paragraphs, quotes and lists", () => {
    const html =
      "<h2>Başlık</h2><p>Bir <a href='https://x'>bağlantı</a>.</p><blockquote><p>Alıntı</p></blockquote>" +
      "<ol><li>bir</li><li>iki</li></ol><ul><li>madde</li></ul>";
    expect(htmlToBlocks(html)).toEqual([
      { kind: "heading", level: 2, text: "Başlık" },
      { kind: "paragraph", text: "Bir bağlantı." },
      { kind: "quote", text: "Alıntı" },
      { kind: "item", text: "bir", ordinal: 1 },
      { kind: "item", text: "iki", ordinal: 2 },
      { kind: "item", text: "madde", ordinal: null },
    ]);
  });

  it("drops script and style contents entirely", () => {
    expect(htmlToBlocks("<script>steal()</script><p>metin</p><style>p{}</style>")).toEqual([{ kind: "paragraph", text: "metin" }]);
  });

  it("turns loose text into a paragraph and ignores empty input", () => {
    expect(htmlToBlocks("sadece metin")).toEqual([{ kind: "paragraph", text: "sadece metin" }]);
    expect(htmlToBlocks(null)).toEqual([]);
    expect(htmlToBlocks("<p>  </p>")).toEqual([]);
  });

  it("joins blocks into plain text for sharing", () => {
    expect(htmlToPlainText("<p>a</p><p>b</p>")).toBe("a\n\nb");
  });
});

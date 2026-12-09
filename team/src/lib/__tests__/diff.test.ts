import { diffLines, diffSummary } from "../diff";

describe("diffLines (D-413)", () => {
  it("keeps shared lines and marks what was removed and added", () => {
    const lines = diffLines("Başlık\nEski cümle\nSon", "Başlık\nYeni cümle\nSon\nEk");
    expect(lines).toEqual([
      { kind: "same", text: "Başlık" },
      { kind: "removed", text: "Eski cümle" },
      { kind: "added", text: "Yeni cümle" },
      { kind: "same", text: "Son" },
      { kind: "added", text: "Ek" },
    ]);
    expect(diffSummary(lines)).toEqual({ added: 2, removed: 1 });
  });

  it("reports no change for the same text, whatever the line endings", () => {
    expect(diffSummary(diffLines("a\r\nb", "a\nb"))).toEqual({ added: 0, removed: 0 });
  });
});

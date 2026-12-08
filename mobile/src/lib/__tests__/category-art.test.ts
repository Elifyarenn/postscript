import { categoryArtKey } from "../category-art";

describe("categoryArtKey", () => {
  it("matches the site's keywords, Turkish and English", () => {
    expect(categoryArtKey("Tarih & Dünya", 0)).toBe("history");
    expect(categoryArtKey("Lifestyle & Fashion", 0)).toBe("lifestyle");
    expect(categoryArtKey("PSİKOLOJİ", 0)).toBe("psychology");
  });

  it("takes the pictures in turn when no word matches", () => {
    expect(categoryArtKey("Xyz", 0)).toBe("art");
    expect(categoryArtKey("Xyz", 1)).toBe("science");
    expect(categoryArtKey("Xyz", 11)).toBe("art");
  });
});

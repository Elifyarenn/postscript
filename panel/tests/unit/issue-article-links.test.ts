// Linking an issue's pages to its articles and the daily publishing days (D-401)
import { describe, expect, it } from "vitest";
import {
  dailySlots,
  isCalendarDay,
  matchPagesToArticles,
  normalizeTitle,
  turkeyDay,
  turkeyMidnight,
} from "@/lib/issue-article-links";

const page = (id: string, position: number, tocTitle: string | null, articleId: string | null = null) => ({
  id,
  position,
  tocTitle,
  articleId,
});
const article = (id: string, title: string, status = "ready_for_publishing") => ({ id, title, status });

describe("normalizeTitle", () => {
  it("ignores Turkish case, quote marks and a trailing full stop", () => {
    expect(normalizeTitle("YIKIMDAN İKONA: Ananke’nin Hikayesi")).toBe(normalizeTitle("Yıkımdan İkona: Ananke'nin Hikayesi"));
    expect(normalizeTitle("Masumiyet Müzesi ve Kemal’in Takıntısı.")).toBe(normalizeTitle("Masumiyet Müzesi ve Kemal'in Takıntısı"));
    expect(normalizeTitle("“Aesthetic” Hayatlar")).toBe(normalizeTitle('"Aesthetic" Hayatlar'));
  });

  it("keeps different words apart", () => {
    expect(normalizeTitle("Girilmez")).not.toBe(normalizeTitle("Girilir"));
  });
});

describe("matchPagesToArticles", () => {
  it("links each article to the first page carrying its title", () => {
    const result = matchPagesToArticles(
      [page("p9", 9, "Coraline"), page("p8", 8, "Coraline"), page("p1", 1, "Bilim & Teknoloji")],
      [article("a1", "CORALINE")],
    );
    expect(result.links).toEqual([{ pageId: "p8", articleId: "a1" }]);
    expect(result.unmatched).toEqual([]);
  });

  it("leaves a page linked by hand and its article alone", () => {
    const result = matchPagesToArticles(
      [page("p2", 2, "Coraline", "a1"), page("p3", 3, "Cadı")],
      [article("a1", "Coraline"), article("a2", "Cadı")],
    );
    expect(result.links).toEqual([{ pageId: "p3", articleId: "a2" }]);
  });

  it("does not link an archived copy or a draft", () => {
    const result = matchPagesToArticles(
      [page("p8", 8, "Galvani")],
      [article("old", "Galvani", "archived"), article("new", "Galvani"), article("d", "Taslak", "draft")],
    );
    expect(result.links).toEqual([{ pageId: "p8", articleId: "new" }]);
    expect(result.unmatched).toEqual([]);
  });

  it("refuses to choose between two live articles with one title", () => {
    const result = matchPagesToArticles(
      [page("p5", 5, "Takıntı")],
      [article("a1", "Takıntı"), article("a2", "TAKINTI", "published")],
    );
    expect(result.links).toEqual([]);
    expect(result.ambiguous).toEqual(["Takıntı"]);
    expect(result.unmatched).toEqual([]);
  });

  it("reports an article no page carries", () => {
    const result = matchPagesToArticles([page("p1", 1, "Kapak")], [article("a1", "Streetwear")]);
    expect(result.unmatched.map((row) => row.title)).toEqual(["Streetwear"]);
  });
});

describe("Turkish calendar days", () => {
  it("puts midnight in Turkey at 21:00 UTC the day before", () => {
    expect(turkeyMidnight("2026-12-07").toISOString()).toBe("2026-12-06T21:00:00.000Z");
    expect(turkeyDay(new Date("2026-12-06T21:00:00.000Z"))).toBe("2026-12-07");
    expect(turkeyDay(new Date("2026-12-06T20:59:59.000Z"))).toBe("2026-12-06");
  });

  it("accepts real days only", () => {
    expect(isCalendarDay("2028-02-29")).toBe(true);
    expect(isCalendarDay("2027-02-29")).toBe(false);
    expect(isCalendarDay("07.12.2026")).toBe(false);
  });

  it("gives one free day per article, across a month end, stepping over taken days", () => {
    expect(dailySlots("2026-12-30", 4, new Set(["2026-12-31"]))).toEqual([
      "2026-12-30",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
  });
});

import { mayLoadInWebView, readsOnWeb } from "../web-issues";

const ORIGIN = "https://www.postscriptmag.com";

describe("web-read issues (D-412)", () => {
  it("reads issues 1 and 2 on the web, the rest natively", () => {
    expect([1, 2, 3, 10].map(readsOnWeb)).toEqual([true, true, false, false]);
  });

  it("loads only the issue's own reader, game and their assets", () => {
    expect(mayLoadInWebView(`${ORIGIN}/magazine/issues/1/oku?s=abc`, ORIGIN, 1)).toBe(true);
    expect(mayLoadInWebView(`${ORIGIN}/oyun?sayi=2`, ORIGIN, 2)).toBe(true);
    expect(mayLoadInWebView(`${ORIGIN}/_next/static/chunk.js`, ORIGIN, 1)).toBe(true);
    expect(mayLoadInWebView(`${ORIGIN}/magazine/issues/2/oku`, ORIGIN, 1)).toBe(false);
    expect(mayLoadInWebView(`${ORIGIN}/magazine/articles/x`, ORIGIN, 1)).toBe(false);
    expect(mayLoadInWebView("https://evil.example/magazine/issues/1/oku", ORIGIN, 1)).toBe(false);
    expect(mayLoadInWebView(`${ORIGIN}/api/issues/1/sayi.pdf`, ORIGIN, 1)).toBe(false);
    expect(mayLoadInWebView(`${ORIGIN}/api/issues/1/download`, ORIGIN, 1)).toBe(false);
  });
});

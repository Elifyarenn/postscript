import { isIsoDate, maskDate } from "../form";
import { meetsPasswordRules } from "../password-rules";

describe("birth date helpers", () => {
  it("masks digits into YYYY-MM-DD", () => {
    expect(maskDate("2001")).toBe("2001");
    expect(maskDate("200104")).toBe("2001-04");
    expect(maskDate("20010423x9")).toBe("2001-04-23");
  });
  it("accepts real days only, leap years included", () => {
    expect(isIsoDate("2004-02-29")).toBe(true);
    expect(isIsoDate("2003-02-29")).toBe(false);
    expect(isIsoDate("2001-13-01")).toBe(false);
  });
});

describe("password rules", () => {
  it("matches the panel's three rules", () => {
    expect(meetsPasswordRules("Kısa1")).toBe(false);
    expect(meetsPasswordRules("uzunama1")).toBe(false);
    expect(meetsPasswordRules("Şifreli12")).toBe(true);
  });
});

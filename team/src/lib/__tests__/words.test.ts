import { countWords } from "../words";

describe("countWords", () => {
  it("counts like the panel", () => {
    expect(countWords("")).toBe(0);
    expect(countWords("Bir iki  üç\ndört")).toBe(4);
  });
});

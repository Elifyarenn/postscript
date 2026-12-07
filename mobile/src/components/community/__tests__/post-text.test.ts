import { segmentPostBody } from "../post-text";

describe("segmentPostBody", () => {
  it("links handles but not e-mail addresses", () => {
    expect(segmentPostBody("selam @Ada, mail a@b.co")).toEqual([
      { type: "text", value: "selam " },
      { type: "mention", username: "ada", value: "@Ada" },
      { type: "text", value: ", mail a@b.co" },
    ]);
  });
  it("ignores handles that are too short", () => {
    expect(segmentPostBody("@ab")).toEqual([{ type: "text", value: "@ab" }]);
  });
});

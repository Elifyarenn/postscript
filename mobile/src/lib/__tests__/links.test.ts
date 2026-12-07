import { appRouteFor, safeReturnTo, webUrlFor } from "../links";

const POST = "3f2b8c1e-1d2a-4c5b-9e8f-0a1b2c3d4e5f";

describe("appRouteFor", () => {
  it("maps the web's community and magazine paths", () => {
    expect(appRouteFor(`/social/posts/${POST}`)).toBe(`/post/${POST}`);
    expect(appRouteFor("/social/u/ada")).toBe("/u/ada");
    expect(appRouteFor("/social/messages/ada")).toBe("/messages/ada");
    expect(appRouteFor("/magazine/articles/bir-yazi")).toBe("/article/bir-yazi");
    expect(appRouteFor("/magazine/issues/2")).toBe("/issue/2");
    expect(appRouteFor(`/magazine/issues/2/oku?s=${POST}`)).toBe(`/reader/2?s=${POST}`);
    expect(appRouteFor("/social/notifications")).toBe("/notifications");
  });

  it("accepts full links on our own host only", () => {
    expect(appRouteFor("https://www.postscriptmag.com/social/u/ada")).toBe("/u/ada");
    expect(appRouteFor("https://evil.example.com/social/u/ada")).toBeNull();
    expect(appRouteFor("javascript:alert(1)")).toBeNull();
    expect(appRouteFor("//evil.example.com/social/u/ada")).toBeNull();
  });

  it("drops anything it does not know, including panel pages", () => {
    expect(appRouteFor("/admin/community")).toBeNull();
    expect(appRouteFor("/editor/articles/1")).toBeNull();
    expect(appRouteFor(`/magazine/issues/2/oku?s=not-a-page`)).toBe("/reader/2");
  });

  it("carries e-mail tokens into the auth screens", () => {
    expect(appRouteFor("https://www.postscriptmag.com/verify-email?token=abcdefghijklmnopqrstuvwx")).toBe(
      "/auth/verify?token=abcdefghijklmnopqrstuvwx",
    );
    expect(appRouteFor("/reset-password?token=short")).toBeNull();
  });
});

describe("safeReturnTo", () => {
  it("allows app routes and refuses addresses", () => {
    expect(safeReturnTo(`/post/${POST}`)).toBe(`/post/${POST}`);
    expect(safeReturnTo("/dergi")).toBe("/dergi");
    expect(safeReturnTo("https://evil.example.com")).toBeNull();
    expect(safeReturnTo("/admin")).toBeNull();
  });
});

describe("webUrlFor", () => {
  it("builds the public address of a reader page", () => {
    expect(webUrlFor({ kind: "reader", id: "2", page: POST })).toBe(`https://www.postscriptmag.com/magazine/issues/2/oku?s=${POST}`);
  });
});

describe("safeReturnTo settings", () => {
  it("returns to a settings screen after sign-in", () => {
    expect(safeReturnTo("/settings/notifications")).toBe("/settings/notifications");
    expect(safeReturnTo("/settings/../admin")).toBeNull();
  });
});

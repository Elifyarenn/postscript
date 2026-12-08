import { appRouteFor } from "../links";

const id = "3f2b6a1e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";

describe("appRouteFor", () => {
  it("maps panel paths to Team screens", () => {
    expect(appRouteFor("/writer")).toBe("/");
    expect(appRouteFor(`/writer/articles/${id}`)).toBe(`/writer/article/${id}`);
    expect(appRouteFor(`/editor/articles/${id}?tab=notes`)).toBe(`/editor/article/${id}`);
    expect(appRouteFor("/admin/community/reports")).toBe("/admin/community?tab=reports");
    expect(appRouteFor(`/admin/users/${id}`)).toBe(`/admin/user/${id}`);
    expect(appRouteFor("/admin/mail")).toBe("/editor/mail");
  });

  it("leaves reader and unknown paths in the inbox", () => {
    expect(appRouteFor("/yazilar/bir-yazi")).toBeNull();
    expect(appRouteFor("/writer/articles/not-an-id")).toBeNull();
    expect(appRouteFor(null)).toBeNull();
  });
});

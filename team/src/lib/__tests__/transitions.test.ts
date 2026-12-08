import { isWeighty, noteRequired, transitionLabel } from "../transitions";

describe("transition wording (D-318, D-331)", () => {
  it("names the main editor's three ways back", () => {
    expect(transitionLabel("pending_admin_approval", "draft")).toBe("Reddet");
    expect(transitionLabel("pending_admin_approval", "in_review")).toBe("Kategori editöründen revizyon iste");
    expect(transitionLabel("pending_admin_approval", "revision_requested")).toBe("Yazardan revizyon iste");
    expect(transitionLabel("in_review", "revision_requested")).toBe("Revizyon İste");
  });

  it("asks for a note exactly where the panel refuses without one", () => {
    expect(noteRequired("pending_admin_approval", "draft")).toBe(true);
    expect(noteRequired("pending_admin_approval", "in_review")).toBe(true);
    expect(noteRequired("in_review", "pending_admin_approval")).toBe(false);
  });

  it("confirms the steps readers see", () => {
    expect(isWeighty("published")).toBe(true);
    expect(isWeighty("withdrawn")).toBe(true);
    expect(isWeighty("in_review")).toBe(false);
  });
});

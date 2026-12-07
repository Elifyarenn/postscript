import mockAsyncStorage from "@react-native-async-storage/async-storage/jest/async-storage-mock";
import { isSensitiveDraft, secureDraftKey } from "../storage";

jest.mock("@react-native-async-storage/async-storage", () => mockAsyncStorage);

describe("draft storage classes", () => {
  it("keeps private messages and the anonymous box out of plain storage", () => {
    expect(isSensitiveDraft("dm.ada")).toBe(true);
    expect(isSensitiveDraft("anon")).toBe(true);
    expect(isSensitiveDraft("post")).toBe(false);
    expect(isSensitiveDraft("comment.bir-yazi")).toBe(false);
  });

  it("builds keystore-safe keys", () => {
    expect(secureDraftKey("dm.ada_b")).toBe("ps.draft.dm.ada_b");
    expect(secureDraftKey("dm.a/b c")).toBe("ps.draft.dm.a_b_c");
  });
});

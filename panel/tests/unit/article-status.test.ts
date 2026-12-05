/**
 * The state machine from §8, including the two rules the specification marks as
 * mandatory: no publishing without a signed rights grant, and no publishing
 * with unlicensed media.
 */
import { describe, expect, it } from "vitest";
import {
  allowedTargets,
  checkTransition,
  autoTransitionAfter,
  isRejection,
} from "@/lib/article-status";
import type { ArticleStatus } from "@/db/schema";

const clean = {
  rightsGrantStatus: "signed" as const,
  allMediaLicensed: true,
  licenceCoverage: { ok: true as const },
};

describe("allowed edges", () => {
  it("matches the staged review chain in the specification (D-059, D-066)", () => {
    expect(allowedTargets("draft")).toEqual(["in_review", "archived"]);
    expect(allowedTargets("in_review")).toEqual(["pending_admin_approval", "revision_requested", "draft"]);
    // `in_review` from here is the revision request to the category editor (D-331)
    expect(allowedTargets("pending_admin_approval")).toEqual(["ready_for_publishing", "revision_requested", "in_review", "draft"]);
    // The admin may schedule or publish straight from the queue (D-397)
    expect(allowedTargets("ready_for_publishing")).toEqual(["accepted", "scheduled", "published", "revision_requested", "draft"]);
    expect(allowedTargets("revision_requested")).toEqual(["in_review", "draft"]);
    expect(allowedTargets("accepted")).toEqual(["awaiting_rights", "draft"]);
    expect(allowedTargets("awaiting_rights")).toEqual(["scheduled", "revision_requested"]);
    expect(allowedTargets("scheduled")).toEqual(["published", "awaiting_rights"]);
    expect(allowedTargets("published")).toEqual(["archived", "withdrawn"]);
    expect(allowedTargets("archived")).toEqual(["published"]);
  });

  it("makes withdrawn terminal", () => {
    expect(allowedTargets("withdrawn")).toEqual([]);

    const targets: ArticleStatus[] = ["draft", "in_review", "published", "archived"];
    for (const target of targets) {
      expect(checkTransition("withdrawn", target, clean).ok).toBe(false);
    }
  });

  it("publishes or schedules straight from the queue, behind the same publish guards (D-397)", () => {
    expect(checkTransition("ready_for_publishing", "published", clean).ok).toBe(true);
    expect(checkTransition("ready_for_publishing", "scheduled", clean).ok).toBe(true);
    expect(checkTransition("ready_for_publishing", "published", { ...clean, allMediaLicensed: false }).ok).toBe(false);
  });

  it("refuses a transition that is not in the graph", () => {
    expect(checkTransition("draft", "published", clean).ok).toBe(false);
    expect(checkTransition("draft", "scheduled", clean).ok).toBe(false);
    expect(checkTransition("archived", "draft", clean).ok).toBe(false);
  });

  it("refuses a transition to the same status", () => {
    expect(checkTransition("draft", "draft", clean).ok).toBe(false);
  });
});

describe("rights grant guard", () => {
  it("blocks scheduling while the form is still pending", () => {
    const result = checkTransition("awaiting_rights", "scheduled", {
      rightsGrantStatus: "pending",
      allMediaLicensed: true,
    });
    expect(result).toEqual({
      ok: false,
      reason: "İmzalanmış hak devri formu olmadan makale yayına alınamaz.",
    });
  });

  it("blocks scheduling when there is no form at all", () => {
    expect(
      checkTransition("awaiting_rights", "scheduled", {
        rightsGrantStatus: null,
        allMediaLicensed: true,
      }).ok,
    ).toBe(false);
  });

  it("allows scheduling once the form is signed", () => {
    expect(checkTransition("awaiting_rights", "scheduled", clean).ok).toBe(true);
  });

  it("blocks publishing a scheduled article whose grant was revoked", () => {
    expect(
      checkTransition("scheduled", "published", {
        rightsGrantStatus: "revoked",
        allMediaLicensed: true,
      }).ok,
    ).toBe(false);
  });

  it("only allows the return to revision after a refusal", () => {
    expect(
      checkTransition("awaiting_rights", "revision_requested", {
        rightsGrantStatus: "pending",
        allMediaLicensed: true,
      }).ok,
    ).toBe(false);

    expect(
      checkTransition("awaiting_rights", "revision_requested", {
        rightsGrantStatus: "declined",
        allMediaLicensed: true,
      }).ok,
    ).toBe(true);
  });
});

describe("media license guard", () => {
  it("blocks scheduling when a linked image has no license", () => {
    const result = checkTransition("awaiting_rights", "scheduled", {
      rightsGrantStatus: "signed",
      allMediaLicensed: false,
    });
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toMatch(/lisans/i);
  });
});

describe("licence coverage guard (D-347)", () => {
  it("refuses to publish when coverage was not checked at all", () => {
    const { licenceCoverage: _, ...unchecked } = clean;
    expect(checkTransition("awaiting_rights", "scheduled", unchecked).ok).toBe(false);
    expect(checkTransition("scheduled", "published", unchecked).ok).toBe(false);
  });

  it("passes the coverage refusal through", () => {
    const result = checkTransition("scheduled", "published", {
      ...clean,
      licenceCoverage: { ok: false, reason: "Metin farklı." },
    });
    expect(result).toEqual({ ok: false, reason: "Metin farklı." });
  });

  it("is not asked on edges that do not publish", () => {
    const { licenceCoverage: _, ...unchecked } = clean;
    expect(checkTransition("published", "withdrawn", { ...unchecked, withdrawnReason: "Telif" }).ok).toBe(true);
    expect(checkTransition("draft", "in_review", unchecked).ok).toBe(true);
  });
});

describe("withdrawal", () => {
  it("requires a reason", () => {
    expect(checkTransition("published", "withdrawn", { ...clean, withdrawnReason: "" }).ok).toBe(
      false,
    );
    expect(checkTransition("published", "withdrawn", { ...clean, withdrawnReason: "   " }).ok).toBe(
      false,
    );
  });

  it("is allowed with a reason", () => {
    expect(
      checkTransition("published", "withdrawn", { ...clean, withdrawnReason: "Telif itirazı" }).ok,
    ).toBe(true);
  });
});

describe("main editor rejection (D-318)", () => {
  it("is only the edge from the main editor's stage back to draft", () => {
    expect(isRejection("pending_admin_approval", "draft")).toBe(true);
    expect(isRejection("in_review", "draft")).toBe(false);
    expect(isRejection("pending_admin_approval", "revision_requested")).toBe(false);
  });

  it("requires a reason", () => {
    expect(checkTransition("pending_admin_approval", "draft", clean).ok).toBe(false);
    expect(checkTransition("pending_admin_approval", "draft", { ...clean, note: "  " }).ok).toBe(false);
    expect(checkTransition("pending_admin_approval", "draft", { ...clean, note: "Konu dışı." }).ok).toBe(true);
  });

  it("leaves the other ways back to draft as they were", () => {
    expect(checkTransition("in_review", "draft", clean).ok).toBe(true);
    expect(checkTransition("ready_for_publishing", "draft", clean).ok).toBe(true);
  });
});

describe("automatic transitions", () => {
  it("moves an accepted article on to awaiting_rights", () => {
    expect(autoTransitionAfter("accepted")).toBe("awaiting_rights");
  });

  it("leaves every other status alone", () => {
    expect(autoTransitionAfter("draft")).toBeNull();
    expect(autoTransitionAfter("published")).toBeNull();
  });
});

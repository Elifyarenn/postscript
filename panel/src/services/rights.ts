/**
 * The licence terms of the author contract and the text hash the contract
 * documents use. The per-work rights form ("Eser Onayı") that used to live
 * here is gone (D-403): the author's consent is the signed author contract.
 * Old `rights_grants` rows are kept and still read (bylines, history).
 */
import "server-only";
import { hashDocument } from "@/lib/agreement/normalise";

/**
 * The licence exactly as article 4 of the contract states it. These are
 * constants, not defaults: §11 forbids making the per-work scope editable.
 */
export const LICENCE_TERMS = {
  grantType: "non_exclusive_license",
  rightReproduction: true,
  rightDistribution: true,
  rightCommunicationToPublic: true,
  // Limited to the operations listed in article 4.2
  rightAdaptation: true,
  channels: ["web", "pdf_issue", "social", "newsletter"],
  territory: "worldwide",
  exclusivityMonths: null,
  consideration: "none",
  commercialUseIncluded: false,
} as const;

/** The hash of an article body, under the same normalisation as the contract. */
export function articleHash(bodyMarkdown: string): string {
  return hashDocument(bodyMarkdown);
}

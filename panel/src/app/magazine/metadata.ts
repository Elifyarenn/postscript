import type { Metadata } from "next";
import { NO_INDEX, pageMetadata } from "@/lib/seo";

/** The magazine list's own metadata; also the cached copy's (D-351). */
export const magazineMetadata = pageMetadata({
  title: "Dergi",
  description: "PostScript Dergi'nin son yazıları ve sayıları: edebiyat, psikoloji ve kültür üzerine Türkçe yazılar.",
  path: "/magazine",
});

/**
 * A category is a page of its own for search engines, with its own title and
 * address; a search result is not one and stays out of the index (D-401).
 */
export function magazineMetadataFor(params: { q?: string; kategori?: string }): Metadata {
  const category = params.kategori?.trim().slice(0, 100);
  if (params.q?.trim()) return { ...magazineMetadata, title: "Arama", robots: NO_INDEX };
  if (!category) return magazineMetadata;
  return pageMetadata({
    title: category,
    description: `PostScript Dergi'nin ${category} alanındaki yazıları.`,
    path: `/magazine?kategori=${encodeURIComponent(category)}`,
  });
}

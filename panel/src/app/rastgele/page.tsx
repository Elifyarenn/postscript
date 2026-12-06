import { redirect } from "next/navigation";
import { NO_INDEX } from "@/lib/seo";
import { pickRandomArticle } from "@/services/public";

export const metadata = { title: "Rastgele oku", robots: NO_INDEX };

/**
 * "Rastgele Oku" without JavaScript (D-401): the button's plain address. The
 * script in the button asks /api/rastgele instead, so it can skip what the tab
 * was just shown; this page cannot know that and simply picks.
 */
export default async function RandomArticlePage() {
  const picked = await pickRandomArticle();
  redirect(picked?.href ?? "/magazine/issues");
}

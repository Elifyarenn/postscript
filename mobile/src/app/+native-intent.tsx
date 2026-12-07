/**
 * Universal links and postscript:// links arrive here before routing. Only
 * shapes that `appRouteFor` knows are opened; anything else lands on the
 * community tab instead of an unmatched-route screen.
 */
import { appRouteFor } from "@/lib/links";

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return appRouteFor(path) ?? "/";
  } catch {
    return "/";
  }
}

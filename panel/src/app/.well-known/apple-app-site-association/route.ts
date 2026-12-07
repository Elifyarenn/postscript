/**
 * GET /.well-known/apple-app-site-association — lets iOS open these paths in
 * the app (D-406). Answers 404 until MOBILE_IOS_APP_IDS is set, so links keep
 * opening in the browser until the owner configures the app's team id.
 */
import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { MOBILE_LINK_PATHS } from "@/lib/mobile-links";

export function GET() {
  const ids = (env().MOBILE_IOS_APP_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0) return new NextResponse(null, { status: 404 });
  return NextResponse.json(
    { applinks: { details: [{ appIDs: ids, components: MOBILE_LINK_PATHS.map((path) => ({ "/": path })) }] } },
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}

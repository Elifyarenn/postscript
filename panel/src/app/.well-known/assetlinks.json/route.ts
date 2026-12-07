/**
 * GET /.well-known/assetlinks.json — Android App Links (D-406). 404 until the
 * package name and signing fingerprints are configured.
 */
import { NextResponse } from "next/server";
import { env } from "@/lib/env";

export function GET() {
  const config = env();
  const fingerprints = (config.MOBILE_ANDROID_CERT_SHA256 ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  if (!config.MOBILE_ANDROID_PACKAGE || fingerprints.length === 0) return new NextResponse(null, { status: 404 });
  return NextResponse.json(
    [
      {
        relation: ["delegate_permission/common.handle_all_urls"],
        target: { namespace: "android_app", package_name: config.MOBILE_ANDROID_PACKAGE, sha256_cert_fingerprints: fingerprints },
      },
    ],
    { headers: { "cache-control": "public, max-age=3600" } },
  );
}

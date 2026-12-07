/**
 * GET /api/mobile/v1/media/:id — profile pictures and cover photos for a
 * signed-in member, the one class of library file the community shows (D-141).
 * Everything else in the library stays behind the web's own media route.
 */
import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, requireMobileAuth, type Params } from "@/lib/mobile-api";
import { notFound } from "@/lib/errors";
import { readProfileImage } from "@/services/mobile";

export async function GET(request: Request, { params }: Params<"id">) {
  return handle(async () => {
    await requireMobileAuth(request);
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) throw notFound("Dosya bulunamadı.");
    const file = await readProfileImage(id);
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "content-type": file.mimeType,
        "cache-control": "private, max-age=2592000, immutable",
        "x-content-type-options": "nosniff",
      },
    });
  });
}

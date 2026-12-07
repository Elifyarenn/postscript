/**
 * POST /api/mobile/v1/me/profile — bio and both pictures in one multipart
 * request, kept or refused together by the service (D-160). Pictures are
 * checked by signature and size there, not here.
 */
import { revalidatePath } from "next/cache";
import { handle, mobileMeta, privateJson, readFormLimited, requireMobileAuth } from "@/lib/mobile-api";
import { MAX_PROFILE_IMAGE_BYTES, MAX_PROFILE_UPLOAD_BYTES } from "@/lib/profile-limits";
import { badRequest } from "@/lib/errors";
import { updateProfile, type PictureChange } from "@/services/profile-edit";
import { mobileMe } from "@/services/mobile";

async function pictureChange(form: FormData, kind: "avatar" | "header"): Promise<PictureChange> {
  const requested = form.get(`${kind}Action`);
  if (requested === "remove") return { action: "remove" };
  if (requested !== "replace") return { action: "keep" };
  const file = form.get(`${kind}Image`);
  if (!(file instanceof File) || file.size === 0) {
    throw badRequest("Görsel seçilmedi.", { [`${kind}Image`]: ["Görsel seçilmedi."] });
  }
  if (file.size > MAX_PROFILE_IMAGE_BYTES) {
    throw badRequest("Görsel çok büyük.", { [`${kind}Image`]: ["Görsel çok büyük."] });
  }
  return { action: "replace", buffer: Buffer.from(await file.arrayBuffer()), fileName: file.name, declaredMime: file.type };
}

export async function POST(request: Request) {
  return handle(async () => {
    const { user } = await requireMobileAuth(request);
    // Both pictures plus the bio, capped before anything is parsed (D-161)
    const form = await readFormLimited(request, MAX_PROFILE_UPLOAD_BYTES + 64 * 1024);
    const bio = form.get("bio");
    await updateProfile(
      { ...user },
      {
        bio: typeof bio === "string" ? bio : "",
        avatar: await pictureChange(form, "avatar"),
        header: await pictureChange(form, "header"),
      },
      mobileMeta(request),
    );
    revalidatePath("/social", "layout");
    return privateJson({ me: await mobileMe(user.id) });
  });
}

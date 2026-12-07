/**
 * F3. Profile editing: pictures, bio and interests. Pictures and bio go in
 * one multipart request the server keeps or refuses together (D-160); a
 * failed upload leaves the old profile untouched and the choices on screen.
 */
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, api, imageSource } from "@/api/client";
import type { Me } from "@/api/types";
import { Avatar, Body, Button, Notice, Page, TextField } from "@/components/ui";
import { Group } from "@/components/account/rows";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { INTERESTS, MAX_BIO_LENGTH, MAX_INTERESTS, MAX_PROFILE_UPLOAD_BYTES, fieldError, formError, useSubmit } from "@/components/account/form";
import { useOnline } from "@/hooks/use-online";
import { ME_KEY } from "@/lib/session";
import { colors, fonts, radius, space } from "@/theme";

type Picked = { uri: string; name: string; type: string; size: number };
type PictureState = { action: "keep" } | { action: "remove" } | { action: "replace"; file: Picked };

export default function ProfileSettingsScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Profili düzenle" }} />
      <SignedInGate>{(me) => <ProfileForm me={me} />}</SignedInGate>
    </>
  );
}

async function pick(kind: "avatar" | "header"): Promise<Picked | null | "denied"> {
  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) return "denied";
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: kind === "avatar" ? [1, 1] : [3, 1],
    quality: 0.8,
  });
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return null;
  const type = asset.mimeType ?? "image/jpeg";
  const extension = type.split("/")[1] ?? "jpg";
  return { uri: asset.uri, name: asset.fileName ?? `${kind}.${extension}`, type, size: asset.fileSize ?? 0 };
}

function ProfileForm({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const [bio, setBio] = useState(me.settings.bio ?? "");
  const [interests, setInterests] = useState<string[]>(me.settings.interests);
  const [avatar, setAvatar] = useState<PictureState>({ action: "keep" });
  const [header, setHeader] = useState<PictureState>({ action: "keep" });
  const [pickProblem, setPickProblem] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const picturesChanged = avatar.action !== "keep" || header.action !== "keep";
  const interestsChanged = interests.join(",") !== me.settings.interests.join(",");
  const bioChanged = bio !== (me.settings.bio ?? "");

  const run = useCallback(async () => {
    setSaved(false);
    const size = [avatar, header].reduce((sum, item) => sum + (item.action === "replace" ? item.file.size : 0), 0);
    if (size > MAX_PROFILE_UPLOAD_BYTES) {
      throw new ApiError("bad_request", "Seçilen fotoğraflar birlikte 4 MB'ı geçemez. Daha küçük bir fotoğraf seçin.", 400);
    }
    let latest: Me | null = null;
    if (picturesChanged) {
      const form = new FormData();
      form.append("bio", bio);
      for (const [kind, state] of [["avatar", avatar], ["header", header]] as const) {
        form.append(`${kind}Action`, state.action);
        // React Native's FormData takes a file descriptor instead of a Blob
        if (state.action === "replace") form.append(`${kind}Image`, { uri: state.file.uri, name: state.file.name, type: state.file.type } as unknown as Blob);
      }
      latest = (await api<{ me: Me }>("/me/profile", { method: "POST", form })).me;
    }
    const patch: Record<string, unknown> = {};
    if (interestsChanged) patch.interests = interests;
    if (bioChanged && !picturesChanged) patch.bio = bio;
    if (Object.keys(patch).length) latest = (await api<{ me: Me }>("/me/settings", { method: "PATCH", body: patch })).me;
    if (latest) queryClient.setQueryData(ME_KEY, latest);
    setAvatar({ action: "keep" });
    setHeader({ action: "keep" });
    setSaved(true);
  }, [avatar, header, bio, interests, picturesChanged, interestsChanged, bioChanged, queryClient]);

  const { submit, pending, error } = useSubmit(run);

  async function choose(kind: "avatar" | "header") {
    setPickProblem(null);
    const result = await pick(kind);
    if (result === "denied") {
      setPickProblem("Fotoğraf seçmek için galeri izni gerekiyor. İzni telefonun ayarlarından verebilirsiniz.");
      return;
    }
    if (!result) return;
    (kind === "avatar" ? setAvatar : setHeader)({ action: "replace", file: result });
  }

  function toggleInterest(id: string) {
    setInterests((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : current.length >= MAX_INTERESTS ? current : [...current, id],
    );
  }

  const headerSource =
    header.action === "replace" ? { uri: header.file.uri } : header.action === "remove" ? null : imageSource(me.settings.headerUrl);
  const avatarUrl = avatar.action === "replace" ? avatar.file.uri : avatar.action === "remove" ? null : me.settings.avatarUrl;

  return (
    <Page>
      <View style={styles.header}>
        {headerSource ? <Image source={headerSource} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel="Kapak fotoğrafı önizlemesi" /> : null}
      </View>
      <View style={styles.pictureRow}>
        {avatar.action === "replace" ? (
          <Image source={{ uri: avatar.file.uri }} style={styles.avatarPreview} accessibilityLabel="Profil fotoğrafı önizlemesi" />
        ) : (
          <Avatar username={me.settings.username} url={avatarUrl} size={72} />
        )}
        <View style={{ flex: 1, gap: space.xs }}>
          <Button compact variant="secondary" label="Profil fotoğrafı seç" onPress={() => void choose("avatar")} />
          {me.settings.avatarUrl || avatar.action === "replace" ? (
            <Button compact variant="ghost" label="Profil fotoğrafını kaldır" onPress={() => setAvatar({ action: "remove" })} />
          ) : null}
        </View>
      </View>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button compact variant="secondary" label="Kapak fotoğrafı seç" style={{ flex: 1 }} onPress={() => void choose("header")} />
        {me.settings.headerUrl || header.action === "replace" ? (
          <Button compact variant="ghost" label="Kapağı kaldır" onPress={() => setHeader({ action: "remove" })} />
        ) : null}
      </View>
      {pickProblem ? <Notice tone="warning">{pickProblem}</Notice> : null}
      <Body muted>JPEG, PNG, GIF veya WebP; ikisi birlikte en çok 4 MB. Fotoğraflar profilinize giriş yapmış üyelere görünür.</Body>

      <TextField
        label="Biyografi"
        value={bio}
        onChangeText={setBio}
        multiline
        style={{ minHeight: 110, textAlignVertical: "top" }}
        counter={{ max: MAX_BIO_LENGTH }}
        error={fieldError(error, "bio")}
      />

      <Group title={`İlgi alanları (en çok ${MAX_INTERESTS})`}>
        <View style={styles.chips}>
          {INTERESTS.map((interest) => {
            const selected = interests.includes(interest.id);
            const full = !selected && interests.length >= MAX_INTERESTS;
            return (
              <Pressable
                key={interest.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: selected, disabled: full }}
                accessibilityLabel={interest.label}
                disabled={full}
                onPress={() => toggleInterest(interest.id)}
                style={[styles.chip, selected && styles.chipOn, full && { opacity: 0.4 }]}
              >
                <Text style={[styles.chipText, selected && { color: colors.onAccent }]}>{interest.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </Group>

      {me.settings.penName ? (
        <Body muted>{`Yazar mahlasınız: ${me.settings.penName}. Mahlas değişikliği için editörlüğe başvurun.`}</Body>
      ) : null}

      {saved ? <Notice tone="success">Profiliniz kaydedildi.</Notice> : null}
      {formError(error, ["bio", "interests"]) ? <Notice tone="danger">{formError(error, ["bio", "interests"]) ?? ""}</Notice> : null}
      {!online ? <Notice tone="warning">Çevrimdışısınız; bağlantı gelince kaydedebilirsiniz.</Notice> : null}
      <Button
        label="Kaydet"
        loading={pending}
        disabled={!online || (!picturesChanged && !interestsChanged && !bioChanged) || bio.length > MAX_BIO_LENGTH}
        onPress={() => void submit()}
      />
      {me.settings.username ? (
        <Button label="Profilimi önizle" variant="ghost" onPress={() => router.push(`/u/${me.settings.username}`)} />
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  header: { height: 110, borderRadius: radius.lg, backgroundColor: colors.wine, overflow: "hidden" },
  pictureRow: { flexDirection: "row", alignItems: "center", gap: space.lg },
  avatarPreview: { width: 72, height: 72, borderRadius: 36 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm, padding: space.md },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.accent,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
  },
  chipOn: { backgroundColor: colors.accent },
  chipText: { fontFamily: fonts.body, fontSize: 15, color: colors.accent },
});


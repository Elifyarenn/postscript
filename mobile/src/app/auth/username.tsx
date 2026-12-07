/**
 * A6. Choosing (or changing) the community handle. The community shows the
 * handle, never the real name. Format, availability and the 30-day change
 * limit (D-166) are decided by the server; the form only pre-checks the shape.
 */
import { useCallback, useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { Me } from "@/api/types";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { USERNAME_CHANGE_DAYS, USERNAME_PATTERN, fieldError, formError, useSubmit } from "@/components/account/form";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { ME_KEY } from "@/lib/session";
import { safeReturnTo } from "@/lib/links";

export default function UsernameScreen() {
  const params = useLocalSearchParams<{ returnTo?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: "Kullanıcı adı" }} />
      <SignedInGate>{(me) => <UsernameForm me={me} returnTo={safeReturnTo(params.returnTo)} />}</SignedInGate>
    </>
  );
}

function UsernameForm({ me, returnTo }: { me: Me; returnTo: string | null }) {
  const queryClient = useQueryClient();
  const current = me.settings.username;
  const [value, setValue] = useState(current ?? "");
  const normalised = value.trim().toLowerCase();

  const run = useCallback(async () => {
    const result = await api<{ me: Me }>("/me/settings", { method: "PATCH", body: { username: normalised } });
    queryClient.setQueryData(ME_KEY, result.me);
    if (returnTo) router.replace(returnTo as never);
    else if (router.canGoBack()) router.back();
    else router.replace("/");
  }, [normalised, queryClient, returnTo]);

  const { submit, pending, error } = useSubmit(run);
  const shapeOk = USERNAME_PATTERN.test(normalised);

  return (
    <Page>
      <Title level={2}>{current ? "Kullanıcı adını değiştir" : "Bir kullanıcı adı seçin"}</Title>
      <Body>
        Toplulukta adınız ve soyadınız görünmez; gönderilerde, mesajlarda ve profilinizde yalnızca kullanıcı adınız yer alır.
      </Body>
      {current ? (
        <Notice tone="warning">
          {`Kullanıcı adınızı ${USERNAME_CHANGE_DAYS} günde bir değiştirebilirsiniz. Eski adınızla verilen bağlantılar çalışmayı bırakır.`}
        </Notice>
      ) : null}
      <TextField
        label="Kullanıcı adı"
        hint="3–20 karakter; küçük harf, rakam ve alt çizgi."
        value={value}
        onChangeText={(text) => setValue(text.replace(/\s/g, ""))}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={20}
        onSubmitEditing={() => void submit()}
        error={fieldError(error, "username") ?? (value && !shapeOk ? "Yalnızca küçük harf, rakam ve alt çizgi; 3–20 karakter." : null)}
      />
      {error && !fieldError(error, "username") ? <Notice tone="danger">{formError(error) ?? ""}</Notice> : null}
      <Button label="Kaydet" loading={pending} disabled={!shapeOk || normalised === current} onPress={() => void submit()} />
    </Page>
  );
}

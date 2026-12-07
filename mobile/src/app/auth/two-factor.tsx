/**
 * A5. The code half of a sign-in. The challenge lives only in memory; going
 * back to the password screen drops it, so the second factor cannot be skipped.
 */
import { useCallback, useEffect, useState } from "react";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { api, isApiError } from "@/api/client";
import type { LoginResult } from "@/api/types";
import { Body, Button, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";
import { setLoginChallenge, takeLoginChallenge } from "@/components/account/handoff";
import { finishSignIn } from "@/components/account/finish-sign-in";
import { useSession } from "@/lib/session";
import { safeReturnTo } from "@/lib/links";

export default function TwoFactorScreen() {
  const params = useLocalSearchParams<{ returnTo?: string }>();
  const returnTo = safeReturnTo(params.returnTo);
  const { completeSignIn } = useSession();
  const [challenge] = useState(() => takeLoginChallenge());
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState(false);
  const [expired, setExpired] = useState(challenge === null);

  useEffect(() => () => setLoginChallenge(null), []);

  const run = useCallback(async () => {
    try {
      const result = await api<Extract<LoginResult, { status: "ok" }>>("/auth/two-factor", {
        method: "POST",
        body: { challenge, code: code.trim() },
        anonymous: true,
      });
      setLoginChallenge(null);
      await completeSignIn(result);
      finishSignIn(result, returnTo);
    } catch (error) {
      // No field means the challenge itself is gone: start again from the password
      if (isApiError(error) && error.code === "bad_request" && !error.fields) setExpired(true);
      throw error;
    }
  }, [challenge, code, completeSignIn, returnTo]);

  const { submit, pending, error } = useSubmit(run);

  if (expired) {
    return (
      <>
        <Stack.Screen options={{ title: "İki adımlı doğrulama" }} />
        <Page>
          <Notice tone="warning" title="Doğrulama adımının süresi doldu">
            Güvenliğiniz için kod adımı kısa sürelidir ve bir kez kullanılabilir. Lütfen yeniden giriş yapın.
          </Notice>
          <Button
            label="Giriş ekranına dön"
            onPress={() => router.replace({ pathname: "/auth/login", params: returnTo ? { returnTo } : {} })}
          />
        </Page>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: "İki adımlı doğrulama" }} />
      <Page>
        <Title level={2}>{recovery ? "Kurtarma kodu" : "Doğrulama kodu"}</Title>
        <Body muted>
          {recovery
            ? "Kurtarma kodlarınızdan birini girin. Her kod yalnızca bir kez kullanılabilir."
            : "Kimlik doğrulama uygulamanızdaki 6 haneli kodu girin."}
        </Body>
        <TextField
          label={recovery ? "Kurtarma kodu" : "Kod"}
          value={code}
          onChangeText={setCode}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={recovery ? "off" : "one-time-code"}
          textContentType="oneTimeCode"
          keyboardType={recovery ? "default" : "number-pad"}
          maxLength={recovery ? 40 : 6}
          autoFocus
          onSubmitEditing={() => void submit()}
          error={fieldError(error, "code")}
        />
        {error && !fieldError(error, "code") ? <Notice tone="danger">{formError(error) ?? ""}</Notice> : null}
        <Button label="Doğrula" loading={pending} disabled={code.trim().length < 6} onPress={() => void submit()} />
        <Button
          label={recovery ? "Uygulama kodunu kullan" : "Kurtarma kodu kullan"}
          variant="ghost"
          onPress={() => {
            setRecovery((current) => !current);
            setCode("");
          }}
        />
      </Page>
    </>
  );
}

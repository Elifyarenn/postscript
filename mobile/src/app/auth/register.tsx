/**
 * A3. Registration with the same fields and rules as the web (D-067): the
 * account only exists after the e-mailed link is followed, and the role is
 * never part of the form. The bot check runs right before each submit
 * because its token is single-use.
 */
import { useCallback, useState } from "react";
import { Text } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ApiError, api } from "@/api/client";
import { Body, Button, Checkbox, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, isIsoDate, maskDate, useSubmit } from "@/components/account/form";
import { PasswordChecklist, meetsPasswordRules } from "@/components/account/password-rules";
import { botTokenOf, requestBotToken } from "@/components/account/handoff";
import { SITE_ORIGIN } from "@/lib/config";
import { colors, fonts } from "@/theme";

const FIELDS = ["email", "password", "displayName", "birthDate", "kvkkConsent", "confirmPassword"];

export default function RegisterScreen() {
  const params = useLocalSearchParams<{ returnTo?: string }>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [consent, setConsent] = useState(false);

  const run = useCallback(async () => {
    if (password !== confirm) {
      throw new ApiError("bad_request", "Şifreler eşleşmiyor.", 400, { confirmPassword: ["Şifreler eşleşmiyor."] });
    }
    if (!isIsoDate(birthDate)) {
      throw new ApiError("bad_request", "Geçerli bir doğum tarihi girin.", 400, { birthDate: ["YYYY-AA-GG biçiminde geçerli bir tarih girin."] });
    }
    const check = await requestBotToken("register");
    const botToken = botTokenOf(check);
    if (botToken === undefined) {
      if (check.kind === "error") throw new ApiError("bad_request", check.message, 400);
      return;
    }
    const result = await api<{ email: string }>("/auth/register", {
      method: "POST",
      anonymous: true,
      body: { email: email.trim(), password, displayName: displayName.trim(), birthDate, kvkkConsent: consent, botToken },
    });
    router.replace({ pathname: "/auth/verify-pending", params: { email: result.email, ...(params.returnTo ? { returnTo: params.returnTo } : {}) } });
  }, [email, password, confirm, displayName, birthDate, consent, params.returnTo]);

  const { submit, pending, error } = useSubmit(run);
  const ready = email.trim() && meetsPasswordRules(password) && confirm && displayName.trim().length >= 2 && birthDate.length === 10 && consent;

  return (
    <>
      <Stack.Screen options={{ title: "Hesap oluştur" }} />
      <Page>
        <Title>PostScript’e katılın</Title>
        <Body muted>
          Toplulukta gerçek adınız değil, sonra seçeceğiniz kullanıcı adınız görünür. Ad ve doğum tarihi yalnızca hesabınızda tutulur.
        </Body>
        <TextField label="Ad soyad" value={displayName} onChangeText={setDisplayName} autoComplete="name" textContentType="name" maxLength={80} error={fieldError(error, "displayName")} />
        <TextField
          label="E-posta"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          error={fieldError(error, "email")}
        />
        <TextField
          label="Doğum tarihi"
          hint="YYYY-AA-GG, örneğin 2001-04-23"
          value={birthDate}
          onChangeText={(text) => setBirthDate(maskDate(text))}
          keyboardType="number-pad"
          maxLength={10}
          error={fieldError(error, "birthDate")}
        />
        <TextField
          label="Şifre"
          value={password}
          onChangeText={setPassword}
          secure
          autoComplete="new-password"
          textContentType="newPassword"
          error={fieldError(error, "password")}
        />
        <PasswordChecklist value={password} />
        <TextField
          label="Şifre (tekrar)"
          value={confirm}
          onChangeText={setConfirm}
          secure
          autoComplete="new-password"
          textContentType="newPassword"
          error={fieldError(error, "confirmPassword")}
        />
        <Checkbox label="KVKK aydınlatma metnini okudum ve onaylıyorum" checked={consent} onChange={setConsent}>
          <Body>
            <Text
              accessibilityRole="link"
              style={{ color: colors.accent, fontFamily: fonts.bodySemi, textDecorationLine: "underline" }}
              onPress={() => void WebBrowser.openBrowserAsync(`${SITE_ORIGIN}/kvkk`)}
            >
              KVKK aydınlatma metnini
            </Text>{" "}
            okudum ve onaylıyorum.
          </Body>
        </Checkbox>
        {fieldError(error, "kvkkConsent") ? <Notice tone="danger">{fieldError(error, "kvkkConsent") ?? ""}</Notice> : null}
        {formError(error, FIELDS) ? <Notice tone="danger">{formError(error, FIELDS) ?? ""}</Notice> : null}
        <Button label="Hesap oluştur" loading={pending} disabled={!ready} onPress={() => void submit()} />
        <Button label="Zaten hesabım var" variant="ghost" onPress={() => router.replace({ pathname: "/auth/login", params: params.returnTo ? { returnTo: params.returnTo } : {} })} />
      </Page>
    </>
  );
}

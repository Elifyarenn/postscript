/**
 * F4 / A5. Two-step verification. On a phone the authenticator usually lives
 * on the same device, so the secret is offered as an otpauth:// link and as
 * copyable text rather than a QR code. Turning it on ends every session (the
 * server does it), so the app signs out and asks for a fresh sign-in.
 * Recovery codes are shown once, right after they are made.
 */
import { useCallback, useState } from "react";
import { Linking, Text, View } from "react-native";
import { Stack, router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/client";
import { Body, Button, Card, ErrorState, Loading, Notice, Page, TextField, Title } from "@/components/ui";
import { fieldError, formError, useSubmit } from "@/components/account/form";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { useSession } from "@/lib/session";
import { colors, fonts, radius, space } from "@/theme";

type Status = { enabled: boolean; required: boolean; recoveryCodesLeft: number };
const KEY = ["me", "two-factor"] as const;

export default function SecurityScreen() {
  const params = useLocalSearchParams<{ required?: string }>();
  return (
    <>
      <Stack.Screen options={{ title: "İki adımlı doğrulama" }} />
      <SignedInGate>{() => <Security requiredNotice={params.required === "1"} />}</SignedInGate>
    </>
  );
}

function Security({ requiredNotice }: { requiredNotice: boolean }) {
  const query = useQuery({ queryKey: KEY, queryFn: () => api<Status>("/me/two-factor") });
  if (query.isPending) return <Loading />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const status = query.data;
  return (
    <Page>
      {requiredNotice || (status.required && !status.enabled) ? (
        <Notice tone="warning" title="Kurulum gerekli">
          Editör ve yönetici hesaplarında iki adımlı doğrulama zorunludur. Kurulum tamamlanana kadar hesabınız üye yetkileriyle çalışır.
        </Notice>
      ) : null}
      {status.enabled ? <EnabledPanel status={status} /> : <SetupPanel />}
    </Page>
  );
}

function SetupPanel() {
  const { signOut } = useSession();
  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);

  const start = useSubmit(
    useCallback(async () => {
      setSetup(await api<{ secret: string; otpauthUri: string }>("/me/two-factor", { method: "POST" }));
    }, []),
  );

  const enable = useSubmit(
    useCallback(async () => {
      if (!setup) return;
      await api("/me/two-factor/enable", { method: "POST", body: { password, pendingSecret: setup.secret, code: code.trim() } });
      // The server ended every session, this one included
      await signOut({ callServer: false });
      router.replace({
        pathname: "/auth/login",
        params: { notice: "İki adımlı doğrulama açıldı. Yeniden giriş yapın, sonra Güvenlik bölümünden kurtarma kodlarınızı oluşturun." },
      });
    }, [setup, password, code, signOut]),
  );

  if (!setup) {
    return (
      <Card>
        <Title level={2}>Hesabınızı koruyun</Title>
        <Body>
          Giriş yaparken şifrenize ek olarak kimlik doğrulama uygulamanızın (ör. Google Authenticator, 1Password, Authy) ürettiği 6 haneli kod istenir.
        </Body>
        {start.error ? <Notice tone="danger">{formError(start.error) ?? ""}</Notice> : null}
        <Button label="Kurulumu başlat" loading={start.pending} onPress={() => void start.submit()} />
      </Card>
    );
  }

  return (
    <Card>
      <Title level={2}>1. Uygulamaya ekleyin</Title>
      <Body muted>Kimlik doğrulama uygulamanız bu telefondaysa doğrudan açın; değilse anahtarı kopyalayıp elle girin.</Body>
      <Button label="Kimlik doğrulama uygulamasında aç" variant="secondary" onPress={() => void Linking.openURL(setup.otpauthUri).catch(() => {})} />
      <View style={{ backgroundColor: colors.page, borderRadius: radius.md, padding: space.md }}>
        <Text selectable accessibilityLabel="Gizli anahtar" style={{ fontFamily: fonts.bodySemi, fontSize: 16, letterSpacing: 2, color: colors.ink }}>
          {setup.secret.replace(/(.{4})/g, "$1 ").trim()}
        </Text>
      </View>
      <Button
        compact
        variant="ghost"
        label={copied ? "Kopyalandı" : "Anahtarı kopyala"}
        onPress={() => {
          void Clipboard.setStringAsync(setup.secret).then(() => setCopied(true));
        }}
      />
      <Body muted>Anahtarı kimseyle paylaşmayın; ekran görüntüsü almayın.</Body>
      <Title level={2}>2. Kodu doğrulayın</Title>
      <TextField label="Şifreniz" value={password} onChangeText={setPassword} secure autoComplete="current-password" error={fieldError(enable.error, "password")} />
      <TextField
        label="Uygulamadaki 6 haneli kod"
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={6}
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        error={fieldError(enable.error, "code")}
      />
      {formError(enable.error, ["password", "code"]) ? <Notice tone="danger">{formError(enable.error, ["password", "code"]) ?? ""}</Notice> : null}
      <Notice tone="info">Açıldığında tüm cihazlardaki oturumlarınız kapanır ve yeniden giriş yapmanız gerekir.</Notice>
      <Button label="Doğrula ve aç" loading={enable.pending} disabled={!password || code.trim().length !== 6} onPress={() => void enable.submit()} />
    </Card>
  );
}

function EnabledPanel({ status }: { status: Status }) {
  const queryClient = useQueryClient();
  const { refreshMe } = useSession();
  const [mode, setMode] = useState<"idle" | "codes" | "disable">("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [copied, setCopied] = useState(false);

  const reset = () => {
    setPassword("");
    setCode("");
  };

  const regenerate = useSubmit(
    useCallback(async () => {
      const result = await api<{ codes: string[] }>("/me/two-factor/recovery-codes", { method: "POST", body: { password, code: code.trim() } });
      setCodes(result.codes);
      reset();
      setMode("idle");
      void queryClient.invalidateQueries({ queryKey: KEY });
    }, [password, code, queryClient]),
  );

  const disable = useSubmit(
    useCallback(async () => {
      await api("/me/two-factor/disable", { method: "POST", body: { password, code: code.trim() } });
      reset();
      setMode("idle");
      await queryClient.invalidateQueries({ queryKey: KEY });
      await refreshMe();
    }, [password, code, queryClient, refreshMe]),
  );

  const active = mode === "codes" ? regenerate : disable;

  return (
    <>
      <Card>
        <Title level={2}>Açık</Title>
        <Body>{`Kalan kurtarma kodu: ${status.recoveryCodesLeft}`}</Body>
        {status.recoveryCodesLeft <= 2 ? <Notice tone="warning">Kurtarma kodunuz azaldı; yenilerini oluşturun.</Notice> : null}
      </Card>

      {codes ? (
        <Card>
          <Title level={2}>Kurtarma kodlarınız</Title>
          <Notice tone="warning">Bu kodlar yalnızca şimdi gösterilir. Güvenli bir yere kaydedin; her biri bir kez kullanılabilir. Eski kodlar artık geçersiz.</Notice>
          <View style={{ backgroundColor: colors.page, borderRadius: radius.md, padding: space.md, gap: space.xs }}>
            {codes.map((item) => (
              <Text key={item} selectable style={{ fontFamily: fonts.bodySemi, fontSize: 16, letterSpacing: 1.5, color: colors.ink }}>
                {item}
              </Text>
            ))}
          </View>
          <Button
            variant="secondary"
            label={copied ? "Kopyalandı" : "Kodları kopyala"}
            onPress={() => void Clipboard.setStringAsync(codes.join("\n")).then(() => setCopied(true))}
          />
          <Button label="Kaydettim" onPress={() => setCodes(null)} />
        </Card>
      ) : null}

      {mode === "idle" ? (
        <>
          <Button label="Yeni kurtarma kodları oluştur" variant="secondary" onPress={() => setMode("codes")} />
          {status.required ? (
            <Body muted>Editör ve yönetici hesaplarında iki adımlı doğrulama kapatılamaz.</Body>
          ) : (
            <Button label="İki adımlı doğrulamayı kapat" variant="ghost" onPress={() => setMode("disable")} />
          )}
        </>
      ) : (
        <Card>
          <Title level={2}>{mode === "codes" ? "Kimliğinizi doğrulayın" : "Kapatmayı onaylayın"}</Title>
          <Body muted>Şifrenizi ve uygulamadaki kodu (ya da bir kurtarma kodunu) girin.</Body>
          <TextField label="Şifre" value={password} onChangeText={setPassword} secure autoComplete="current-password" error={fieldError(active.error, "password")} />
          <TextField label="Kod" value={code} onChangeText={setCode} autoCapitalize="none" autoComplete="one-time-code" maxLength={40} error={fieldError(active.error, "code")} />
          {formError(active.error, ["password", "code"]) ? <Notice tone="danger">{formError(active.error, ["password", "code"]) ?? ""}</Notice> : null}
          <Button
            label={mode === "codes" ? "Kodları oluştur" : "Kapat"}
            variant={mode === "codes" ? "primary" : "danger"}
            loading={active.pending}
            disabled={!password || code.trim().length < 6}
            onPress={() => void active.submit()}
          />
          <Button
            label="Vazgeç"
            variant="ghost"
            onPress={() => {
              reset();
              setMode("idle");
            }}
          />
        </Card>
      )}
    </>
  );
}

/**
 * Push notification settings (D-406). The OS prompt is shown only after the
 * member reads what would be sent and taps "İzin ver"; a refusal sends them
 * to the system settings instead of asking again. The category switches are
 * stored on the server and applied when a push is sent, so they also hold for
 * the member's other phones.
 */
import { useCallback, useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { Stack } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import type { PushCategory, PushPreferences } from "@/api/types";
import { Body, Button, Card, ErrorState, Loading, Notice, OfflineBanner, Page, Title } from "@/components/ui";
import { Group, SwitchRow } from "@/components/account/rows";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { disablePush, enablePush, openSystemSettings, pushPermission, pushSwitchState, retryPendingUnregister, type PushPermission } from "@/lib/push";
import { getJson, keys } from "@/lib/storage";
import { space } from "@/theme";

const CATEGORIES: { key: PushCategory; label: string; hint: string }[] = [
  { key: "messages", label: "Mesajlar", hint: "Size gelen özel mesajlar" },
  { key: "replies", label: "Yanıtlar ve bahsetmeler", hint: "Gönderilerinize yanıtlar, sizi anan gönderiler" },
  { key: "reactions", label: "Etkileşimler", hint: "Beğeniler ve yeniden paylaşımlar" },
  { key: "follows", label: "Yeni takipçiler", hint: "Biri sizi takip ettiğinde" },
  { key: "posts", label: "Takip ettiklerinizin gönderileri", hint: "Takip ettiğiniz biri yeni bir gönderi paylaştığında" },
  { key: "magazine", label: "Yeni sayı ve dergi yazıları", hint: "Yeni sayı yayımlandığında ve takip ettiğiniz yazarın yazısı çıktığında" },
  { key: "moderation", label: "Bildirim sonuçları", hint: "Raporlarınız ve içeriğinizle ilgili kararlar" },
  { key: "editorial", label: "PostScript'ten", hint: "Editoryal duyurular" },
];

const KEY = ["me", "push-preferences"] as const;

export default function NotificationSettingsScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Bildirimler" }} />
      <OfflineBanner />
      <SignedInGate>{() => <NotificationSettings />}</SignedInGate>
    </>
  );
}

function usePermission() {
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const [registered, setRegistered] = useState(false);
  const [pendingOff, setPendingOff] = useState(false);
  const refresh = useCallback(async () => {
    // A failed unregister is tried again whenever this screen comes back
    await retryPendingUnregister();
    setPermission(await pushPermission());
    const state = await pushSwitchState();
    setPendingOff(state.pendingOff);
    setRegistered(state.on && (await getJson<string>(keys.pushToken)) !== null);
  }, []);
  useEffect(() => {
    // An async read of the OS permission, not a derived value
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    // Coming back from the system settings may have changed the answer
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);
  return { permission, registered, pendingOff, refresh };
}

function NotificationSettings() {
  const queryClient = useQueryClient();
  const { permission, registered, pendingOff, refresh } = usePermission();
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [deviceError, setDeviceError] = useState<string | null>(null);
  const query = useQuery({ queryKey: KEY, queryFn: async () => (await api<{ preferences: PushPreferences }>("/me/push-preferences")).preferences });

  const save = useMutation({
    mutationFn: async (next: PushPreferences) => (await api<{ preferences: PushPreferences }>("/me/push-preferences", { method: "PUT", body: next })).preferences,
    onMutate: async (next) => {
      await queryClient.cancelQueries({ queryKey: KEY });
      const previous = queryClient.getQueryData<PushPreferences>(KEY);
      queryClient.setQueryData(KEY, next);
      return { previous };
    },
    onError: (_error, _next, context) => {
      if (context?.previous) queryClient.setQueryData(KEY, context.previous);
    },
    onSuccess: (preferences) => queryClient.setQueryData(KEY, preferences),
  });

  async function turnOn() {
    setDeviceBusy(true);
    setDeviceError(null);
    try {
      await enablePush();
    } catch (error) {
      setDeviceError(errorMessage(error));
    } finally {
      await refresh();
      setDeviceBusy(false);
    }
  }

  async function turnOff() {
    setDeviceBusy(true);
    setDeviceError(null);
    try {
      if ((await disablePush()) === "pending") {
        setDeviceError("Sunucuya ulaşılamadı. Bu telefonda kapatma tekrar denenecek; o zamana kadar bildirim gelebilir.");
      }
    } finally {
      await refresh();
      setDeviceBusy(false);
    }
  }

  return (
    <Page>
      <Card>
        <Title level={2}>Bu telefon</Title>
        {permission === null ? (
          <Loading />
        ) : permission === "unavailable" ? (
          <Body muted>Bu cihaz anlık bildirim alamıyor. Bildirimleriniz uygulamadaki Bildirimler sayfasında görünmeye devam eder.</Body>
        ) : permission === "denied" ? (
          <View style={{ gap: space.sm }}>
            <Body>Bildirim izni telefonun ayarlarında kapalı. Açmak isterseniz ayarlardan PostScript için bildirimlere izin verin.</Body>
            <Button label="Telefon ayarlarını aç" variant="secondary" onPress={openSystemSettings} />
          </View>
        ) : pendingOff ? (
          <View style={{ gap: space.sm }} accessibilityLiveRegion="polite">
            <Body>Kapatılıyor: sunucuya henüz bildirilemedi, tekrar denenecek. O zamana kadar bu telefona bildirim gelebilir.</Body>
            <Button label="Şimdi tekrar dene" variant="secondary" loading={deviceBusy} onPress={() => void turnOff()} />
          </View>
        ) : permission === "granted" && registered ? (
          <View style={{ gap: space.sm }}>
            <Body>Bu telefona anlık bildirim gönderiliyor. Kilit ekranında yalnızca genel bir başlık görünür; mesaj ya da gönderi içeriği gösterilmez.</Body>
            <Button label="Bu telefonda kapat" variant="secondary" loading={deviceBusy} onPress={() => void turnOff()} />
          </View>
        ) : (
          <View style={{ gap: space.sm }}>
            <Body>
              Yeni mesaj, yanıt, takipçi ve sayı duyurularını telefonunuza bildirelim mi? Kilit ekranında yalnızca “Yeni bir mesajın var” gibi genel bir başlık
              görünür; içerik uygulamayı açınca gösterilir. İstediğiniz zaman kapatabilirsiniz.
            </Body>
            <Button label="İzin ver" loading={deviceBusy} onPress={() => void turnOn()} />
          </View>
        )}
        {deviceError ? <Notice tone="danger">{deviceError}</Notice> : null}
      </Card>

      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Group title="Hangi bildirimler gelsin?">
          {CATEGORIES.map((category) => (
            <SwitchRow
              key={category.key}
              label={category.label}
              hint={category.hint}
              value={query.data[category.key] ?? true}
              disabled={save.isPending}
              onChange={(next) => save.mutate({ ...query.data, [category.key]: next })}
            />
          ))}
        </Group>
      )}
      {save.isError ? <Notice tone="danger">{`Tercih kaydedilemedi: ${errorMessage(save.error)}`}</Notice> : null}
      <Body muted>Bu tercihler hesabınıza kaydedilir ve tüm telefonlarınızda geçerlidir. Uygulama içindeki Bildirimler listesi her durumda dolmaya devam eder.</Body>
    </Page>
  );
}

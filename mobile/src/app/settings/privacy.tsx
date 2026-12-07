/**
 * F3. Who may message the member and whether read receipts are sent. Each
 * change is saved at once and rolled back on failure.
 */
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Stack } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "@/api/client";
import type { DmPolicy, Me } from "@/api/types";
import { Body, Notice, Page } from "@/components/ui";
import { Group, SwitchRow } from "@/components/account/rows";
import { SignedInGate } from "@/components/account/signed-in-gate";
import { ME_KEY } from "@/lib/session";
import { colors, fonts, hitSize, space } from "@/theme";

const POLICIES: { value: DmPolicy; label: string; hint: string }[] = [
  { value: "everyone", label: "Herkes", hint: "Kullanıcı adı olan her üye size yazabilir." },
  { value: "following", label: "Takip ettiklerim", hint: "Yalnızca sizin takip ettiğiniz üyeler." },
  { value: "nobody", label: "Kimse", hint: "Yeni mesaj alınmaz; mevcut konuşmalar okunabilir." },
];

export default function PrivacyScreen() {
  return (
    <>
      <Stack.Screen options={{ title: "Gizlilik ve mesajlar" }} />
      <SignedInGate>{(me) => <PrivacyForm me={me} />}</SignedInGate>
    </>
  );
}

function PrivacyForm({ me }: { me: Me }) {
  const queryClient = useQueryClient();
  const [policy, setPolicy] = useState<DmPolicy>(me.settings.dmPolicy);
  const [receipts, setReceipts] = useState(me.settings.readReceipts);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(body: Record<string, unknown>, rollback: () => void) {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await api<{ me: Me }>("/me/settings", { method: "PATCH", body });
      queryClient.setQueryData(ME_KEY, result.me);
    } catch (caught) {
      rollback();
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <Page>
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Group title="Bana kim mesaj gönderebilir?">
        <View accessibilityRole="radiogroup">
          {POLICIES.map((option) => {
            const selected = policy === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: pending }}
                accessibilityLabel={option.label}
                accessibilityHint={option.hint}
                disabled={pending}
                onPress={() => {
                  if (selected) return;
                  const previous = policy;
                  setPolicy(option.value);
                  void save({ dmPolicy: option.value }, () => setPolicy(previous));
                }}
                style={{ flexDirection: "row", gap: space.md, alignItems: "center", minHeight: hitSize + 8, paddingHorizontal: space.lg, paddingVertical: space.sm }}
              >
                <View
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 11,
                    borderWidth: 2,
                    borderColor: colors.accent,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {selected ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontFamily: fonts.body, fontSize: 16, color: colors.ink }}>{option.label}</Text>
                  <Text style={{ fontFamily: fonts.body, fontSize: 13, color: colors.muted }}>{option.hint}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Group>
      <Group title="Okundu bilgisi">
        <SwitchRow
          label="Okundu bilgisi gönder"
          hint="Kapatırsanız siz de karşı tarafın okundu bilgisini göremezsiniz."
          value={receipts}
          disabled={pending}
          onChange={(next) => {
            setReceipts(next);
            void save({ readReceipts: next }, () => setReceipts(!next));
          }}
        />
      </Group>
      <Body muted>
        Engellediğiniz üyeler size mesaj gönderemez ve profilinizi göremez. Engelleri “Engellenen hesaplar” bölümünden yönetebilirsiniz.
      </Body>
    </Page>
  );
}

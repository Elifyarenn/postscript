/** The "new version in the App Store" notice on the overview (D-413). */
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import { Body, Button, Notice } from "@/components/ui";
import { checkStoreUpdate, dismissStoreUpdate, type StoreUpdate } from "@/lib/store-update";
import { space } from "@/theme";

export function StoreUpdateNotice() {
  const [update, setUpdate] = useState<StoreUpdate | null>(null);
  useEffect(() => {
    let cancelled = false;
    void checkStoreUpdate().then((found) => {
      if (!cancelled) setUpdate(found);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!update) return null;
  return (
    <Notice tone="info" title="Yeni sürüm hazır">
      <Body>{`PostScript Team ${update.version} App Store'da.`}</Body>
      <View style={{ flexDirection: "row", gap: space.sm, marginTop: space.sm }}>
        <Button label="Güncelle" compact onPress={() => void Linking.openURL(update.url.replace(/^https:/, "itms-apps:")).catch(() => Linking.openURL(update.url))} />
        <Button
          label="Sonra"
          variant="ghost"
          compact
          onPress={() => {
            void dismissStoreUpdate(update.version);
            setUpdate(null);
          }}
        />
      </View>
    </Notice>
  );
}

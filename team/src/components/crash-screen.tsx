/**
 * What a layout shows instead of closing the app when a screen throws while
 * rendering. A release build has no red box: without this, one bad screen
 * ends the whole app ("keeps stopping"). The message stays visible so the
 * member can report it; going back or retrying keeps the session.
 */
import { ScrollView, Text, View } from "react-native";
import { router, type ErrorBoundaryProps } from "expo-router";
import { Button } from "@/components/ui";
import { colors, gutter, space, type } from "@/theme";

export function CrashScreen({ error, retry }: ErrorBoundaryProps) {
  const firstFrame = (error.stack ?? "").split("\n").slice(0, 4).join("\n");
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <ScrollView contentContainerStyle={{ padding: gutter, paddingTop: space.xxl * 2, gap: space.lg }}>
        <Text style={type.display}>Bu ekran açılamadı</Text>
        <Text style={type.body}>Uygulama kapanmadı; geri dönebilir ya da yeniden deneyebilirsiniz. Sorun sürerse aşağıdaki iletiyi bildirin.</Text>
        <View style={{ backgroundColor: colors.surface, borderRadius: 8, padding: space.md, gap: space.xs }}>
          <Text style={type.name} selectable>
            {error.message || String(error)}
          </Text>
          {firstFrame ? (
            <Text style={type.meta} selectable>
              {firstFrame}
            </Text>
          ) : null}
        </View>
        <Button label="Tekrar dene" onPress={() => void retry()} />
        <Button
          label="Genel Bakış'a dön"
          variant="secondary"
          onPress={() => {
            if (router.canGoBack()) router.dismissAll();
            router.replace("/");
          }}
        />
      </ScrollView>
    </View>
  );
}

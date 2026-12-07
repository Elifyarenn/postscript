/** Draws `htmlToBlocks` output as native, selectable serif text. */
import { StyleSheet, Text, View } from "react-native";
import type { TextBlock } from "@/lib/html-text";
import { colors, fonts, space } from "@/theme";

export function TextBlocks({ blocks, scale = 1, light }: { blocks: TextBlock[]; scale?: number; light?: boolean }) {
  const ink = light ? colors.paper : colors.ink;
  const size = 17 * scale;
  return (
    <View style={{ gap: space.md }}>
      {blocks.map((block, index) => {
        switch (block.kind) {
          case "heading":
            return (
              <Text
                key={index}
                accessibilityRole="header"
                selectable
                style={{ fontFamily: fonts.display, color: ink, fontSize: (block.level === 2 ? 22 : 19) * scale, lineHeight: (block.level === 2 ? 28 : 25) * scale }}
              >
                {block.text}
              </Text>
            );
          case "quote":
            return (
              <View key={index} style={[styles.quote, { borderLeftColor: light ? colors.paper : colors.rule }]}>
                <Text selectable style={{ fontFamily: fonts.italic, color: ink, fontSize: (size + 2), lineHeight: (size + 2) * 1.4 }}>
                  {block.text}
                </Text>
              </View>
            );
          case "item":
            return (
              <View key={index} style={styles.item}>
                <Text style={{ fontFamily: fonts.bodySemi, color: ink, fontSize: size, lineHeight: size * 1.55, minWidth: 22 }}>
                  {block.ordinal !== null ? `${block.ordinal}.` : "•"}
                </Text>
                <Text selectable style={{ flex: 1, fontFamily: fonts.body, color: ink, fontSize: size, lineHeight: size * 1.55 }}>
                  {block.text}
                </Text>
              </View>
            );
          default:
            return (
              <Text key={index} selectable style={{ fontFamily: fonts.body, color: ink, fontSize: size, lineHeight: size * 1.6 }}>
                {block.text}
              </Text>
            );
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  quote: { borderLeftWidth: 3, paddingLeft: space.md },
  item: { flexDirection: "row", gap: space.sm },
});

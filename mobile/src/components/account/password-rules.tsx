/**
 * The same three rules as panel/src/lib/password-rules.ts, ticked off while
 * typing so the form never promises something the server refuses.
 */
import { Text, View } from "react-native";
import { colors, fonts } from "@/theme";

export const MIN_PASSWORD_LENGTH = 8;

export function passwordRules(value: string) {
  return [
    { id: "length", label: `En az ${MIN_PASSWORD_LENGTH} karakter`, met: value.length >= MIN_PASSWORD_LENGTH },
    { id: "letterCase", label: "Büyük ve küçük harf", met: /\p{Lu}/u.test(value) && /\p{Ll}/u.test(value) },
    { id: "digit", label: "En az bir rakam", met: /\d/.test(value) },
  ];
}

export function meetsPasswordRules(value: string): boolean {
  return passwordRules(value).every((rule) => rule.met);
}

export function PasswordChecklist({ value }: { value: string }) {
  return (
    <View accessibilityLabel="Şifre kuralları" style={{ gap: 2 }}>
      {passwordRules(value).map((rule) => (
        <Text
          key={rule.id}
          accessibilityLabel={`${rule.label}: ${rule.met ? "karşılandı" : "karşılanmadı"}`}
          style={{ fontFamily: fonts.body, fontSize: 13, color: rule.met ? colors.success : colors.muted }}
        >
          {rule.met ? "✓" : "○"} {rule.label}
        </Text>
      ))}
    </View>
  );
}

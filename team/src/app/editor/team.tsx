/** Ekip iletişimi (D-385): call or WhatsApp a team member; numbers are not shown elsewhere. */
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { Stack } from "expo-router";
import { Button, Card, TextField } from "@/components/ui";
import { StatusBadge, ViewScreen } from "@/components/kit";
import { useView } from "@/lib/team";
import { ROLE_LABELS } from "@/lib/labels";
import { space, type } from "@/theme";

type Contact = { id: string; displayName: string; penName: string | null; role: string; isMainEditor: boolean; isIllustrator: boolean; phone: string | null };

/** WhatsApp wants the number without "+" or spaces; a Turkish local number gets 90. */
function waNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return `90${digits.slice(1)}`;
  return digits.length === 10 ? `90${digits}` : digits;
}

export default function TeamContacts() {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const query = useView<{ contacts: Contact[] }>("editor.team", { q: search });
  return (
    <>
      <Stack.Screen options={{ title: "Ekip iletişimi" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            <TextField label="Ara" value={q} onChangeText={setQ} returnKeyType="search" onSubmitEditing={() => setSearch(q.trim())} />
            {data.contacts.map((person) => (
              <Card key={person.id} style={{ gap: space.sm }}>
                <Text style={type.heading}>{person.penName ?? person.displayName}</Text>
                <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap" }}>
                  <StatusBadge label={ROLE_LABELS[person.role] ?? person.role} />
                  {person.isMainEditor ? <StatusBadge label="Ana editör" /> : null}
                  {person.isIllustrator ? <StatusBadge label="Tasarımcı" /> : null}
                </View>
                {person.phone ? (
                  <View style={{ flexDirection: "row", gap: space.sm }}>
                    <Button label="Ara" variant="secondary" compact onPress={() => void Linking.openURL(`tel:${person.phone}`)} />
                    <Button label="WhatsApp" variant="secondary" compact onPress={() => void Linking.openURL(`https://wa.me/${waNumber(person.phone!)}`)} />
                  </View>
                ) : (
                  <Text style={type.meta}>Telefon girilmemiş.</Text>
                )}
              </Card>
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}

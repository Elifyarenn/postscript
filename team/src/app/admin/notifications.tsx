/**
 * Bildirim gönder (admin, D-411): groups and chosen members, a multi-line
 * text with a template picker, sent now or planned for a date and time.
 * Planned ones can be edited or cancelled until their minute; the history
 * lists what went out and to how many people. The panel checks every step
 * again (admin only, time not in the past, at least one recipient).
 */
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Stack } from "expo-router";
import { Body, Button, Card, Checkbox, Notice, TextField } from "@/components/ui";
import { ActionButton, ActionFeedback, ActionForm, Expander, KeyValue, Section, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { fieldErrorOf, useTeamAction, useView } from "@/lib/team";
import { colors, space, type } from "@/theme";

type Person = { id: string; displayName: string; username: string | null; role: string };
type Campaign = {
  id: string;
  body: string;
  groups: string[];
  userIds: string[];
  status: "scheduled" | "sending" | "sent" | "cancelled";
  scheduledAt: string;
  sentAt: string | null;
  recipientCount: number | null;
};
type Overview = {
  groups: { key: string; label: string }[];
  templates: { id: string; name: string; body: string }[];
  scheduled: Campaign[];
  history: Campaign[];
  people: Person[];
  chosen: Person[];
};

const STATUS: Record<Campaign["status"], { label: string; tone: "neutral" | "good" | "warn" | "bad" }> = {
  scheduled: { label: "Planlandı", tone: "neutral" },
  sending: { label: "Gönderiliyor", tone: "warn" },
  sent: { label: "Gönderildi", tone: "good" },
  cancelled: { label: "İptal edildi", tone: "bad" },
};

const pad = (value: number) => String(value).padStart(2, "0");

/** Turkey keeps UTC+3 all year, so a typed date and time map to one instant wherever the phone is. */
function toInstant(date: string, time: string): string | null {
  const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(date.trim());
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!d || !t) return null;
  const [day, month, year, hour, minute] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2])];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return null;
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:00+03:00`;
}

function turkeyParts(iso: string): { date: string; time: string } {
  const shifted = new Date(new Date(iso).getTime() + 3 * 3_600_000);
  return {
    date: `${pad(shifted.getUTCDate())}.${pad(shifted.getUTCMonth() + 1)}.${shifted.getUTCFullYear()}`,
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  };
}

export default function AdminNotifications() {
  const query = useView<Overview>("admin.notifications");
  return (
    <>
      <Stack.Screen options={{ title: "Bildirim gönder" }} />
      <ViewScreen query={query}>{(data) => <Composer data={data} />}</ViewScreen>
    </>
  );
}

function Composer({ data }: { data: Overview }) {
  const [editing, setEditing] = useState<Campaign | null>(null);
  const [groups, setGroups] = useState<string[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [body, setBody] = useState("");
  const [planning, setPlanning] = useState(false);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [search, setSearch] = useState("");
  const [picker, setPicker] = useState(false);
  const found = useView<Overview>("admin.notifications", { q: search.trim() }, { enabled: search.trim().length >= 2 });
  const create = useTeamAction("admin.createPushCampaign");
  const update = useTeamAction("admin.updatePushCampaign");
  const active = editing ? update : create;

  const reset = () => {
    setEditing(null);
    setGroups([]);
    setPeople([]);
    setBody("");
    setPlanning(false);
    setDate("");
    setTime("");
  };

  const startEdit = (campaign: Campaign) => {
    const parts = turkeyParts(campaign.scheduledAt);
    setEditing(campaign);
    setGroups(campaign.groups);
    setPeople(data.chosen.filter((person) => campaign.userIds.includes(person.id)));
    setBody(campaign.body);
    setPlanning(true);
    setDate(parts.date);
    setTime(parts.time);
  };

  const toggleGroup = (key: string) => setGroups((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  const addPerson = (person: Person) => setPeople((current) => (current.some((item) => item.id === person.id) ? current : [...current, person]));
  const noAudience = groups.length === 0 && people.length === 0;
  const instant = planning ? toInstant(date, time) : null;

  const submit = async (plan: boolean) => {
    const scheduledAt = plan ? toInstant(date, time) : null;
    if (plan && !scheduledAt) {
      Alert.alert("Tarih ve saat", "Tarihi GG.AA.YYYY, saati SS:DD biçiminde yazın.");
      return;
    }
    const fields = { body, groups, userIds: people.map((person) => person.id), scheduledAt: scheduledAt ?? "", ...(editing ? { id: editing.id } : {}) };
    if (await active.run(fields)) reset();
  };

  const sendNow = () =>
    Alert.alert("Bildirim gönderilsin mi?", "Seçilen herkese şimdi gönderilecek.", [
      { text: "Vazgeç", style: "cancel" },
      { text: "Gönder", onPress: () => void submit(false) },
    ]);

  return (
    <>
      <Section title={editing ? "Planlanmış bildirimi düzenle" : "Yeni bildirim"}>
        <Card style={{ gap: space.md }}>
          <Text style={type.heading}>Gruplar</Text>
          {data.groups.map((group) => (
            <Checkbox key={group.key} label={group.label} checked={groups.includes(group.key)} onChange={() => toggleGroup(group.key)} />
          ))}

          <Text style={type.heading}>Kişiler</Text>
          <TextField label="Ad ya da kullanıcı adıyla ara" value={search} onChangeText={setSearch} autoCapitalize="none" />
          {(found.data?.people ?? []).map((person) => (
            <Pressable key={person.id} onPress={() => addPerson(person)} style={{ paddingVertical: space.xs, minHeight: 44, justifyContent: "center" }} accessibilityRole="button" accessibilityLabel={`${person.displayName} kişisini ekle`}>
              <Text style={type.body}>+ {person.displayName}{person.username ? ` (${person.username})` : ""}</Text>
            </Pressable>
          ))}
          {people.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
              {people.map((person) => (
                <Pressable
                  key={person.id}
                  onPress={() => setPeople((current) => current.filter((item) => item.id !== person.id))}
                  accessibilityRole="button"
                  accessibilityLabel={`${person.displayName} kişisini çıkar`}
                  style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 999, paddingHorizontal: space.sm, paddingVertical: 4 }}
                >
                  <Text style={type.meta}>{person.displayName} ✕</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
            <View style={{ flex: 1 }}>
              <TextField
                label="Bildirim metni"
                value={body}
                onChangeText={setBody}
                multiline
                style={{ minHeight: 120, textAlignVertical: "top" }}
                counter={{ max: 1000 }}
                error={fieldErrorOf(active.error, "body")}
              />
            </View>
            <View style={{ paddingTop: 22 }}>
              <Button label="Template seç" variant="secondary" compact onPress={() => setPicker(true)} />
            </View>
          </View>

          {planning ? (
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <TextField label="Tarih (GG.AA.YYYY)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label="Saat (SS:DD)" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" error={fieldErrorOf(active.error, "scheduledAt")} />
              </View>
            </View>
          ) : null}
          {planning && instant ? <Text style={type.meta}>Türkiye saatiyle {formatDate(instant, true)} gönderilecek.</Text> : null}

          <ActionFeedback error={active.error} message={active.message} />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            {!editing ? (
              <View style={{ flex: 1 }}>
                <Button label="Bildirimi gönder" loading={create.pending && !planning} disabled={noAudience || body.trim() === "" || planning} onPress={sendNow} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Button
                label={planning ? (editing ? "Değişikliği kaydet" : "Planı kaydet") : "Planla"}
                variant={planning ? "primary" : "secondary"}
                loading={active.pending && planning}
                disabled={noAudience || body.trim() === ""}
                onPress={() => (planning ? void submit(true) : setPlanning(true))}
              />
            </View>
          </View>
          {planning || editing ? <Button label="Vazgeç" variant="ghost" onPress={reset} /> : null}
        </Card>
      </Section>

      <Section title="Planlanmış bildirimler">
        {data.scheduled.length === 0 ? <Body muted>Planlanmış bildirim yok.</Body> : null}
        {data.scheduled.map((campaign) => (
          <CampaignCard key={campaign.id} campaign={campaign} groups={data.groups}>
            <View style={{ flexDirection: "row", gap: space.sm }}>
              <View style={{ flex: 1 }}>
                <Button label="Düzenle" variant="secondary" compact onPress={() => startEdit(campaign)} />
              </View>
              <View style={{ flex: 1 }}>
                <ActionButton action="admin.cancelPushCampaign" fields={{ id: campaign.id }} label="İptal et" variant="danger" compact confirm="Bu planlanmış bildirim gönderilmeyecek." />
              </View>
            </View>
          </CampaignCard>
        ))}
      </Section>

      <Section title="Gönderim geçmişi">
        {data.history.length === 0 ? <Body muted>Henüz gönderim yok.</Body> : null}
        {data.history.map((campaign) => (
          <CampaignCard key={campaign.id} campaign={campaign} groups={data.groups} />
        ))}
      </Section>

      <Section title="Şablonlar">
        <Expander title="Yeni şablon">
          <ActionForm
            action="admin.savePushTemplate"
            fields={[
              { name: "name", label: "Şablon adı", kind: "text", required: true, max: 80 },
              { name: "body", label: "Metin", kind: "multiline", required: true, max: 1000 },
            ]}
            submitLabel="Şablonu kaydet"
            resetOnDone
          />
        </Expander>
        {data.templates.map((template) => (
          <Expander key={template.id} title={template.name}>
            <ActionForm
              action="admin.savePushTemplate"
              hidden={{ id: template.id }}
              initial={{ name: template.name, body: template.body }}
              fields={[
                { name: "name", label: "Şablon adı", kind: "text", required: true, max: 80 },
                { name: "body", label: "Metin", kind: "multiline", required: true, max: 1000 },
              ]}
              submitLabel="Değişikliği kaydet"
            />
            <ActionButton action="admin.deletePushTemplate" fields={{ id: template.id }} label="Şablonu sil" variant="danger" compact confirm="Şablon silinecek." />
          </Expander>
        ))}
      </Section>

      <Modal visible={picker} animationType="slide" transparent onRequestClose={() => setPicker(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.35)" }}>
          <View style={{ backgroundColor: colors.surface, padding: space.lg, gap: space.sm, maxHeight: "70%", borderTopLeftRadius: 16, borderTopRightRadius: 16 }}>
            <Text style={type.heading}>Şablon seç</Text>
            {data.templates.length === 0 ? <Notice>Henüz şablon yok; aşağıdaki Şablonlar bölümünden ekleyebilirsiniz.</Notice> : null}
            <ScrollView contentContainerStyle={{ gap: space.sm }}>
              {data.templates.map((template) => (
                <Pressable
                  key={template.id}
                  accessibilityRole="button"
                  onPress={() => {
                    setBody(template.body);
                    setPicker(false);
                  }}
                  style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 8, padding: space.md, gap: 4 }}
                >
                  <Text style={type.heading}>{template.name}</Text>
                  <Text style={type.meta} numberOfLines={3}>{template.body}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Button label="Kapat" variant="ghost" onPress={() => setPicker(false)} />
          </View>
        </View>
      </Modal>
    </>
  );
}

function CampaignCard({ campaign, groups, children }: { campaign: Campaign; groups: Overview["groups"]; children?: React.ReactNode }) {
  const status = STATUS[campaign.status];
  const audience = [
    ...campaign.groups.map((key) => groups.find((group) => group.key === key)?.label ?? key),
    ...(campaign.userIds.length > 0 ? [`${campaign.userIds.length} kişi`] : []),
  ].join(", ");
  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
        <StatusBadge label={status.label} tone={status.tone} />
      </View>
      <Text style={type.body}>{campaign.body}</Text>
      <KeyValue label="Alıcılar" value={audience || "—"} />
      <KeyValue label={campaign.status === "sent" ? "Gönderim" : "Planlanan"} value={formatDate(campaign.sentAt ?? campaign.scheduledAt, true)} />
      {campaign.recipientCount !== null ? <KeyValue label="Ulaşan" value={`${campaign.recipientCount} kişi`} /> : null}
      {children}
    </Card>
  );
}

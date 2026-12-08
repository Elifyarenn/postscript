/** İstatistikler: issue openings (D-344, D-383) and the manor game (D-396), read-only. */
import { useState } from "react";
import { Text, View } from "react-native";
import { Stack } from "expo-router";
import { Body, Card } from "@/components/ui";
import { Chips, Expander, KeyValue, Section, StatusBadge, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { colors, gutter, space, type } from "@/theme";

type IssueViews = {
  issues: { issueId: string; number: number; title: string; status: string; total: number; last7Days: number; last30Days: number; days: { day: string; views: number }[] }[];
};
type ManorGame = {
  report: {
    plays: number;
    last7Plays: number;
    players: number;
    finished: number;
    lore: number;
    endings: { id: string; title: string; verdict: string | null; total: number; people: number; share: number }[];
    scenes: { id: string; title: string; arrivals: number }[];
    days: { day: string; plays: number; finished: number }[];
  };
};

type Tab = "views" | "game";

const number = (value: number) => value.toLocaleString("tr-TR");
const percent = (part: number, whole: number) => (whole > 0 ? `%${(Math.round((part / whole) * 1000) / 10).toLocaleString("tr-TR")}` : "—");
const pad = (value: number) => String(value).padStart(2, "0");

export default function AdminStats() {
  const [tab, setTab] = useState<Tab>("views");
  return (
    <View style={{ flex: 1, backgroundColor: colors.paper }}>
      <Stack.Screen options={{ title: tab === "views" ? "Sayı görüntülenmeleri" : "Oyun istatistikleri" }} />
      <View style={{ paddingHorizontal: gutter, paddingTop: space.md }}>
        <Chips
          options={[
            { value: "views" as Tab, label: "Sayı görüntülenmeleri" },
            { value: "game" as Tab, label: "Oyun" },
          ]}
          value={tab}
          onChange={(next) => setTab(next ?? tab)}
        />
      </View>
      {tab === "views" ? <IssueViewsTab /> : <GameTab />}
    </View>
  );
}

function IssueViewsTab() {
  const query = useView<IssueViews>("admin.issueViews");
  return (
    <ViewScreen query={query}>
      {(data) => (
        <>
          <Body muted>
            Okuyucuda bir sayının kaç kez açıldığı (D-344). Aynı tarayıcı aynı sayıyı bir günde bir kez sayılır; editör ve admin açılışları sayılmaz. Sayım 21 Ekim 2026&apos;da başladı, öncesi yok.
          </Body>
          {data.issues.length === 0 ? <Body muted>Henüz yayımlanmış ya da sayılmış bir sayı yok.</Body> : null}
          {data.issues.map((row) => (
            <Card key={row.issueId} style={{ gap: space.xs }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
                <Text style={[type.heading, { flexShrink: 1 }]}>{`Sayı ${pad(row.number)} · ${row.title}`}</Text>
                <StatusBadge status={row.status} />
              </View>
              <KeyValue label="Son 7 gün" value={number(row.last7Days)} />
              <KeyValue label="Son 30 gün" value={number(row.last30Days)} />
              <KeyValue label="Toplam" value={number(row.total)} />
              <Expander title="Gün gün">
                {row.days.length === 0 ? <Body muted>Bu sayı henüz hiç açılmadı.</Body> : null}
                {row.days.map((day) => (
                  <KeyValue key={day.day} label={formatDate(day.day)} value={number(day.views)} />
                ))}
              </Expander>
            </Card>
          ))}
        </>
      )}
    </ViewScreen>
  );
}

function GameTab() {
  const query = useView<ManorGame>("admin.manorGame");
  return (
    <ViewScreen query={query}>
      {({ report }) => (
        <>
          <Body muted>
            Malikâne oyununun nasıl oynandığı (D-396). Sayım sayı yayımlanınca başlar; önizleme ile editör ve admin oyunları sayılmaz. “Kişi”, oyunu o tarayıcıda ilk kez oynayanların sayısıdır; aynı kişi başka bir cihazda ikinci kez sayılır.
          </Body>
          <Card style={{ gap: 2 }}>
            <KeyValue label="Oynanış" value={`${number(report.plays)} (son 7 gün ${number(report.last7Plays)})`} />
            <KeyValue label="Kişi (tarayıcı)" value={number(report.players)} />
            <KeyValue label="Bir sona ulaşan" value={`${number(report.finished)} (oynanışların ${percent(report.finished, report.plays)})`} />
            <KeyValue label="“Meraklısına” açılışı" value={number(report.lore)} />
          </Card>

          <Section title="Sonlar">
            <Body muted>Hangi sona kaç kez ulaşıldığı. “Kişi”, o sona o tarayıcıda ilk kez ulaşanlardır.</Body>
            {report.endings.map((ending) => (
              <Card key={ending.id} style={{ gap: 2 }}>
                <Text style={type.heading}>{ending.title}</Text>
                {ending.verdict ? <Text style={type.meta}>{ending.verdict}</Text> : null}
                <KeyValue label="Ulaşılma" value={number(ending.total)} />
                <KeyValue label="Kişi" value={number(ending.people)} />
                <KeyValue label="Pay" value={report.finished > 0 ? `%${ending.share.toLocaleString("tr-TR")}` : "—"} />
              </Card>
            ))}
          </Section>

          <Section title="Odalar">
            <Body muted>Her odaya kaç kez girildiği; oyuncuların nerede vazgeçtiği buradan görülür.</Body>
            <Card style={{ gap: 2 }}>
              {report.scenes.map((scene) => (
                <KeyValue key={scene.id} label={scene.title} value={`${number(scene.arrivals)} · ${percent(scene.arrivals, report.plays)}`} />
              ))}
            </Card>
          </Section>

          <Section title="Gün gün">
            {report.days.length === 0 ? (
              <Body muted>Oyun henüz sayılmadı. Sayı yayımlanınca okurların oyunları burada görünür.</Body>
            ) : (
              <Card style={{ gap: 2 }}>
                {report.days.map((day) => (
                  <KeyValue key={day.day} label={formatDate(day.day)} value={`${number(day.plays)} oynanış · ${number(day.finished)} son`} />
                ))}
              </Card>
            )}
          </Section>
        </>
      )}
    </ViewScreen>
  );
}

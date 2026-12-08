/** Signed-in devices: end one, or every other one. The reader app's sessions are listed too. */
import { Text } from "react-native";
import { Stack } from "expo-router";
import { Card } from "@/components/ui";
import { ActionButton, ViewScreen, formatDate } from "@/components/kit";
import { useView } from "@/lib/team";
import { space, type } from "@/theme";

type Account = { sessions: { id: string; userAgent: string | null; ip: string | null; lastSeenAt: string; createdAt: string; current: boolean }[] };

function deviceOf(agent: string | null): string {
  if (!agent) return "Bilinmeyen cihaz";
  if (agent.startsWith("PostScript-Team/")) return `PostScript Team · ${/\((\w+)\)/.exec(agent)?.[1] ?? ""}`;
  if (agent.startsWith("PostScript-Mobile/")) return `PostScript okur uygulaması · ${/\((\w+)\)/.exec(agent)?.[1] ?? ""}`;
  if (/iPhone|iPad/.test(agent)) return "iOS tarayıcı";
  if (/Android/.test(agent)) return "Android tarayıcı";
  if (/Mac OS/.test(agent)) return "Mac tarayıcı";
  if (/Windows/.test(agent)) return "Windows tarayıcı";
  return "Tarayıcı";
}

export default function Sessions() {
  const query = useView<Account>("account");
  return (
    <>
      <Stack.Screen options={{ title: "Oturumlar" }} />
      <ViewScreen query={query}>
        {(data) => (
          <>
            {data.sessions.length > 1 ? (
              <ActionButton action="account.revokeOtherSessions" fields={{}} label="Diğer tüm oturumları kapat" confirm="Bu telefon dışındaki bütün oturumlar (okur uygulaması ve tarayıcılar dahil) kapanır." />
            ) : null}
            {data.sessions.map((row) => (
              <Card key={row.id} style={{ gap: space.xs }}>
                <Text style={type.heading}>{`${deviceOf(row.userAgent)}${row.current ? " · bu cihaz" : ""}`}</Text>
                <Text style={type.meta}>{`Son görülme ${formatDate(row.lastSeenAt, true)} · açıldı ${formatDate(row.createdAt)}`}</Text>
                {!row.current ? <ActionButton action="account.revokeSession" fields={{ sessionId: row.id }} label="Oturumu kapat" compact /> : null}
              </Card>
            ))}
          </>
        )}
      </ViewScreen>
    </>
  );
}

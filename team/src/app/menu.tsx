/**
 * Tüm işler: every module this account may open, as tiles, one section per
 * duty. The same module list as İşlerim (components/team/workspace).
 */
import { Stack } from "expo-router";
import { Bell, CircleHelp } from "lucide-react-native";
import { Page } from "@/components/ui";
import { Section } from "@/components/kit";
import { DUTY_LABEL, dutiesOf } from "@/components/team/contexts";
import { ModuleGrid, modulesOf, type Module } from "@/components/team/workspace";
import { useTeam } from "@/lib/session";

const SECTION: Record<string, string> = { admin: "Yönetim", editor: "Editörlük", writer: "Yazarlık", illustrator: "Tasarımcılık" };

const ACCOUNT: Module[] = [
  { key: "notifications", title: "Bildirimler", subtitle: "Gelen kutusu", path: "/notifications", icon: Bell, group: "Hesap" },
  { key: "guide", title: "Kullanım rehberi", subtitle: "Panel nasıl kullanılır", path: "/guide", icon: CircleHelp, group: "Hesap" },
];

export default function Menu() {
  const team = useTeam();
  return (
    <>
      <Stack.Screen options={{ title: "Tüm işler" }} />
      <Page>
        {dutiesOf(team).map((duty) => (
          <Section key={duty} title={SECTION[duty] ?? DUTY_LABEL[duty]}>
            <ModuleGrid modules={modulesOf(team, duty).flatMap((group) => group.modules)} />
          </Section>
        ))}
        <Section title="Hesap">
          <ModuleGrid modules={ACCOUNT} counts={{ notifications: team.counts.unreadNotifications }} />
        </Section>
      </Page>
    </>
  );
}


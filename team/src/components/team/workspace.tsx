/**
 * The modules of the team panel as data, grouped by duty, and the tile grid
 * that shows them. İşlerim and "Tüm işler" read the same list, so a module
 * added here appears in both. Visibility follows the server's capabilities;
 * the server still checks access when the screen loads.
 */
import type { ComponentType } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import {
  BarChart3,
  BookOpen,
  Brush,
  ClipboardCheck,
  Contact,
  FilePen,
  FilePlus2,
  FileSignature,
  Files,
  Image as ImageIcon,
  Lightbulb,
  Mail,
  Megaphone,
  MessagesSquare,
  NotebookPen,
  ScrollText,
  Settings,
  Shapes,
  Timer,
  UserPlus,
  Users,
  type LucideProps, BellRing } from "lucide-react-native";
import type { TeamMe } from "@/api/types";
import type { Duty } from "@/components/team/contexts";
import { colors, fonts, radius, shadow, space, type } from "@/theme";

export type Module = {
  key: string;
  title: string;
  subtitle: string;
  path: string;
  icon: ComponentType<LucideProps>;
  group: string;
  visible?: (team: TeamMe) => boolean;
};

const MODULES: Record<Duty, Module[]> = {
  admin: [
    { key: "issues", title: "Sayılar", subtitle: "Planlama, sayfalar, testler, yayın", path: "/admin/issues", icon: BookOpen, group: "Yayın" },
    { key: "publish", title: "Yayın kuyruğu", subtitle: "Onay bekleyen ve planlanan yazılar", path: "/editor/articles?status=ready_for_publishing", icon: ClipboardCheck, group: "Yayın" },
    { key: "announcements", title: "Duyurular", subtitle: "Ekibe duyuru yayınla", path: "/admin/announcements", icon: Megaphone, group: "Yayın" },
    { key: "push", title: "Bildirim gönder", subtitle: "Anlık ya da planlı bildirim", path: "/admin/notifications", icon: BellRing, group: "Yayın" },
    { key: "users", title: "Kullanıcılar", subtitle: "Roller, terfi, yasaklama", path: "/admin/users", icon: Users, group: "Ekip" },
    { key: "applications", title: "Başvurular", subtitle: "Yazar başvurularını karara bağla", path: "/admin/applications", icon: UserPlus, group: "Ekip" },
    { key: "categories", title: "Yazı alanları", subtitle: "Kategoriler ve editörleri", path: "/admin/categories", icon: Shapes, group: "Ekip" },
    { key: "agreements", title: "Sözleşmeler", subtitle: "Şablonlar, belgeler, ruhsatlar", path: "/admin/agreements", icon: FileSignature, group: "Belgeler" },
    { key: "awaiting", title: "İmza bekleyenler", subtitle: "Yüklenen imzalı kopyaları doğrula", path: "/admin/awaiting-uploads", icon: Files, group: "Belgeler" },
    { key: "illustrations", title: "Çizimler", subtitle: "Tasarımcı çizimleri ve ruhsatları", path: "/admin/illustrations", icon: Brush, group: "Belgeler" },
    { key: "community", title: "Topluluk", subtitle: "Bildirimler ve moderasyon", path: "/admin/community", icon: MessagesSquare, group: "Site" },
    { key: "stats", title: "İstatistikler", subtitle: "Görüntülenme, oyun", path: "/admin/stats", icon: BarChart3, group: "Site" },
    { key: "audit", title: "Denetim kaydı", subtitle: "Kim neyi ne zaman yaptı", path: "/admin/audit", icon: ScrollText, group: "Site" },
    { key: "settings", title: "Site ayarları", subtitle: "Yayıncı bilgileri ve KVKK", path: "/admin/settings", icon: Settings, group: "Site" },
  ],
  editor: [
    { key: "articles", title: "Yazılar", subtitle: "İnceleme kuyrukları ve filtreler", path: "/editor/articles", icon: FilePen, group: "İnceleme" },
    { key: "topics", title: "Konu önerileri", subtitle: "Önerileri karara bağla", path: "/editor/topics", icon: Lightbulb, group: "İnceleme", visible: (t) => t.can.reviewTopics },
    { key: "media", title: "Medya", subtitle: "Görseller ve lisansları", path: "/editor/media", icon: ImageIcon, group: "İnceleme" },
    { key: "team", title: "Ekip iletişimi", subtitle: "Ara, WhatsApp'tan yaz", path: "/editor/team", icon: Contact, group: "Ekip", visible: (t) => t.can.contactTeam },
    { key: "temporary", title: "Geçici alanlar", subtitle: "Süreli yazı alanları", path: "/editor/temporary-areas", icon: Timer, group: "Ekip", visible: (t) => t.can.manageTemporaryAreas },
    { key: "mail", title: "E-posta kuyruğu", subtitle: "Gönderilen ve bekleyen e-postalar", path: "/editor/mail", icon: Mail, group: "Ekip", visible: (t) => t.can.manageMailQueue },
    // The main editor writes announcements too; admins already have the tile above (D-414)
    { key: "announcements", title: "Duyurular", subtitle: "Ekibe duyuru yayınla", path: "/admin/announcements", icon: Megaphone, group: "Ekip", visible: (t) => t.can.manageAnnouncements && !t.panels.admin },
  ],
  writer: [
    { key: "new", title: "Yeni yazı", subtitle: "Taslak başlat", path: "/writer/new-article", icon: FilePlus2, group: "Yazarlık" },
    { key: "articles", title: "Yazılarım", subtitle: "Tüm sayılardaki yazılar", path: "/writer/articles", icon: NotebookPen, group: "Yazarlık" },
    { key: "topics", title: "Konular", subtitle: "Sayılar ve konu önerileri", path: "/writer/topics", icon: Lightbulb, group: "Yazarlık", visible: (t) => t.can.proposeTopics },
    { key: "agreement", title: "Sözleşmem", subtitle: "Sözleşme ve belgeler", path: "/writer/agreement", icon: FileSignature, group: "Yazarlık", visible: (t) => t.can.signsContract },
  ],
  illustrator: [
    { key: "drawings", title: "Çizimlerim", subtitle: "Yükle, ruhsatını onayla", path: "/cizer/drawings", icon: Brush, group: "Tasarımcılık" },
    { key: "contract", title: "Sözleşmem", subtitle: "Sözleşme ve belgeler", path: "/cizer", icon: FileSignature, group: "Tasarımcılık" },
  ],
};

/** The modules of one duty this account may open, in groups, in order. */
export function modulesOf(team: TeamMe, duty: Duty): { group: string; modules: Module[] }[] {
  const groups: { group: string; modules: Module[] }[] = [];
  for (const module of MODULES[duty]) {
    if (module.visible && !module.visible(team)) continue;
    let bucket = groups.find((entry) => entry.group === module.group);
    if (!bucket) groups.push((bucket = { group: module.group, modules: [] }));
    bucket.modules.push(module);
  }
  return groups;
}

/** Two tiles per row: icon, name, one line, and a count when something waits. */
export function ModuleGrid({ modules, counts = {} }: { modules: Module[]; counts?: Record<string, number> }) {
  return (
    <View style={styles.grid}>
      {modules.map((module) => {
        const Icon = module.icon;
        const count = counts[module.key] ?? 0;
        return (
          <Pressable
            key={module.key}
            accessibilityRole="button"
            accessibilityLabel={count > 0 ? `${module.title}, ${count} bekleyen` : module.title}
            onPress={() => router.push(module.path as never)}
            style={({ pressed }) => [styles.tile, pressed && { opacity: 0.75 }]}
          >
            <View style={styles.tileTop}>
              <View style={styles.iconWrap}>
                <Icon color={colors.wine} size={22} />
              </View>
              {count > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{count > 99 ? "99+" : count}</Text>
                </View>
              ) : null}
            </View>
            <Text style={type.heading} numberOfLines={1}>
              {module.title}
            </Text>
            <Text style={type.meta} numberOfLines={2}>
              {module.subtitle}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A row of big numbers for what is waiting; each opens its list. */
export function PendingStrip({ items }: { items: { key: string; label: string; count: number; onPress: () => void }[] }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.strip}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          accessibilityRole="button"
          accessibilityLabel={`${item.label}: ${item.count}`}
          onPress={item.onPress}
          style={({ pressed }) => [styles.stat, item.count > 0 && styles.statHot, pressed && { opacity: 0.75 }]}
        >
          <Text style={[styles.statNumber, item.count > 0 && { color: colors.onAccent }]}>{item.count}</Text>
          <Text style={[type.meta, item.count > 0 && { color: colors.onAccent }]} numberOfLines={2}>
            {item.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: {
    flexBasis: "47%",
    flexGrow: 1,
    minHeight: 112,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: space.md,
    gap: 4,
    ...shadow,
  },
  tileTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: space.xs },
  iconWrap: { width: 38, height: 38, borderRadius: radius.md, backgroundColor: colors.page, alignItems: "center", justifyContent: "center" },
  badge: { minWidth: 24, height: 24, borderRadius: radius.pill, backgroundColor: colors.wine, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" },
  badgeText: { color: colors.onAccent, fontFamily: fonts.bodyBold, fontSize: 12 },
  strip: { flexDirection: "row", gap: space.sm },
  stat: {
    flex: 1,
    minHeight: 84,
    borderRadius: radius.lg,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    padding: space.md,
    gap: 2,
    justifyContent: "space-between",
  },
  statHot: { backgroundColor: colors.wine, borderColor: colors.wine },
  statNumber: { fontFamily: fonts.displayBold, fontSize: 26, lineHeight: 30, color: colors.ink },
});

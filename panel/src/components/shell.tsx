/**
 * The sidebar of each area, defined once.
 *
 * The panels are for running the magazine and nothing else (D-165): no link
 * here leads to the magazine, the community or the account page. Those live in
 * the site frame, and the site's PANEL button is the one way back in.
 *
 * The admin sidebar is grouped into logical sections (general, management,
 * content, legal, quick links). The actual sidebar UI lives in `sidebar.tsx`
 * (a client component, so it can highlight the current page and manage the
 * mobile drawer); `PanelShell` here stays a server component.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { StatusBadge } from "./ui";
import { panelRoleBadges } from "@/lib/auth/rbac";
import { PanelSidebar } from "./sidebar";
import { House } from "lucide-react";
import { BackButton } from "./back-button";
import { PanelModeSwitch } from "./panel-switch";
import { readCsrfToken } from "@/lib/csrf";
import type { SessionUser } from "@/lib/auth/session";
import { KvkkNotice } from "./kvkk-notice";
import { USER_SEGMENTS, USER_SEGMENT_META } from "@/lib/user-segments";
import { GUIDE_PATHS, helpTargets, type GuideKey } from "@/lib/panel-guides/help";
import { GuideHelpButton, GuideHelpProvider } from "./guide-help-button";
import { WhatsAppSupportButton } from "./whatsapp-support-button";

export type NavItem = {
  href: string;
  label: string;
  disabled?: boolean;
  /** An unread count shown beside the label; hidden when zero. */
  badge?: number;
  /** Sub-links listed under this item; each is highlighted only on its own page. */
  children?: NavItem[];
};

export type NavGroup = {
  /** Uppercase, gray section heading; omitted for single-section menus. */
  label?: string;
  icon?: ReactNode;
  items: NavItem[];
};

/** The admin sidebar, grouped by responsibility (module: sidebar rework). */
export const ADMIN_NAV: NavGroup[] = [
  {
    label: "Genel",
    items: [
      { href: "/admin", label: "Genel bakış" },
      // One usage guide per panel (D-384)
      { href: "/admin/rehber", label: "Kullanım rehberi" },
    ],
  },
  {
    label: "Yönetim & Kullanıcılar",
    items: [
      {
        href: "/admin/users",
        label: "Kullanıcılar",
        // One sub-link per kind of account (D-087)
        children: USER_SEGMENTS.map((segment) => ({
          href: USER_SEGMENT_META[segment].href,
          label: USER_SEGMENT_META[segment].navLabel,
        })),
      },
      { href: "/admin/categories", label: "Yazı alanları" },
      { href: "/admin/applications", label: "Yazar başvuruları" },
    ],
  },
  {
    label: "İçerik & Topluluk",
    items: [
      { href: "/admin/announcements", label: "Duyurular" },
      // Drawings the çizers send, for their licence forms (D-362, D-372)
      { href: "/admin/cizimler", label: "Çizimler" },
      // How often each issue was opened (D-344, D-383)
      { href: "/admin/views", label: "Sayı görüntülenmeleri" },
      { href: "/admin/oyun", label: "Oyun istatistikleri" },
      {
        href: "/admin/community",
        label: "Topluluk yönetimi",
        // The community management panel's parts (D-180)
        children: [
          { href: "/admin/community/reports", label: "Bildirimler" },
          // The magazine's anonymous box, for the gossip section (D-185)
          { href: "/admin/community/anon", label: "Anonim kutu" },
          { href: "/admin/community/communities", label: "Topluluklar" },
          { href: "/admin/community/posts", label: "Gönderiler" },
          { href: "/admin/community/banned-words", label: "Yasaklı kelimeler" },
          { href: "/admin/community/comments", label: "Yorumlar ve sohbet" },
        ],
      },
    ],
  },
  {
    label: "Editör işleri",
    items: [
      { href: "/editor/articles", label: "Makaleler & yayın kuyruğu" },
      { href: "/editor/issues", label: "Sayılar" },
      { href: "/editor/topics", label: "Konu önerileri" },
      { href: "/editor/gecici-alan", label: "Geçici alan" },
      { href: "/editor/media", label: "Medya kütüphanesi" },
    ],
  },
  {
    label: "Yasal & Sistem",
    items: [
      { href: "/admin/agreements", label: "Sözleşme sürümleri" },
      { href: "/admin/agreements/imza", label: "İmzalı sözleşme arşivi" },
      { href: "/admin/audit", label: "Denetim kaydı" },
      { href: "/admin/mail", label: "E-posta kuyruğu" },
      { href: "/admin/settings", label: "Sistem" },
    ],
  },
];

/**
 * The editor panel is deliberately narrow (D-059): an editor reviews the
 * articles that fall into their own areas and manages the media library.
 * Issue planning, announcements, work approvals and writer applications are
 * the admin's business and do not appear here.
 */
export function editorNav(reviewsTopics: boolean, contactsTeam = false, mainEditorTools = false, isMainEditor = false): NavGroup[] {
  return [
    {
      label: "Genel",
      items: [
        { href: "/editor", label: "Genel bakış" },
        // The main editor reads their own guide (D-384)
        { href: GUIDE_PATHS[isMainEditor ? "mainEditor" : "editor"], label: "Kullanım rehberi" },
      ],
    },
    {
      label: "İnceleme",
      items: [
        { href: "/editor/articles", label: "Kategoriye düşen yazılar" },
        // Topic decisions are the main editor's (D-261)
        ...(reviewsTopics ? [{ href: "/editor/topics", label: "Konu önerileri" }] : []),
        { href: "/editor/media", label: "Medya kütüphanesi" },
        // Every editor reads them; only the main editor and the admins write them (D-414)
        { href: "/editor/announcements", label: "Duyurular" },
      ],
    },
    // The team's phone numbers are the main editor's too (D-267)
    ...(contactsTeam
      ? [{ label: "Ekip", items: [{ href: "/editor/team", label: "Ekip iletişimi" }] }]
      : []),
    // Temporary areas and the outbox are the main editor's as well (D-330)
    ...(mainEditorTools
      ? [
          {
            label: "Ana editör",
            items: [
              { href: "/editor/gecici-alan", label: "Geçici alan" },
              { href: "/editor/mail", label: "E-posta kuyruğu" },
            ],
          },
        ]
      : []),
  ];
}

/** `locked` only greys the links out; each page checks the rule itself. */
export function writerNav(locked: boolean, signsContract = true, draws = false): NavGroup[] {
  return [
    {
      label: "Yazar",
      items: [
        { href: "/writer", label: "Genel bakış" },
        { href: "/writer/announcements", label: "Duyurular" },
        { href: "/writer/topics", label: "Sayılar ve konular", disabled: locked },
        // The admins sign no contract (D-305)
        ...(signsContract ? [{ href: "/writer/agreement", label: "Sözleşmem" }] : []),
        { href: "/writer/articles", label: "Yazılarım", disabled: locked },
        // A writer who also draws sends drawings from the çizer panel (D-362, D-373)
        ...(draws ? [{ href: "/cizer/cizimler", label: "Çizimlerim" }] : []),
        { href: "/writer/profile", label: "Profil ve güvenlik" },
        // Never greyed out: a locked writer needs the guide most
        { href: "/writer/rehber", label: "Kullanım rehberi" },
      ],
    },
  ];
}

/** The illustrator panel: the contract and the documents (D-288), and the drawings (D-362). */
export function illustratorNav(): NavGroup[] {
  return [
    {
      label: "Tasarımcı",
      items: [
        { href: "/cizer", label: "Sözleşmem ve belgelerim" },
        { href: "/cizer/cizimler", label: "Çizimlerim" },
        { href: "/account", label: "Hesabım" },
        { href: "/cizer/rehber", label: "Kullanım rehberi" },
      ],
    },
  ];
}

/**
 * The frame every panel page sits in: the responsive sidebar, a header naming
 * the signed-in user and their role, and the content column. The sidebar is
 * sticky on desktop and a hamburger drawer on mobile.
 */
export async function PanelShell({
  user,
  area,
  groups,
  guide,
  children,
}: {
  user: SessionUser;
  area: string;
  groups: NavGroup[];
  /** The guide whose sections the header's help button opens (D-384). */
  guide: GuideKey;
  children: ReactNode;
}) {
  // The sign-out form is a mutation like any other, so it carries the same
  // double-submit token (D-072). Read here rather than at every call site.
  const csrfToken = (await readCsrfToken()) ?? "";
  // The admins are the ones the WhatsApp line reaches (D-385)
  const showSupport = user.role !== "admin";

  return (
    <GuideHelpProvider value={{ targets: helpTargets(guide), guidePath: GUIDE_PATHS[guide] }}>
      <div className="min-h-screen lg:flex">
        <PanelSidebar user={user} area={area} groups={groups} csrfToken={csrfToken} />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper px-6 py-3 pl-14 lg:pl-6">
            <div className="flex items-center gap-3">
              <span className="hidden font-serif text-sm tracking-[0.2em] text-accent uppercase sm:block">
                {area}
              </span>
              <BackButton />
              <GuideHelpButton />
              {/* The sidebar wordmark also leads home, but few people read a logo as a button */}
              <Link
                href="/"
                className="inline-flex min-h-10 items-center gap-1 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs text-muted transition-colors hover:bg-paper hover:text-ink sm:min-h-0"
                title="Derginin ana sayfasına git"
              >
                <House className="size-3.5" />
                Ana sayfa
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 text-sm">
              <PanelModeSwitch user={user} />
              {/* Only a name: the account page is the site's, not the panel's (D-165) */}
              <span className="font-medium">{user.displayName}</span>
              {/* Hybrid and main editor tags come from one rule (D-060, D-312) */}
              {panelRoleBadges(user).map((badge) => (
                <StatusBadge key={badge} status={badge} />
              ))}
              {user.role !== "editor" && user.writerStatus && <StatusBadge status={user.writerStatus} />}
            </div>
          </header>

          <KvkkNotice user={user} csrfToken={csrfToken} />

          {/* Room under the last form for the floating WhatsApp button */}
          <main className={cn("flex-1 px-6 py-8", showSupport && "pb-24")}>
            <div className={cn("mx-auto", user.role === "admin" ? "max-w-6xl" : "max-w-5xl")}>
              {children}
            </div>
          </main>

          <footer className="border-t border-line px-6 py-4 text-center text-xs text-muted">
            {/* The statutory pages stay reachable from inside the panel too (D-084) */}
            <nav
              className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1"
              aria-label="Yasal sayfalar"
            >
              <Link href="/kunye" className="inline-block py-2 hover:text-ink sm:py-0">
                Künye
              </Link>
              <Link href="/kullanim-sartlari" className="inline-block py-2 hover:text-ink sm:py-0">
                Kullanım şartları
              </Link>
              <Link href="/kvkk" className="inline-block py-2 hover:text-ink sm:py-0">
                KVKK aydınlatma metni
              </Link>
            </nav>
            <span>
              Designed by{" "}
              <a
              href="https://www.elifyarencekic.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-ink"
            >
                Elif Yaren Çekiç
              </a>{" "}
              &amp; Tuanna Demir
            </span>
          </footer>
        </div>
        {showSupport && <WhatsAppSupportButton />}
      </div>
    </GuideHelpProvider>
  );
}
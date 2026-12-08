/**
 * Sayı sayfaları (D-234, D-240, D-247, D-274). The web draws the clickable
 * areas and the interaction blocks on the page picture with a mouse; a phone
 * screen is too small for that canvas, so here the page list, its order and
 * meta, the design import and the template pages are full forms, while blocks
 * and areas are edited as the JSON the panel stores. The panel validates both
 * against its schemas, so a wrong shape is refused there, not saved.
 */
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { Image } from "expo-image";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { Body, Button, Card, Checkbox, Notice, TextField } from "@/components/ui";
import { ActionButton, ActionFeedback, Choice, Expander, Section, StatusBadge, ViewScreen, formatDate, messageOf } from "@/components/kit";
import { useTeamAction, useView } from "@/lib/team";
import { api, bearerHeaders } from "@/api/client";
import { API_BASE } from "@/lib/config";
import { appendFile, formatSize, pickFile, type PickedFile } from "@/lib/files";
import { colors, radius, space, type } from "@/theme";

const MONO = Platform.select({ ios: "Menlo", default: "monospace" });

type Hotspot = {
  id: string;
  kind: string;
  name: string | null;
  ariaLabel: string | null;
  showMarker: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  url: string | null;
  openInNewTab: boolean;
  targetPageId: string | null;
  infoTitle: string | null;
  infoBody: string | null;
  infoImageUrl: string | null;
  quizId: string | null;
  ready: boolean;
};

type Page = {
  id: string;
  position: number;
  template: string;
  tocTitle: string | null;
  inContents: boolean;
  heading: string | null;
  standfirst: string | null;
  byline: string | null;
  body: string | null;
  caption: string | null;
  section: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  imageWidth: number | null;
  imageHeight: number | null;
  label: string | null;
  transcript: string | null;
  blocks: unknown[];
  hotspots: Hotspot[];
  article: { id: string; title: string; status: string } | null;
};

type PagesData = {
  issue: { id: string; number: number; title: string; status: string; adminOnly: boolean };
  canImportDesign: boolean;
  hasDesignPages: boolean;
  snapshot: { snapshotId: string; count: number; at: string } | null;
  pages: Page[];
  media: { id: string; altText: string | null; storageKey: string; mime: string }[];
  articles: { id: string; title: string; status: string; category: string | null }[];
  areas: { id: string; name: string }[];
};

/** What an uploaded picture is in the issue (pageMetaSchema). */
const ROLES = [
  { value: "full_bleed", label: "Sayfa" },
  { value: "cover", label: "Kapak" },
  { value: "back_cover", label: "Arka kapak" },
];

/** The template layouts, as panel/src/lib/issue-templates.ts lists them. */
const TEMPLATES = [
  { value: "cover", label: "Kapak" },
  { value: "masthead", label: "Künye" },
  { value: "editorial", label: "Editörden" },
  { value: "contents", label: "İçindekiler" },
  { value: "theme_opening", label: "Tema açılışı" },
  { value: "section_opening", label: "Bölüm açılışı" },
  { value: "article_opening", label: "Yazı açılışı" },
  { value: "article_continued", label: "Yazı devamı" },
  { value: "visual_article", label: "Görsel ağırlıklı yazı" },
  { value: "collage_opening", label: "Kolajlı açılış" },
  { value: "full_bleed", label: "Tam sayfa görsel" },
  { value: "picks", label: "Sayının seçkisi" },
  { value: "playlist", label: "Çalma listesi" },
  { value: "interactive", label: "Etkileşimli alan" },
  { value: "ps_closing", label: "P.S. kapanışı" },
  { value: "back_cover", label: "Arka kapak" },
];

const templateLabel = (id: string) => TEMPLATES.find((entry) => entry.value === id)?.label ?? id;

function pageTitle(page: Page, index: number): string {
  if (page.imageUrl === null) return `${index + 1}. ${templateLabel(page.template)}${page.tocTitle || page.heading ? ` · ${page.tocTitle ?? page.heading}` : ""}`;
  return `${index + 1}. ${page.label ?? ROLES.find((role) => role.value === page.template)?.label ?? "Sayfa"}`;
}

export default function IssuePagesScreen() {
  const params = useLocalSearchParams<{ issueId?: string }>();
  const query = useView<PagesData>("admin.issuePages", { issueId: params.issueId }, { enabled: !!params.issueId });
  if (!params.issueId) {
    return (
      <>
        <Stack.Screen options={{ title: "Sayfalar" }} />
        <Notice tone="warning">Sayı seçilmedi.</Notice>
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: "Sayfalar" }} />
      <ViewScreen query={query}>{(data) => <PagesBody data={data} />}</ViewScreen>
    </>
  );
}

function PagesBody({ data }: { data: PagesData }) {
  const { issue, pages } = data;
  const templatePages = pages.filter((page) => page.imageUrl === null);
  const pageKey = pages.map((page) => page.id).join(",");
  return (
    <>
      <Stack.Screen options={{ title: `Sayı ${issue.number} · sayfalar` }} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm }}>
        <StatusBadge status={issue.status} />
        <Text style={type.small}>{`${issue.title} · ${pages.length} sayfa`}</Text>
      </View>
      {issue.adminOnly ? (
        <Notice tone="warning" title="Yalnızca iki admin — örnek sayı">
          Bu sayı geliştirme/örnek sayıdır. Okuyucusu, sayfaları, görselleri ve testleri yalnızca yönetici hesaplarına açıktır; editörler, yazarlar ve üyeler göremez.
        </Notice>
      ) : null}
      <Body muted>Tasarlanmış sayfa görsellerini yükleyin, sıralayın ve bilgilerini düzenleyin. Bu ekran sayının durumunu değiştirmez.</Body>
      <Pressable accessibilityRole="link" onPress={() => router.push(`/admin/issue-quizzes?issueId=${issue.id}`)}>
        <Text style={[type.body, { color: colors.wine, textDecorationLine: "underline" }]}>Bu sayının testleri</Text>
      </Pressable>

      {data.canImportDesign ? (
        <Expander title="Tasarım sayfaları (koddan)">
          <Body muted>
            {`Kodda tanımlı tasarım sayfalarını bu sayıya aktarır. Sıra, içindekiler ve etkileşim alanları oradan gelir. Tekrar çalıştırmak yalnızca değişeni günceller; aynı görsel ikinci kez yüklenmez. ${
              issue.adminOnly
                ? "İlk aktarımda sayının önceki sayfaları yedeklenip çıkarılır."
                : "Bu sayı yayında: değişiklik okurlara hemen görünür, kodda olmayan tasarım sayfaları sayıdan çıkar. Tasarımdan gelmeyen bir sayfa varsa aktarım hiçbir şey yazmadan durur."
            }`}
          </Body>
          <ActionButton
            action="pages.importIssueDesign"
            fields={{ issueId: issue.id }}
            label="Tasarım sayfalarını içe aktar / güncelle"
            variant="primary"
            confirm={issue.adminOnly ? "Tasarım sayfaları bu sayıya aktarılacak." : "Bu sayı yayında: değişiklik okurlara hemen görünür."}
          />
          {data.snapshot ? (
            <View style={{ gap: space.sm }}>
              <Body muted>{`${formatDate(data.snapshot.at, true)} aktarımında ${data.snapshot.count} önceki sayfa yedeklenip çıkarıldı. Geri almak onları görselleri ve alanlarıyla geri koyar, tasarım sayfalarını çıkarır.`}</Body>
              <ActionButton
                action="pages.restoreIssueDesign"
                fields={{ issueId: issue.id }}
                label="Önceki sayfalara geri dön"
                confirm="Önceki sayfalar geri konacak, tasarım sayfaları çıkarılacak."
              />
            </View>
          ) : null}
        </Expander>
      ) : null}

      {/* Once the real designs are in, the stand-in preview would only push them back (D-247) */}
      {issue.adminOnly && !data.hasDesignPages ? (
        <Expander title="Geçici önizleme">
          <Body muted>
            Tasarımcıların sayfaları gelene kadar okuyucuyu denemek için yedi geçici sayfa kurar. Metinler üç farklı kategoriden taslak yazıların kayıtlarından okunur; yazılar değişmez, yayımlanmaz. Tekrar çalıştırmak aynı sayfaları günceller. Her sayfa gerçek tasarım görseliyle değiştirilebilir.
          </Body>
          <ActionButton action="pages.buildIssuePreview" fields={{ issueId: issue.id }} label="Geçici önizlemeyi kur / güncelle" />
        </Expander>
      ) : null}

      <Expander title="Sayfa görseli yükle">
        <PageImageUpload issueId={issue.id} pageId={null} />
      </Expander>

      {pages.length > 1 ? <OrderEditor key={pageKey} issueId={issue.id} pages={pages} /> : null}

      <Section title="Sayfalar">
        {pages.length === 0 ? <Body muted>Bu sayıda henüz sayfa yok. Yukarıdan tasarlanmış sayfa görsellerini yükleyin ya da aşağıdan şablondan sayfa ekleyin.</Body> : null}
        {pages.map((page, index) => (
          <PageCard key={page.id} page={page} index={index} total={pages.length} issueId={issue.id} />
        ))}
      </Section>

      <Section title={`Şablon sayfaları (görselsiz yerleşim) — ${templatePages.length} sayfa`}>
        {templatePages.map((page) => (
          <Expander key={`${page.id}-${page.position}`} title={pageTitle(page, pages.indexOf(page))}>
            <TemplatePageForm issueId={issue.id} page={page} data={data} />
          </Expander>
        ))}
        <Expander title="Şablondan sayfa ekle">
          <TemplatePageForm issueId={issue.id} page={null} data={data} />
        </Expander>
      </Section>
    </>
  );
}

function PageCard({ page, index, total, issueId }: { page: Page; index: number; total: number; issueId: string }) {
  const unfinished = page.hotspots.filter((area) => !area.ready).length;
  const fields = { pageId: page.id, issueId };
  return (
    <Card style={{ gap: space.sm }}>
      <Text style={type.heading}>{pageTitle(page, index)}</Text>
      {page.imageUrl && mediaIdOf(page.imageUrl) ? (
        <Image
          source={{ uri: `${API_BASE}/team/files/issue-page/${page.id}/${mediaIdOf(page.imageUrl)}?w=720`, headers: bearerHeaders() }}
          style={{ width: "100%", height: 220, borderRadius: radius.sm, backgroundColor: colors.paper }}
          contentFit="contain"
          accessibilityLabel={page.imageAlt ?? "Sayfa görseli"}
        />
      ) : null}
      <Text style={type.meta}>
        {`${page.imageWidth ? `${page.imageWidth}×${page.imageHeight}` : "Görsel yok"}${page.hotspots.length > 0 ? ` · ${page.hotspots.length} etkileşim alanı` : " · alan yok"}${page.tocTitle ? ` · içindekiler: ${page.tocTitle}` : ""}`}
      </Text>
      {page.article ? <Text style={type.small}>{`Bağlı yazı: ${page.article.title}`}</Text> : null}
      {unfinished > 0 ? <Notice tone="warning">{`${unfinished} alanın hedefi eksik; okura gösterilmiyor.`}</Notice> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {index > 0 ? <ActionButton action="pages.moveIssuePage" fields={{ ...fields, direction: "up" }} label="↑ Yukarı" compact /> : null}
        {index < total - 1 ? <ActionButton action="pages.moveIssuePage" fields={{ ...fields, direction: "down" }} label="↓ Aşağı" compact /> : null}
        <ActionButton action="pages.duplicateIssuePage" fields={fields} label="Çoğalt" compact />
        <ActionButton
          action="pages.removeIssuePage"
          fields={fields}
          label="Kaldır"
          variant="danger"
          compact
          confirm={`${index + 1}. sayfa kaldırılsın mı? Üzerindeki etkileşim alanları da silinir.`}
        />
      </View>
      <Expander title="Sayfa bilgileri">
        <PageMetaForm issueId={issueId} page={page} />
      </Expander>
      {page.imageUrl !== null ? (
        <Expander title="Görseli değiştir">
          <PageImageUpload issueId={issueId} pageId={page.id} />
        </Expander>
      ) : null}
      {page.imageUrl !== null ? (
        <Expander title="Etkileşim alanları (JSON)">
          <HotspotsForm issueId={issueId} page={page} />
        </Expander>
      ) : null}
    </Card>
  );
}

/**
 * The page list's meta form. `inContents` is read as "1" by the panel, not
 * as a checkbox's "on", so this posts its own fields instead of ActionForm.
 */
function PageMetaForm({ issueId, page }: { issueId: string; page: Page }) {
  const save = useTeamAction("pages.updatePageMeta");
  const designed = page.imageUrl !== null;
  const [label, setLabel] = useState(page.label ?? "");
  const [template, setTemplate] = useState(ROLES.some((role) => role.value === page.template) ? page.template : "full_bleed");
  const [imageAlt, setImageAlt] = useState(page.imageAlt ?? "");
  const [tocTitle, setTocTitle] = useState(page.tocTitle ?? "");
  const [inContents, setInContents] = useState(page.inContents);
  const [transcript, setTranscript] = useState(page.transcript ?? "");
  return (
    <View style={{ gap: space.md }}>
      <TextField label="Sayfa etiketi" hint="Yalnızca panelde görünür." value={label} onChangeText={setLabel} counter={{ max: 120 }} />
      {/* A template page keeps its layout; only a designed picture is a page, a cover or a back cover */}
      {designed ? <Choice label="Bu sayfa ne?" options={ROLES} value={template} onChange={setTemplate} /> : null}
      <TextField label="Erişilebilir açıklama" hint="Ekran okuyucunun sayfa yerine okuyacağı cümle." value={imageAlt} onChangeText={setImageAlt} counter={{ max: 400 }} />
      <TextField label="İçindekiler başlığı" hint="Boş bırakılırsa içindekilerde görünmez." value={tocTitle} onChangeText={setTocTitle} counter={{ max: 200 }} />
      <Checkbox label="İçindekilerde göster" checked={inContents} onChange={setInContents} />
      <TextField
        label="Metin dökümü (isteğe bağlı)"
        hint="Sayfadaki yazıların düz metni. Sayfanın yüklenmesi buna bağlı değildir."
        value={transcript}
        onChangeText={setTranscript}
        multiline
        style={{ minHeight: 120, textAlignVertical: "top" }}
        counter={{ max: 20000 }}
      />
      <ActionFeedback error={save.error} message={save.message} />
      <Button
        label="Sayfa bilgilerini kaydet"
        loading={save.pending}
        onPress={() =>
          void save.run({
            issueId,
            pageId: page.id,
            label,
            imageAlt,
            tocTitle,
            transcript,
            inContents: inContents ? "1" : "",
            template: designed ? template : "",
          })
        }
      />
    </View>
  );
}

/** The panel builds a page picture's address from its page and media id; the files route needs the media id. */
function mediaIdOf(url: string | null): string | null {
  if (!url) return null;
  const match = /\/media\/([0-9a-f-]{36})/.exec(url);
  return match ? match[1]! : null;
}

/** Areas in the shape saveHotspots accepts (hotspotInputSchema), from what the view shows. */
function hotspotsJson(areas: Hotspot[]): string {
  return JSON.stringify(
    areas.map((area) => ({
      id: area.id,
      kind: area.kind,
      name: area.name,
      ariaLabel: area.ariaLabel,
      showMarker: area.showMarker,
      x: area.x,
      y: area.y,
      w: area.w,
      h: area.h,
      url: area.url,
      openInNewTab: area.openInNewTab,
      targetPageId: area.targetPageId,
      infoTitle: area.infoTitle,
      infoBody: area.infoBody,
      infoMediaId: mediaIdOf(area.infoImageUrl),
      quizId: area.quizId,
    })),
    null,
    2,
  );
}

function HotspotsForm({ issueId, page }: { issueId: string; page: Page }) {
  const save = useTeamAction("pages.saveHotspots");
  const [text, setText] = useState(() => hotspotsJson(page.hotspots));
  const [parseError, setParseError] = useState<string | null>(null);
  const lostImages = page.hotspots.some((area) => area.infoImageUrl && !mediaIdOf(area.infoImageUrl));
  return (
    <View style={{ gap: space.md }}>
      <Body muted>
        Alanlar sayfanın oranıyla (0–1) verilir: x, y sol üst köşe; w, h genişlik ve yükseklik. Kayıt tüm listeyi birlikte yazar; listeden çıkan alan silinir, id’siz alan yeni eklenir. Alanları görerek çizmek için web panelini kullanın.
      </Body>
      {lostImages ? <Notice tone="warning">Bazı alanların bilgi görseli bu ekrandan okunamadı; kaydederseniz o görseller alandan düşer.</Notice> : null}
      <TextField
        label="Alanlar"
        value={text}
        onChangeText={(next) => {
          setText(next);
          setParseError(null);
        }}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        style={{ minHeight: 220, textAlignVertical: "top", fontFamily: MONO }}
        error={parseError}
      />
      <ActionFeedback error={save.error} message={save.message} />
      <Button
        label="Etkileşim alanlarını kaydet"
        loading={save.pending}
        onPress={() => {
          try {
            const parsed: unknown = JSON.parse(text.trim() === "" ? "[]" : text);
            if (!Array.isArray(parsed)) throw new Error();
          } catch {
            return setParseError("Geçerli bir JSON dizisi değil.");
          }
          void save.run({ issueId, pageId: page.id, areas: text });
        }}
      />
    </View>
  );
}

/**
 * A template page (D-234): every field of the layout, and the interaction
 * blocks as JSON. The web edits blocks with its own block editor and sends
 * the same JSON array; the panel validates it with issuePageBlocksSchema.
 */
function TemplatePageForm({ issueId, page, data }: { issueId: string; page: Page | null; data: PagesData }) {
  const save = useTeamAction(page ? "pages.updateIssuePage" : "pages.addIssuePage");
  const initial = {
    template: page?.template ?? "article_opening",
    tocTitle: page?.tocTitle ?? "",
    inContents: page?.inContents ?? true,
    section: page?.section ?? "",
    heading: page?.heading ?? "",
    standfirst: page?.standfirst ?? "",
    byline: page?.byline ?? "",
    articleId: page?.article?.id ?? "",
    body: page?.body ?? "",
    imageMediaId: "",
    caption: page?.caption ?? "",
    blocks: JSON.stringify(page?.blocks ?? [], null, 2),
  };
  const [values, setValues] = useState(initial);
  const [blocksError, setBlocksError] = useState<string | null>(null);
  const set = <K extends keyof typeof initial>(key: K, value: (typeof initial)[K]) => setValues((current) => ({ ...current, [key]: value }));

  const sections = [{ value: "", label: "Bölüm yok" }, ...data.areas.map((area) => ({ value: area.name, label: area.name }))];
  const articles = [{ value: "", label: "Bağlı yazı yok" }, ...data.articles.map((article) => ({ value: article.id, label: `${article.title} · ${article.status}` }))];
  const images = [
    { value: "", label: "Görsel yok" },
    ...data.media.map((item) => ({ value: item.id, label: item.altText?.trim() || item.storageKey.split("/").pop() || item.id.slice(0, 8) })),
  ];

  const submit = async () => {
    try {
      const parsed: unknown = JSON.parse(values.blocks.trim() === "" ? "[]" : values.blocks);
      if (!Array.isArray(parsed)) throw new Error();
    } catch {
      return setBlocksError("Geçerli bir JSON dizisi değil.");
    }
    const { inContents, ...rest } = values;
    const done = await save.run({ ...rest, inContents: inContents ? "1" : "", issueId, ...(page ? { pageId: page.id } : {}) });
    if (done && !page) setValues(initial);
  };

  return (
    <View style={{ gap: space.md }}>
      <Choice label="Şablon" options={TEMPLATES} value={values.template} onChange={(next) => set("template", next)} />
      <TextField label="İçindekiler başlığı" hint="Boş bırakılırsa sayfanın başlığı kullanılır." value={values.tocTitle} onChangeText={(next) => set("tocTitle", next)} counter={{ max: 200 }} />
      <Checkbox label="İçindekilerde göster" checked={values.inContents} onChange={(next) => set("inContents", next)} />
      <Choice label="Bölüm" options={sections} value={values.section} onChange={(next) => set("section", next)} />
      <TextField label="Başlık" value={values.heading} onChangeText={(next) => set("heading", next)} counter={{ max: 300 }} />
      <TextField label="Spot" value={values.standfirst} onChangeText={(next) => set("standfirst", next)} multiline counter={{ max: 600 }} />
      <TextField label="İmza" value={values.byline} onChangeText={(next) => set("byline", next)} counter={{ max: 200 }} />
      <Choice label="Bağlı yazı" options={articles} value={values.articleId} onChange={(next) => set("articleId", next)} />
      <Text style={type.small}>Yazının metnini ve durumunu değiştirmez; sayfa yalnızca ona bağlanır.</Text>
      <TextField label="Metin" hint="Markdown yazabilirsiniz." value={values.body} onChangeText={(next) => set("body", next)} multiline style={{ minHeight: 160, textAlignVertical: "top" }} counter={{ max: 20000 }} />
      <Choice label="Görsel" options={images} value={values.imageMediaId} onChange={(next) => set("imageMediaId", next)} />
      <TextField label="Görsel açıklaması" value={values.caption} onChangeText={(next) => set("caption", next)} counter={{ max: 400 }} />
      <TextField
        label="Etkileşim blokları (JSON)"
        hint="Alıntı, kenar notu, galeri, ilgili yazı, bağlantı ve test blokları; web panelindeki blok düzenleyicinin kaydettiği dizi."
        value={values.blocks}
        onChangeText={(next) => {
          set("blocks", next);
          setBlocksError(null);
        }}
        multiline
        autoCapitalize="none"
        autoCorrect={false}
        style={{ minHeight: 160, textAlignVertical: "top", fontFamily: MONO }}
        error={blocksError}
      />
      <ActionFeedback error={save.error} message={save.message} />
      <Button label={page ? "Kaydet" : "Sayfayı ekle"} loading={save.pending} onPress={() => void submit()} />
    </View>
  );
}

/** The whole order at once (reorderIssuePages); the arrows on each card move one page right away. */
function OrderEditor({ issueId, pages }: { issueId: string; pages: Page[] }) {
  const save = useTeamAction("pages.reorderIssuePages");
  const [order, setOrder] = useState(pages.map((page) => page.id));
  const byId = new Map(pages.map((page) => [page.id, page]));
  const changed = order.join(",") !== pages.map((page) => page.id).join(",");
  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length) return;
    const next = [...order];
    next.splice(to, 0, ...next.splice(from, 1));
    setOrder(next);
  };
  return (
    <Expander title="Toplu sıralama">
      <Body muted>Sayfaları burada istediğiniz sıraya getirip tek seferde kaydedin. Kaydedilene kadar sayının sırası değişmez.</Body>
      {order.map((id, index) => {
        const page = byId.get(id);
        if (!page) return null;
        return (
          <View key={id} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
            <Text style={[type.body, { flex: 1 }]} numberOfLines={1}>
              {pageTitle(page, index)}
            </Text>
            <OrderButton label="↑" accessibilityLabel="Yukarı taşı" disabled={index === 0} onPress={() => move(index, index - 1)} />
            <OrderButton label="↓" accessibilityLabel="Aşağı taşı" disabled={index === order.length - 1} onPress={() => move(index, index + 1)} />
          </View>
        );
      })}
      {changed ? <Notice tone="warning">Sıralama değişti; kaydedilmedi.</Notice> : null}
      <ActionFeedback error={save.error} message={save.message} />
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <Button label="Sıralamayı kaydet" style={{ flex: 1 }} loading={save.pending} disabled={!changed} onPress={() => void save.run({ issueId, order: order.join(",") })} />
        <Button label="Geri al" variant="secondary" style={{ flex: 1 }} disabled={!changed} onPress={() => setOrder(pages.map((page) => page.id))} />
      </View>
    </Expander>
  );
}

function OrderButton({ label, accessibilityLabel, disabled, onPress }: { label: string; accessibilityLabel: string; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={6}
      style={{ minWidth: 40, minHeight: 36, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: radius.sm, opacity: disabled ? 0.3 : 1 }}
    >
      <Text style={type.heading}>{label}</Text>
    </Pressable>
  );
}

const MAX_PAGE_IMAGE_MB = 4.5;

/**
 * A delivered page picture, through the panel's own upload route (D-240,
 * D-410): a new page at the end, or a new picture for an existing page with
 * its areas kept.
 */
function PageImageUpload({ issueId, pageId }: { issueId: string; pageId: string | null }) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<PickedFile | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "success" | "warning" | "danger"; text: string } | null>(null);

  const send = async () => {
    if (!file) return;
    setBusy(true);
    setNote(null);
    const form = new FormData();
    appendFile(form, "file", file);
    if (pageId) form.append("pageId", pageId);
    else if (label.trim() !== "") form.append("label", label.trim());
    try {
      const result = await api<{ aspectChanged?: boolean }>(`/team/issue-pages/${issueId}`, { method: "POST", form });
      setNote(
        pageId
          ? result?.aspectChanged
            ? { tone: "warning", text: "Yeni görselin oranı farklı. Etkileşim alanlarını yeniden kontrol edin." }
            : { tone: "success", text: "Görsel değiştirildi. Alanlar korundu." }
          : { tone: "success", text: "Sayfa eklendi." },
      );
      setFile(null);
      setLabel("");
      await queryClient.invalidateQueries({ queryKey: ["view"] });
    } catch (error) {
      setNote({ tone: "danger", text: messageOf(error) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space.sm }}>
      <Body muted>{`PNG, JPEG ya da WebP, en fazla ${MAX_PAGE_IMAGE_MB} MB.${pageId ? " Üzerindeki etkileşim alanları korunur." : " Sayfa sayının sonuna eklenir."}`}</Body>
      <Button
        label={file ? "Başka görsel seç" : "Görsel seç"}
        variant="secondary"
        onPress={async () => {
          setNote(null);
          const picked = await pickFile({ types: ["image/png", "image/jpeg", "image/webp"], maxMb: MAX_PAGE_IMAGE_MB });
          if (picked && "error" in picked) setNote({ tone: "danger", text: picked.error });
          else if (picked) setFile(picked);
        }}
      />
      {file ? <Text style={type.small}>{`${file.name} · ${formatSize(file.size)}`}</Text> : null}
      {!pageId ? <TextField label="Sayfa etiketi (isteğe bağlı)" hint="Yalnızca panelde görünür." value={label} onChangeText={setLabel} counter={{ max: 120 }} /> : null}
      {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}
      <Button label={pageId ? "Görseli değiştir" : "Yükle"} loading={busy} disabled={!file} onPress={() => void send()} />
    </View>
  );
}

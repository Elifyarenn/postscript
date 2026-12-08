# postscript — Yönetim Paneli

Kâr amacı gütmeyen bir e-derginin yazı işleri paneli: kullanıcı ve rol yönetimi,
yazar sözleşmesi onayı, eser bazlı kullanım ruhsatı (Eser Onayı), makale durum
makinesi, sayı planlama ve ön yüz için salt okunur bir public API.

Ürün tanımı `dergi-panel-agent-prompt.md`, sözleşme akışı
`doc/sozlesme-render-agent-prompt.md` dosyalarındadır. Spesifikasyonda karara
bağlanmamış her konu, gerekçesiyle birlikte [`DECISIONS.md`](./DECISIONS.md)
içinde kayıtlıdır.

---

## İçindekiler

- [Hızlı başlangıç](#hızlı-başlangıç)
- [Docker olmadan geliştirme](#docker-olmadan-geliştirme)
- [Komutlar](#komutlar)
- [Ortam değişkenleri](#ortam-değişkenleri)
- [Rol modeli](#rol-modeli)
- [Mimari](#mimari)
- [Zamanlanmış işler](#zamanlanmış-işler)
- [Yedekleme ve geri yükleme](#yedekleme-ve-geri-yükleme)
- [Yayına alma](#yayına-alma-vercel--neon)
- [Test](#test)

---

## Hızlı başlangıç

Gerekenler: Node.js 24+, pnpm 12+, Docker.

```bash
cd panel
cp .env.example .env

# SESSION_SECRET üretin ve .env içine yazın
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

pnpm install
docker compose up -d          # PostgreSQL + MinIO + Mailpit
pnpm db:migrate
pnpm seed                     # ilk admin (varsayılan: demo kullanıcı yok)
pnpm dev                      # http://localhost:3001
```

`pnpm seed` varsayılan olarak yalnızca ilk admini, KVKK metnini, yayınlanmış
çerçeve sözleşmeyi ve yayıncı bilgilerini oluşturur. Geliştirme/e2e için demo
hesapları isterseniz `SEED_DEMO_USERS=1` ile çalıştırın:

```bash
SEED_DEMO_USERS=1 pnpm seed
```

`SEED_DEMO_USERS=1` ile oluşan hesaplar:

| Rol | E-posta | Şifre |
|---|---|---|
| admin | `.env` içindeki `SEED_ADMIN_EMAIL` | `.env` içindeki `SEED_ADMIN_PASSWORD` |
| editor | `editor@postscript.local` | `Editor!Parola2026` |
| writer | `yazar@postscript.local` | `Yazar!Parola2026` |
| user | `okur@postscript.local` | `Okur!Parola2026` |
| user (başvuru) | `aday@postscript.local` | `Aday!Parola2026` |
| user (17 yaşında) | `genc@postscript.local` | `Genc!Parola2026` |

> Demo hesapları bilinen, depoda yazılı şifrelerle çalışır — üretimde yalnızca
> admin CLI ile oluşturulur (D-038).

> İki adımlı doğrulama (TOTP) **editör ve yönetici için zorunludur** (D-048):
> bu rollerdeki bir hesap 2FA kurmadan panele giremez — ilk girişte
> `/account?twoFactor=1` kurulum ekranı açılır. Kurulum sırasında tüm mevcut
> oturumlar iptal edilir ve yeniden girişte kimlik doğrulayıcı kodu istenir.
> E2E koşusu `SEED_TOTP_SECRET` ile 2FA'lı personel hesapları üretir; yerel
> geliştirmede 2FA, ilk girişte kurulur.
>
> Telefon kaybına karşı Hesabım sayfasından 10 tek kullanımlık **kurtarma kodu**
> oluşturulur (D-099). Kurtarma kodu girişte, 2FA'yı kapatırken ve yeni kod
> üretirken uygulama kodunun yerine geçer. Yeni set eskisini geçersiz kılar;
> girişte kullanılan her kod hesap sahibine e-postayla bildirilir.

Yardımcı adresler: Mailpit gelen kutusu `http://localhost:8025`, MinIO konsolu
`http://localhost:9001`.

İlk admin arayüzden yaratılamaz (§3 kural 6). Seed dışında CLI ile de
oluşturulabilir:

```bash
pnpm create-admin -- --email admin@example.com --name "Ad Soyad" --password "…"
pnpm create-admin -- --email mevcut@example.com --promote
```

---

## Docker olmadan geliştirme

Makinede Docker yoksa uygulama süreç içi bir PostgreSQL (PGlite), yerel diske
yazan bir depolama ve dosyaya yazan bir e-posta adapteriyle çalışır. Üretim için
değildir; sözleşme metinleri, PDF üretimi ve migration'lar aynı motorda
doğrulanır (bkz. D-002, D-003).

```bash
cd panel
cp .env.example .env

# .env içinde şu üç satırı değiştirin
#   DATABASE_URL=pglite://.pglite
#   S3_ENDPOINT=file://.storage
#   MAIL_TRANSPORT=file        (gönderilen postalar .mail/ altına JSON olarak düşer)

pnpm install
pnpm seed
pnpm dev
```

---

## Komutlar

| Komut | Ne yapar |
|---|---|
| `pnpm dev` | Geliştirme sunucusu (3001) |
| `pnpm build` / `pnpm start` | Üretim derlemesi ve sunucusu |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest (birim + entegrasyon) |
| `pnpm test:e2e` | Playwright (§13.2 senaryoları) |
| `pnpm db:generate` | Şemadan migration üretir |
| `pnpm db:migrate` | Bekleyen migration'ları uygular |
| `pnpm seed` | İlk admin ve örnek veri |
| `pnpm create-admin` | CLI ile admin oluşturur veya terfi ettirir |
| `pnpm publish-scheduled` | Zamanı gelen makaleleri yayınlar |
| `pnpm send-reminders` | Bekleyen devir formları için hatırlatma |
| `pnpm process-deletions` | 30 günü dolan hesap silme taleplerini işler |
| `pnpm purge-unverified` | E-posta doğrulanmadan 7 gün geçen hesapları anonimleştirir |
| `pnpm prune-community` | 1 yılı dolan trafik kayıtlarını, silinmiş gönderi/yorum/mesajları ve kapanmış bildirimleri siler (D-088, D-090) |

Migration'lar elle düzenlenmez: şema `src/db/schema.ts` içinde değiştirilir ve
`pnpm db:generate` çalıştırılır.

---

## Ortam değişkenleri

Tam liste `.env.example` içindedir. Kritik olanlar:

| Değişken | Açıklama |
|---|---|
| `APP_URL` | Panelin dış adresi. CSRF origin kontrolü ve e-posta bağlantıları bunu kullanır. |
| `DATABASE_URL` | `postgres://…` veya `pglite://<dizin>` |
| `SESSION_SECRET` | Oturum jetonu ve e-posta jetonu özetlerine karışan gizli değer (pepper). En az 16 karakter; 32 baytlık rastgele hex önerilir. **Değiştirilirse tüm oturumlar ve bekleyen doğrulama bağlantıları geçersiz olur.** |
| `SESSION_MAX_AGE_DAYS` / `SESSION_IDLE_DAYS` | Oturum ömrü (30) ve hareketsizlik sınırı (7) |
| `SMTP_*`, `MAIL_FROM` | E-posta gönderimi |
| `MAIL_TRANSPORT=file`, `MAIL_DIR` | SMTP yerine dosyaya yazar (yalnızca geliştirme) |
| `CRON_SECRET` | `/api/cron/daily` ve `/api/cron/mail` için Bearer anahtarı; en az 32 karakter, tanımsızsa iki uç da kapalıdır |
| `S3_*` | Nesne depolama (medya ve sözleşme PDF'leri). |
| `REVALIDATE_WEBHOOK_URL` / `_SECRET` | Yayın ve geri çekme sonrası ön yüz önbelleğini tazeler; gövde HMAC-SHA256 ile imzalanır (`x-postscript-signature`). |
| `PASSWORD_HIBP_CHECK=true` | Şifreleri HIBP k-anonymity ile de kontrol eder (varsayılan kapalı) |
| `EXPO_ACCESS_TOKEN` | Mobil push bildirimleri için Expo erişim anahtarı (D-406). Yalnızca üretim Expo'ya gönderir; tanımsızsa istekler anahtarsız gider. |
| `MOBILE_IOS_APP_IDS`, `MOBILE_ANDROID_PACKAGE`, `MOBILE_ANDROID_CERT_SHA256` | Universal/App Links dosyaları (`/.well-known/…`); tanımsızken 404 (D-406). |

Gizli değerler yalnızca ortam değişkenlerinden okunur; loglara şifre, jeton,
oturum kimliği veya kimlik belgesi yolu yazılmaz.

---

## Rol modeli

Roller sıralıdır: her rol bir öncekinin yetkilerini kapsar.

Her panelin kendi kullanım rehberi var: `/admin/rehber`, `/editor/rehber`
(kategori editörü), `/editor/rehber/ana-editor`, `/writer/rehber`,
`/cizer/rehber` (D-384). Panel sayfalarının üst çubuğundaki "Bu sayfanın
rehberi" düğmesi ilgili bölümü açar. Metin `src/lib/panel-guides/*`
içinde veri olarak durur; bir akışı değiştiren adım ilgili rehber bölümünü de
günceller.

| Rol | Kapsam |
|---|---|
| `user` | Kayıtlı okuyucu. Yönetim panellerine erişemez; dergiyi okur (`/magazine`), profilini ve oturumlarını yönetir. |
| `writer` | Duyurular, sözleşme onayı, Eser Onayları, kendine atanan makaleler (salt okunur), teslim takvimi. |
| `editor` | Tüm makaleler, sayı planlama, duyuru yayını, medya kütüphanesi, yazar atama. Sözleşme ve Eser Onayı PDF'lerini ve kullanıcı yönetimini **göremez**. |
| `admin` | Her şey. Rol değişikliği yalnızca admin yapar. |

Giriş tek kapıdır: herkes aynı formdan girer, panel yoktur diye ayrı bir adres
yoktur. Girişten sonra herkes derginin ana sayfasına (`/`) döner; sağ üstte
"GİRİŞ YAP / HEMEN KATIL" yerine "PROFİL" (`/account`) ve paneli olan hesap
için "PANEL" görünür: admin → `/admin`, editör → `/editor`, yazar →
`/writer`. Okuyucunun paneli yoktur; dergiyi `/magazine`'de okur (D-035,
D-086). İki adımlı doğrulaması kurulmamış editör ve admin, girişte doğrudan
kurulum ekranına gider (D-048).

Değişmez kurallar:

1. Yetki kontrolü her server action ve route handler'da sunucu tarafındadır.
   Menü gizlemek yetki değildir.
2. Kayıt endpoint'i `role` alanını kabul etmez; sunucu her zaman `user` atar.
3. Hiçbir rol değişikliği `role_changes` kaydı olmadan gerçekleşmez.
4. `writer` terfisi altı ön koşulu ister (aşağıda ayrıntılı). Eksik varsa terfi
   reddedilir ve eksikler yöneticiye tek tek gösterilir.
5. `writer_status = active` olmadan yazar panelinde yalnızca duyurular ve
   sözleşme sayfası açıktır.
6. İlk admin yalnızca seed veya CLI ile oluşturulur.
7. Editör ve yönetici için iki adımlı doğrulama zorunludur (D-048). Telefon
   kaybında tek kullanımlık kurtarma kodları kullanılır (D-099).
8. Kayıt iki adımlıdır (D-067): form verisi `pending_registrations`'a yazılır ve
   e-posta doğrulaması tamamlanmadan `users` kaydı oluşmaz — hesap, bağlantı
   tıklandığında doğrulanmış olarak doğar. İki adımlı akıştan önce oluşmuş
   doğrulanmamış hesaplar hiçbir sayfayı açamaz ve hiçbir mutasyonu çalıştıramaz
   (D-034); `purge-unverified` 7 gün sonra onları ve süresi dolan bekleyen
   kayıtları siler (D-066).
9. `audit_log` ve `role_changes` yalnızca eklenir; hem uygulama katmanında hem de
   veritabanı trigger'ıyla korunur.
10. Onaylanmış bir Eser Onayı olmadan hiçbir makale `scheduled` veya `published`
    olamaz; lisans bilgisi eksik medya bağlıysa da olamaz. Kontrol durum geçiş
    fonksiyonundadır.

### Sözleşme ve Eser Onayı

Sözleşme metni depoda: `contracts/yazar-sozlesmesi-ve-ruhsat-taahhudu.md`.
Panelde metin yazılmaz; yönetici "şablondan sürüm oluştur" der, sistem dosyayı
okur ve ham metnin SHA-256'sını sürümün `body_hash`'i olarak saklar (D-028).

Yazar terfisi altı ön koşula bağlıdır: e-posta doğrulanmış, doğum tarihi ve
≥ 18 yaş, KVKK onayı, yasaklı değil, yayınlanmış bir sözleşme sürümü var, ve
sözleşme **bu kullanıcı için render edilebiliyor**. Sonuncusu eksik yayıncı
bilgisini adıyla söyler: "Sözleşme ayarları eksik: dergi.ortak_2".

Yazar sözleşmeyi okurken metin kendi verileriyle doldurulmuş hâlde gösterilir;
son paragraf ekranda görününceye kadar onay kutusu açılmaz. Onayda sunucu metni
yeniden render eder, hash'i karşılaştırır, uyuşmazsa 409 verir; uyuşuyorsa onay
anı ve IP metne işlenir, `rendered_markdown` olarak saklanır ve PDF üretilir.

Her makale için ruhsat, editör makaleyi kabul ettiğinde açılan **Eser Onayı** ile
doğar. Kapsam sözleşmenin 4. maddesinde sabittir ve eser başına
değiştirilemez: basit ruhsat, dört mali hak (işleme yalnızca m. 4.2'deki
işlemlerle sınırlı), dört mecra, dünya geneli, süresiz, bedelsiz, ticari
kullanım hariç. Yazar onaylarken kabul edilen metnin özetini, sözleşme sürümünü
ve adının nasıl görüneceğini görür.

D-387'den beri yazı ve çizim gönderilirken o eserin Eser Bazlı Kullanım Ruhsatı
Formu (şablon v13 / çizim v14) panelde onaylanır: gönder düğmesinin üstündeki
kutu formu açar, form sonuna kadar kaydırılmadan "Okudum, onaylıyorum", o
basılmadan gönder düğmesi açılmaz. Sunucu formu gönderilen metinden/dosyadan
yeniden çizip hash'i karşılaştırır; kayıt `licence_acceptances`'ta (tam metin,
özetler, IP, tarayıcı, PDF) durur, PDF yazara e-postayla gider. Bu eserlere kâğıt
form hazırlanmaz.

Editör kaydederken değişikliğin türünü seçer: **düzeltme** onayı korur,
**içerik değişikliği** onayı iptal eder ve yeni onay ister. Yayımlanmış bir
eserin içeriği yerinde değiştirilemez; önce geri çekilmesi gerekir (D-030).

### Şifre kuralları

En az 8 karakter, büyük ve küçük harf, en az bir rakam (D-026). Kayıt, şifre
sıfırlama ve şifre değiştirme formlarında kurallar yazarken canlı olarak
işaretlenir; üçü de sağlanmadan düğme açılmaz. Sunucu aynı fonksiyonları
(`src/lib/password-rules.ts`) yeniden çalıştırır ve ayrıca gömülü 10.000 yaygın
şifre listesine bakar.

### E-posta değiştirme

Kullanıcı hesap sayfasından yeni bir adres isteyebilir. Yeni adrese bir doğrulama
bağlantısı gider ve adres yalnızca bağlantı tıklanınca değişir; o ana kadar mevcut
doğrulanmış adres canlı kalır, böylece istek asla sahibini hesaptan kilitleyemez.
Onayda eski oturumların tümü kapatılır (D-036).

### Yazar başvuru süreci

Kayıtlı okuyucu, hesap sayfasındaki "Yazar Olma İsteği Gönder" butonuyla
başvurur. Zorunlu sorular (D-375): uzun süreli mi tek seferlik mi yazmak
istediği, ilgilendiği kategoriler (etkin yazar alanları, birden çok seçim), iletişim
numarası (hesabın `phone` alanına yazılır) ve yazı deneyimi var/yok (varsa
açıklaması). Örnek eser dosyası (PDF/DOCX, en fazla 20 MB) uzun süreli yazarlıkta
zorunlu, tek seferlikte isteğe bağlıdır. Butonun
etkin olması için e-posta doğrulanmış, doğum tarihi girilmiş ve ≥ 18 yaş, KVKK
onayı verilmiş olmalıdır; eksikler butonun yanında listelenir. Başvuru sayısı
son 30 günde birdir (her sonuca karşı bekleme süresi aynıdır).

Süreç sırayla ilerler ve durum makinesi dışı geçiş 409 verir:

1. **Editör onayı** (`/editor/applications`) — onaylanan başvuru yönetime gider.
2. **Yönetim onayı** (`/admin/applications`) — onayda o anki güncel sözleşme
   sürümü başvuruya tanımlanır.
3. **Sözleşme imzası** — başvuru sahibine giden bağlantı, çerçeve sözleşmeyi
   gösterir; imzalandığında onay kaydı tutulur, başvuru kapanır ve hesap
   **otomatik olarak aktif yazar** rolüne geçer (`role_changes` kaydıyla).

Örnek eser dosyası medya bucket'ında saklanır, hiçbir zaman genel erişime
açılmaz; yalnızca başvuru sahibi, editör ve yönetici okuyabilir (D-037).

### Görev dondurma ve hesap silme

Yazar ve editörler Hesabım sayfasından **görevlerini dondurur**: panel kapanır,
rol ve tüm kayıtlar (imzalı sözleşmeler, hak devirleri) korunur; yeniden
aktifleştirme yönetici gerektirir. Yönetici, kullanıcı sayfasından yazarı
(`writer_status = suspended`) veya editörü (`editor_status = suspended`)
dondurabilir/açabilir; görevden çıkarma ise rol değişimiyle yapılır ve her rol
değişimi `role_changes` kaydıyla güvenceye alınır.

Hesap silme talebi tüm roller için Hesabım sayfasındadır: 30 gün bekleme sonrası
kişisel veriler anonimleştirilir, imzalı hak devri kayıtları ve imza kanıtları
hukuki dayanak gereği saklanır (D-039).

### Topluluk (yorumlar, sohbet, moderasyon)

Kayıtlı okuyucular yayınlanmış yazılara **yorum** yapabilir ve **Topluluk
sohbetinde** mesaj atabilir (alıntılı mesajlar dahil). Mesajlarda yazar adının
yanında rol rozeti görünür (Kullanıcı / Yazar / Editör / Yönetici).

Her mesaj yazılırken **yasaklı kelime listesinden** geçer: listedeki kelimeler
otomatik yıldızlanır (ilk harf kalır), böylece kayıtlarda temiz hâli durur.
Liste admin tarafından yönetilir; eşleştirme büyük/küçük harfe duyarsız ve ek
almış biçimleri yakalar (D-040).

Yönetici panelindeki **"Topluluk yönetimi"** sekmesinde tüm yorumlar, sohbet
mesajları ve yasaklı kelimeler yönetilir; kaldırma yumuşak silmedir
(kayıt geçmişte kalır).

Her yorum ve mesaj, aynı işlemde bir **trafik kaydı** (`traffic_logs`: hesap,
IP, tarayıcı bilgisi, zaman) bırakır. 5651 m. 5 gereği bir yıl saklanır ve
`pnpm prune-community` ile silinir (D-088, D-090).

**Topluluk alanı (`/social`)** her rol için aynıdır (D-089). Üye önce
`/social/settings`'ten bir **kullanıcı adı** seçer. Toplulukta ad soyad
görünmez; mahlas ya da `@kullanıcıadı` görünür. Profil `/social/u/<ad>`
adresindedir: takip et / takibi bırak, engelle, takipçi ve takip listeleri.
Engelleme iki yönlüdür ve takipleri siler. **Kaydedilenler** özel okuma
listesidir (yazı sayfasındaki "Kaydet"). **Bildirimler** takip gibi olayları
ve editoryal bildirimleri listeler.

**Gönderiler (D-090):** kullanıcı adı olan üye en çok 1000 karakterlik gönderi
paylaşır, yanıtlar, beğenir, yeniden paylaşır ve kaydeder. **Akış** kendi
gönderilerini ve takip ettiklerini gösterir. **Keşfet** son 30 günü kural
tabanlı sıralar (beğeni → yeniden paylaşım → yenilik) ve üye önerir. Profilde
Gönderiler / Yanıtlar / Beğeniler (yalnızca sahibine) / Hakkında sekmeleri
vardır. Her gönderi, yorum ve hesap **"Bildir"** ile yöneticiye bildirilir.
"Topluluk yönetimi"ndeki kuyruk, 24 saati geçen bildirimleri işaretler
(5651 m. 9).

**Özel mesajlar (D-091, `/social/messages`):** iki üye arasında birebir
konuşmadır ve yalnızca 18 yaşını doldurmuş üyeler arasında açıktır. Alıcının
tercihi belirleyicidir: tüm üyeler / yalnızca takip ettikleri (varsayılan) /
kimse. Alıcı daha önce yazmışsa yanıt verilebilir, ama tercihi "kimse" ise
verilemez. Engel iki yönde de yazışmayı kapatır. Açık konuşma 5 saniyede bir
yenilenir (`router.refresh`). "Konuşmayı sil" yalnızca silenin görünümünden
kaldırır. Okundu bilgisi yoktur. Yöneticiler özel mesajları listeleyemez;
yalnızca taraflardan birinin bildirdiği mesajın metnini görür.

**Anonim kutu (D-092, `/social/anon`):** üye kutusunu ayarlardan açar
(varsayılan kapalı). Profilinde "Anonim mesaj" bağlantısı çıkar. E-postası
doğrulanmış, kullanıcı adı olan ve 18 yaşını doldurmuş üyeler en çok 500
karakterlik mesaj bırakır; sınır alıcı başına günde 3, toplamda günde 20.
Alıcı göndereni hiçbir yoldan görmez (gelen kutusu, susturma ve veri dışa
aktarımı dahil). Gönderen yine de hesabıyla ve trafik kaydıyla saklanır;
alıcı mesajı bildirirse yönetici göndereni görür. "Göndereni sustur" kimliği
açığa çıkarmadan o kişinin bu kutuya yazmasını kapatır.

**Topluluklar (D-093, `/social/communities`):** konu gruplarını yalnızca admin
"Topluluk yönetimi"nden açar veya arşivler. Kullanıcı adı olan üye katılır ve
o toplulukta gönderi paylaşır. Gönderi hem topluluk sayfasında hem olağan
akışta görünür. Üye listesi gösterilmez, yalnızca üye sayısı. Arşivlenen
topluluk okunur ama yeni üye ve gönderi almaz.

### Kayıt ve roller

Herkese açık tek kayıt **okuyucu kaydı**dır (`/register`): ad soyad,
doğum tarihi, e-posta, şifre ve KVKK onayı. Kayıt iki adımlıdır (D-067):
form gönderilince e-posta adresine doğrulama bağlantısı gider ve hesap ancak
bağlantı tıklandığında, doğrulanmış olarak oluşturulur. Yeni hesaba sunucu her
zaman `user` (okuyucu) rolü atar; e-posta doğrulaması kimseyi yükseltmez.
Okuyucu yazar başvurusu pipeline'ından (`/admin/applications`) yazar olur;
kullanıcı sayfasında doğrudan "Yazar yap" düğmesi yoktur, yerine başvurunun
aşamalarını gösteren "Yazarlık süreci" kartı vardır (D-374). Editör rolü ve
"Editor & Yazar" hibriti yönetici panelinden verilir (`/admin/users` → rol
değişimi). (D-063, D-064)

### İç duyurular ve okundu onayı

Yönetici panelindeki **Duyurular** sekmesi, yazarlara / editörlere / tüm ekibe
hedefli duyuru yayınlar. Her duyurunun **önem seviyesi** vardır
(Bilgilendirme / Önemli / Kritik); **kritik** duyurular her zaman onay
gerektirir — onaylanmadan yazar paneli kilitlenir. Yazar ve editör panellerinde
"Duyurular" sekmesi duyuruları seviye rozetiyle gösterir; okuma sayfayı açmakla,
onay düğmeyle kaydedilir. Yayınlanmış her duyurunun "Okunma raporu" yönetici ve
editör panelinden açılır: hedef kitlenin kimin okuduğunu, kimin onayladığını,
kimin beklemede olduğunu listeler (D-042).

### Güvenlik başlıkları

`next.config.ts` her yanıta `X-Content-Type-Options`, `X-Frame-Options`,
`Referrer-Policy`, `Content-Security-Policy`, `X-Permitted-Cross-Domain-Policies`
ve `Permissions-Policy` ekler ve `X-Powered-By` üstbilgisini kapatır
(`poweredByHeader: false`). `Permissions-Policy` kamera, mikrofon, konum, ödeme,
USB/Bluetooth gibi yetenekleri ve `browsing-topics`'i tümüyle kapatır; bir sayfa
bunlardan birine ihtiyaç duyarsa listeden yalnızca o çıkarılır (D-101).
`tests/unit/security-headers.test.ts` başlıkların silinmediğini denetler.

---

## PostScript Team uygulaması (D-409, D-410)

Ekip panelinin iOS/Android uygulaması repo kökündeki `team/` klasöründe (Expo). Okur
uygulamasından (`mobile/`) ayrı paket kimliği (`com.postscriptmag.team`), EAS projesi
(`@elifyarenn/postscript-team`), güncelleme kanalları (`team-*`), oturum anahtarı ve push
token'ı vardır. Sunucu tarafı:

- `/api/mobile/v1/team/views/<ad>` — her panel sayfasının okuma verisi, aynı guard ile.
- `/api/mobile/v1/team/actions/<alan>.<işlem>` — panelin kendi server action'ı, taşıyıcı
  oturumla (izinli liste: `src/lib/team-actions.ts`).
- `/api/mobile/v1/team/files/...` ve `/api/mobile/v1/team/issue-pages/<id>` — özel dosyalar
  ve sayfa görseli yükleme.
- Push: `push_devices.app` ile ayrılır; Team tercihleri ve gelen kutusu `?app=team`.

```
cd team && npm ci && npx tsc --noEmit && npx expo lint && npx jest
```

## Mimari

**Mobil uygulama (D-406):** depo kökündeki `mobile/` (Expo). Panelle yalnızca
`/api/mobile/v1/**` üzerinden konuşur; `Authorization: Bearer` ile web'in aynı oturum
tablosunu kullanır. Ayrıntı `mobile/README.md`.

```
contracts/             Sözleşme şablonu (yer tutucularla)
src/
  app/                 Next.js App Router: sayfalar, server action'lar, route handler'lar
  components/          Panelin küçük bileşen seti (Tailwind, shadcn/ui tarzı)
  db/                  Drizzle şeması, sürücü seçimi, migration
  lib/                 Kripto, oturum, yetki, CSRF, hız sınırı, PDF, markdown, depolama, e-posta
  lib/agreement/       Şablon okuma, yer tutucu sözlüğü, render ve hash normalizasyonu
  services/            İş kuralları. Tek doğruluk kaynağı burasıdır.
emails/                E-posta şablonları (saf fonksiyonlar)
drizzle/               Üretilmiş SQL migration'ları
scripts/               Seed, CLI ve cron işleri
tests/                 unit / integration (Vitest) ve e2e (Playwright)
```

Katman kuralı: server action ve route handler yalnızca **doğrulama → servis
çağrısı → yanıt** yapar. İş kuralı servis katmanındadır, tek yerde. Durum
makinesi `src/lib/article-status.ts` içinde saf bir modüldür; geçiş tablosu veri
olarak tanımlıdır.

Kimlik doğrulama veritabanı tabanlıdır (JWT yok): çerezde 256 bitlik rastgele bir
jeton taşınır, veritabanında yalnızca `sha256(jeton + SESSION_SECRET)` saklanır.
Bu sayede oturumlar anında iptal edilebilir.

Okuma alanı (`/magazine`) oturum ister ama rol istemez: yazar, editör ve admin
de dergiyi okuyucuyla aynı ekrandan okur. Sayfalar public read model'leri
(`src/services/public.ts`) kullanır, yani okuyucu ekranı ile public API aynı
veriyi görür; ikisi de yazarın e-postasını, gerçek adını veya doğum tarihini
göstermez.

Yazılar web'de (D-401): her yazı `/magazine/articles/:slug` adresinde sayısı,
kategorisi, mahlası ve okuyucudaki başlangıç sayfasına bağlantıyla durur. Bağ
`issue_pages.article_id`'dir; admin `/editor/issues`'taki "Web yazıları" ile
eşleştirir (içindekiler başlığı = yazı başlığı), boş metin katmanını yazının
metniyle doldurur, yayına hazırları şimdi yayımlar ya da günde bir yazı olarak
zamanlar (günlük çalışma yayımlar; canlıda `CRON_SECRET` gerekir). Arama, kategori
listeleri, son yazılar, `/rss.xml`, "Rastgele Oku" (`/api/rastgele`, `/rastgele`)
ve oturumsuz okurun Topluluk karşılaması (`/topluluk`) aynı public read model'leri
kullanır.

Malikâne oyunu (`/oyun`, D-263, D-266) şimdilik kapalı önizlemedir ve kaydırılmayan
tek bir dergi sayfası olarak açılır (uzun metin sayfa çevrilerek okunur): yalnızca admin ve
`src/lib/auth/rbac.ts`'teki `MANOR_GAME_PREVIEW_EMAILS` listesindeki doğrulanmış
hesaplar açar (`canPreviewManorGame`). Oturumsuz ziyaretçi girişe, diğer
hesaplar 403'e düşer; oyunun server action'ları aynı kontrolü tekrar yapar.
Oyun bir sayının sayfası olarak da konabilir (D-389): sayfalar ekranında bir
"Etkileşimli" şablon sayfasına **Oyun** bloğu eklenir; okuyucuda oyun o sayfanın
üzerinde oynanır, test sayfası gibi (D-309). `/oyun` ayrı görünüm olarak durur. Oyunun nasıl oynandığı
(girişler, odalar, sonlar, kişi sayısı) `/admin/oyun`'da; kişisel veri tutmayan günlük
sayaç, yalnızca sayı yayımlandıktan sonra ve ekip dışındaki oyunlar sayılır (D-396). Böyle bir sayfası olan sayı herkese açık hâle gelince (`mayReadIssue(null)`,
yani yayımlanınca) oyun da oturumsuz herkese açılır; sayı yayından kalkınca
yeniden kapalı önizlemeye döner.
Metin `doc/malikane oyunu.txt`'tedir; `data/malikane-oyunu.txt` onun birebir
kopyasıdır ve bir birim testi ikisinin ayrışmasını yakalar.

Public API (`/api/public/*`) oturum istemez, `Cache-Control` ve `ETag` döner ve
yazarın e-postasını, gerçek adını veya doğum tarihini **hiçbir zaman** döndürmez.
Geri çekilmiş yazı 410, yayında olmayan her şey 404 verir.

Ekip avatarları (D-194; yeniden tasarım D-195, saç D-196): `/team/avatar` ekibe (yazar,
editör, admin, çizer) açık, Picrew benzeri bir oluşturucudur. Avatar
`src/lib/avatar/` altında parça parça çizilir:

- `registry.ts` — merkezi kayıt defteri: alanlar, kategoriler, küçük önizleme
  kırpımları, zod şeması, varsayılan ve örnek avatarlar, rastgele avatar, eski
  kayıtları okuma. Oluşturucu, çizici ve admin tablosu buradan türetilir.
- `assets/*.ts` — parçalar (yüz, göz/kaş/burun/ağız, yüz detayları, saç,
  kıyafet, takı ve ekstralar). Her parça bir kimlik, Türkçe ad ve katman başına
  bir çizim fonksiyonudur.
- `canvas.ts` — ortak tuval: katman sırası (`LAYER_ORDER`), kafa ölçeği, renk
  paleti, çizim yardımcıları. `render.ts` katmanları ayrı ayrı (önizleme) veya
  tek SVG olarak (PNG, küçük önizlemeler) üretir; `history.ts` geri al/ileri al.

Sunucu PNG'yi (`next/og`, 2048×2048, transparan) kaydedilen konfigürasyondan
çizer; veritabanında konfigürasyon (`team_avatars.config`, sürümü
`config_version`) ve PNG'nin depolama anahtarı tutulur. Eski sürüm bir kayıt
indirilirken yeni stille yeniden çizilir. Admin `/admin/team-avatars` altında
avatarları görür, tek tek PNG veya akışla üretilen ZIP (`src/lib/zip.ts`)
indirir. **Yeni bir parça eklemek:** ilgili `assets/` listesine bir kayıt
(kimlik, ad, katman çizimleri); gerekiyorsa `registry.ts`'te bir alan ve
kategorisi.

**Elle çizilmiş yollardan saç (D-201).** Bir saç modeli, kendi kutusuna (ör.
400×400) çizilmiş SVG yolları olarak da eklenebilir:
`src/lib/avatar/assets/hair-paths.ts` içindeki `PATH_HAIR` listesine arka/ön yol
dizeleri, varsa ışıltı yolları ve `place` (ölçek + kaydırma) yazılır. Dolgu
seçilen saç rengini, kontur ortak mürekkebi alır; yani model 18 renkte çalışır.
Bu modeller saç dokusu seçimine uymaz, çizim neyse odur.

**Hazır görselden saç (D-200).** Bir saç modeli çizim yerine PNG dosyası da
olabilir; çizerin verdiği ya da lisansı satın alınmış setler böyle eklenir:

1. Dosyalar `public/avatar-hair/` altına konur: saydam PNG, kare, tercihen
   1024×1024 ve **bitmiş bir avatarın üzerine** çizilmiş olmalı (saç kafaya
   oturmuş hâlde). Şablon üretmek için: `renderAvatarLayers` ile bir avatarın
   `frontHair`/`backHair` katmanları PNG'ye alınır — `public/avatar-hair/sample-*.png`
   böyle üretildi.
2. `src/lib/avatar/assets/hair-images.ts` içindeki `IMAGE_HAIR` listesine bir
   kayıt eklenir: kimlik, Türkçe ad, ön dosya, varsa arka dosya.
3. Görsellerin kaynağı ve lisansı `DECISIONS.md`'ye yazılır. Lisansı belirsiz
   görsel yayına alınmaz (FSEK; D-115, D-199).

Görsel saçta renk dosyadan gelir; oluşturucu o modelde "renk seçimi
uygulanmaz" notunu gösterir. Tarayıcı dosyayı `public/`ten okur, sunucu PNG
üretirken dosyayı gömer (`src/lib/avatar/png.ts`), çünkü sunucu tarafındaki
çizici ağdan dosya çekemez.

---

## Zamanlanmış işler

Uygulama içinde zamanlayıcı yoktur; işler dışarıdan tetiklenir ve idempotenttir
(D-009, D-010).

**Üretim (Vercel):** `vercel.json` her gün 03:00 UTC'de (TR 06:00)
`GET /api/cron/daily` çağırır (D-103). Uç, Vercel'in gönderdiği
`Authorization: Bearer <CRON_SECRET>` başlığını ister; `CRON_SECRET` Vercel
proje ortam değişkenlerinde tanımlı değilse ya da 32 karakterden kısaysa her
isteği 401 ile reddeder. Tek çalışma `src/services/housekeeping.ts` içindeki
`DAILY_TASKS` listesini sırayla yürütür; biri hata verse de diğerleri çalışır,
yanıt 500 döner ve Vercel çalışmayı başarısız işaretler:

| Görev | Ne yapar | Dayanak |
|---|---|---|
| `publish_scheduled` | Zamanı gelen makaleleri yayımlar | D-010 |
| `approval_reminders` | Eser onayı hatırlatmaları | D-009 |
| `process_deletions` | 30 günü dolan silme taleplerini anonimleştirir | KVKK §7 |
| `purge_unverified` | 7 günlük doğrulanmamış hesaplar, süresi dolmuş bekleyen kayıtlar | D-066, D-067 |
| `prune_traffic`, `prune_posts`, `prune_community`, `prune_direct_messages`, `prune_anon_messages`, `prune_reports` | 1 yılı dolan kayıtlar | 5651 m. 5, KVKK §7 |
| `prune_auth_attempts` | 30 günden eski giriş denemesi kayıtları | KVKK §7 |
| `prune_sessions` | Son kullanımı 1 yıldan eski, süresi dolmuş oturumlar | 5651 m. 5, KVKK §7 |
| `dispatch_pushes`, `push_receipts`, `prune_push_data` | Bekleyen push bildirimlerini yeniden dener, Expo receipt'lerini okur (teslim/hata), 30 günlük teslim ve 90 günlük iptal edilmiş cihaz kayıtlarını siler | D-406 |
| `prune_mail_jobs` | Gönderimi biten veya kesin başarısız olan e-posta kayıtları (30 gün) | D-269, KVKK §7 |
| `process_mail_queue` | Sırası gelen ve yeniden denenecek e-postaları gönderir (en çok 2 dk) | D-269 |

Vercel Hobby planı cron'u günde bir kez çalıştırır ve saati ±59 dakika
kaydırabilir. Zamanlanmış bir makale bu yüzden en geç ertesi sabah yayımlanır;
daha sık yayın gerekiyorsa editör makaleyi elle yayımlar ya da plan yükseltilir.

**Elle çalıştırma:** `pnpm housekeeping` aynı listeyi çalıştırır. Tek tek işler
için `pnpm publish-scheduled`, `send-reminders`, `process-deletions`,
`purge-unverified`, `prune-community` durur. Kendi sunucusunda çalıştıran için
crontab karşılığı:

```cron
0 3 * * *  cd /app && pnpm housekeeping
```

### E-posta kuyruğu (D-269)

Servisler e-postayı doğrudan göndermez. `sendMail` ve `queueMails`
(`src/services/mail-queue.ts`) iletiyi önce `mail_jobs` tablosuna yazar, sonra
yanıttan sonra (`after()`) gönderir. Gönderilemeyen ileti 1 dk, 5 dk, 30 dk,
2 sa ve 8 sa arayla yeniden denenir; altıncı başarısızlıkta `failed` olur ve
`/admin/mail` ekranında görünür (ana editör için aynı ekran `/editor/mail`,
D-330). Kuyruk ayrıca günlük cron'da, yöneticinin ya da ana editörün "Kuyruğu
şimdi işle" düğmesiyle ve `GET /api/cron/mail` ile işlenir.

### Aktif sayı ve kelime sayısı (D-330)

Aktif sayı `site_settings` içindeki tek `active_issue_id` satırıdır; admin
`/editor/issues` ekranındaki "Aktif sayı" kartından değiştirir. Satır yoksa ya
da gösterdiği sayı yayımlandıysa yayımlanmamış en küçük numaralı sayı aktiftir
(`src/lib/active-issue.ts`). Yazarın yeni yazısı yalnızca aktif sayıya bağlanır;
yayımlanmış ya da arşivlenmiş bir sayıya yazı eklenmez, taşınmaz, teslim edilmez.
Yazı listeleri (kuyruk, Yazılarım, eser onayları, konu önerileri, geçici alan,
genel bakış sayaçları) her zaman tek sayı gösterir, "Tümü" seçeneği yoktur.
Kelime sayısı her yerde `countWords` (`src/lib/word-count.ts`) ile hesaplanır;
saklanmaz, gövdeden okunurken sayılır.

Hobby planında cron günde bir kez çalışır. Binlerce alıcılı bir toplu gönderimin
aynı saatte bitmesi gerekiyorsa `/api/cron/mail` dışarıdaki bir zamanlayıcıyla
çağrılabilir (ör. 5 dakikada bir, `Authorization: Bearer <CRON_SECRET>`).

Üretimde `MAIL_FROM` `.local`, `.test` gibi ayrılmış bir alan adını gösteriyorsa
ya da `SMTP_HOST` yerelse gönderim yapılmaz; ileti nedeniyle birlikte kuyrukta
bekler. Tüm e-postalar `emails/layout.ts` içindeki tek düzenle hem düz metin
hem HTML olarak üretilir.

---

## Yedekleme ve geri yükleme

```bash
./scripts/backup.sh ./backups
```

Bir zaman damgalı dizin oluşturur: `postscript.dump` (PostgreSQL custom format),
`media/`.

**Geri yükleme:**

```bash
# 1. Boş bir veritabanı
createdb -U postscript postscript_restore

# 2. Dökümü yükleyin
pg_restore --no-owner --no-privileges \
  --dbname=postgres://postscript:postscript@localhost:5432/postscript_restore \
  ./backups/<zaman-damgası>/postscript.dump

# 3. Nesne depolamayı geri yükleyin
mc alias set restore http://localhost:9000 postscript postscript
mc mirror --overwrite ./backups/<zaman-damgası>/media     restore/postscript

# 4. Bekleyen migration varsa uygulayın
DATABASE_URL=postgres://…/postscript_restore pnpm db:migrate
```

Notlar:

- `SESSION_SECRET` yedekte değildir ve olmamalıdır. Aynı değer kullanılmazsa
  geri yüklenen sistemde oturumlar ve bekleyen doğrulama bağlantıları geçersiz
  olur; kullanıcılar yeniden giriş yapar.

---

## Yayına alma (Vercel + Neon)

Panel `panel/` alt dizinindedir; deponun kökü ayrı bir statik "çok yakında"
sayfasıdır. Bu yüzden Vercel'de **panel kendi projesi olarak** kurulur.

1. **Veritabanı.** Neon'da (veya başka bir yönetilen PostgreSQL'de) bir veritabanı
   açın ve *pooled* bağlantı adresini alın: `postgres://…?sslmode=require`.

2. **Vercel projesi.** New Project → depoyu seçin → **Root Directory: `panel`**.
   **Framework Preset `Next.js` olmalı.** Var olan bir projeyi panele
   çeviriyorsanız bu ayar `Other` kalır: Vercel derlemeyi hiç çalıştırmaz,
   deploy "Ready" görünür ama her adres 404 verir.

3. **Ortam değişkenleri.** İlk derlemeden **önce** girilmelidir; derleme
   sırasında da okunurlar.

   | Değişken | Değer |
   |---|---|
   | `APP_URL` | `https://<proje>.vercel.app` — yanlışsa bütün formlar 403 verir |
   | `DATABASE_URL` | Neon bağlantı adresi |
   | `SESSION_SECRET` | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `SMTP_*`, `MAIL_FROM` | Gerçek bir SMTP sağlayıcısı |
   | `S3_*` | Gerçek bir nesne deposu (S3, R2, MinIO) |

4. **Migration** (bir kez, kendi makinenizden):

   ```bash
   DATABASE_URL="postgres://…" pnpm db:migrate
   ```

5. **İlk admin** (aynı şekilde, şifreyi siz seçersiniz):

   ```bash
   DATABASE_URL="postgres://…" pnpm create-admin -- --email … --password "…"
   ```

   `pnpm seed` **üretimde çalıştırılmaz**: oluşturduğu örnek hesapların şifreleri
   depoda yazılıdır.

Vercel'in dosya sistemi salt okunur ve geçicidir. Geliştirmedeki üç kısayol
orada çalışmaz ve çalıştıkları sanılırsa veri sessizce kaybolur:

- `DATABASE_URL=pglite://…` — veri sunucunun geçici diskinde kalır
- `S3_ENDPOINT=file://…` — medya yükleme hata verir
- `MAIL_TRANSPORT=file` — `.mail/` dizinine yazılamaz. Teslim hatası işlemi geri
  almaz (`sendMail` hatayı yutar ve loglar), ama posta hiçbir yere ulaşmaz.
  E-posta doğrulaması zorunlu olduğu için (D-067), SMTP kurulmadan **yeni
  kullanıcı kaydı tamamlanamaz**; CLI ile oluşturulan admin doğrulanmış sayılır
  ve girebilir.

Zamanlanmış işler Vercel'de crontab ile çalışmaz; Vercel Cron veya dış bir
tetikleyici gerekir (bkz. [Zamanlanmış işler](#zamanlanmış-işler)).

Tek parça bir sunucu tercih edilirse depodaki `Dockerfile` üretim imajını üretir
ve `docker compose --profile app up -d --build` aynı yığını (PostgreSQL, MinIO,
panel) tek makinede ayağa kaldırır.

---

## Test

**Gerçek Postgres (Neon dalı, D-078/D-406):** `tests/neon/` normal test koşusuna dahil değildir. Üretimden açılmış bir test dalına karşı elle çalıştırılır; üretim uç noktasında çalışmayı reddeder:

```
NEON_TEST_DATABASE_URL=<test dalı> NEON_PHASE=pre  NEON_SNAPSHOT_FILE=<dosya> pnpm vitest run --config vitest.neon.config.ts
# test dalında: pnpm db:migrate
NEON_TEST_DATABASE_URL=<test dalı> NEON_PHASE=post NEON_SNAPSHOT_FILE=<dosya> pnpm vitest run --config vitest.neon.config.ts
```

```bash
pnpm test        # 292 birim + entegrasyon testi
pnpm test:e2e    # 19 uçtan uca senaryo
```

Birim ve entegrasyon testleri süreç içi PostgreSQL (PGlite) üzerinde çalışır:
aynı migration'lar, aynı enum'lar, aynı kısmi index'ler ve aynı trigger'lar.
Docker gerekmez.

Uçtan uca testler kendi veri dizinini (`.e2e/`) her çalıştırmada siler, yeniden
seed'ler, üretim derlemesi alır ve gerçek bir tarayıcıyla sürer. Kapsanan
senaryolar §13.2'dekilerdir:

- kayıt → bekleme sayfası (hesap henüz yok) → e-posta doğrulama → hesap doğar →
  giriş; doğrulanmamış adresin girişte "hatalı" yanıtı vermesi ve yeniden
  bağlantı isteğinin hız sınırına takılması; yaygın şifre reddi; hatalı şifre
  ile bilinmeyen hesabın aynı yanıtı vermesi
- `user` rolüyle `/writer`, `/editor`, `/admin` ve iç sayfalarına erişim → 403
- 17 yaşındaki kullanıcının "Yazarlık süreci" kartında yaş koşulu sağlanmadı
  görünür; doğrudan terfi düğmesi yoktur (D-374)
- başvuru → editör onayı → yönetim onayı → imzalı sözleşme doğrulaması →
  `writer_status = active`
- makale `accepted` → Eser Onayı açılır → onaysız `scheduled` denemesi
  reddedilir → onay → `scheduled` → `published`
- editör "içerik değişikliği" ile kaydeder → onay iptal olur, yenisi açılır
- geri çekilen makale public API'de 410, hiç yayınlanmamış olan 404
- yüklenen dosyanın türü içeriğinden doğrulanır; lisans bilgisi kaydedilir ve
  kullanıldığı makale sayısı raporlanır
- yayınlanan yazıyı okuyucu `/magazine` üzerinden okur; okuyucunun menüsünde
  editör bağlantısı yoktur
- yeni sözleşme sürümü → aktif yazarlar `pending_agreement` durumuna düşer ve
  yeniden onaylayana kadar iç sayfalar kilitlenir

---

<p align="center">
  <a href="https://www.elifyarencekic.com/" target="_blank" rel="noopener noreferrer">Designed by Elif Yaren Çekiç & Tuanna Demir</a>
</p>

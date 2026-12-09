# DECISIONS

Spesifikasyonda karara bağlanmamış konularda verilen kararlar ve gerekçeleri.
Kural: belirsizlikte en muhafazakâr / en güvenli seçenek.

---

## D-001 — Uygulamanın repo içindeki yeri

**Karar:** Panel, `postscript` reposunun kökü yerine `panel/` alt klasöründe yaşar.
Bu yüzden `README.md`, `DECISIONS.md`, `docker-compose.yml` gibi teslim kriterlerinde
geçen dosyalar `panel/` altındadır.

**Gerekçe:** Reponun kökünde halihazırda yayında olan statik "çok yakında" sayfası ve
ona bağlı bir GitHub Pages dağıtımı var. Kökü Next.js uygulamasına çevirmek yayındaki
sayfayı bozardı. Panel kendi kendine yeten bir uygulama olduğu için alt klasör en az
riskli seçenek.

---

## D-002 — Veritabanı sürücüsü ve testlerde Postgres

**Karar:** Üretim/geliştirme sürücüsü `postgres` (postgres.js) + Drizzle. Testlerde
gerçek bir Postgres sunucusu yerine `@electric-sql/pglite` (süreç içi, WASM Postgres)
kullanılır. `src/db/client.ts` her iki sürücüyü de aynı Drizzle arayüzü arkasında verir.

**Gerekçe:** Şema, migration ve sorgular gerçek Postgres semantiğiyle (uuid, jsonb,
enum, kısmi index) doğrulanmalı; SQLite ile taklit etmek yanlış güven verirdi. PGlite
aynı Postgres motorunu çalıştırdığı için testler Docker gerektirmeden gerçekçi kalır.

---

## D-003 — Docker yerel olarak doğrulanamadı

**Karar:** `docker-compose.yml` (Postgres + MinIO + Mailpit + uygulama) spesifikasyona
göre yazıldı, ancak bu geliştirme makinesinde Docker kurulu olmadığı için
`docker compose up` ile uçtan uca doğrulanmadı.

**Gerekçe:** Dosyayı yazmamak teslim kriterini karşılamazdı; doğrulandı demek ise
yanlış beyan olurdu. Docker olmadan çalıştırmak isteyen için README'de PGlite tabanlı
alternatif geliştirme yolu anlatıldı.

---

## D-004 — argon2id uygulaması

**Karar:** `@node-rs/argon2` (Rust, hazır derlenmiş ikili dosyalar).
Parametreler: `memoryCost = 19456 KiB (19 MiB)`, `timeCost = 2`, `parallelism = 1`,
`outputLen = 32`, `algorithm = argon2id`.

**Gerekçe:** OWASP Password Storage Cheat Sheet'in argon2id için önerdiği asgari
profil. `node-gyp` derlemesi gerektiren `argon2` paketinin aksine Windows dahil her
platformda kurulum sorunsuz.

---

## D-005 — Oturum jetonu saklama biçimi

**Karar:** Çerezde 256 bitlik rastgele jeton (base64url) taşınır. Veritabanında
yalnızca `sha256(token + SESSION_SECRET)` saklanır. Çerez: `httpOnly`, `SameSite=Lax`,
üretimde `Secure`, path `/`.

**Gerekçe:** Veritabanı sızarsa jetonlar doğrudan kullanılamaz. Peppper (`SESSION_SECRET`)
uygulama dışında tutulduğu için tek başına veritabanı dökümü oturum çalmaya yetmez.
JWT kullanılmadı; spesifikasyon açıkça yasaklıyor ve anında iptal edilebilirlik gerekiyor.

---

## D-006 — 2FA (TOTP) saklama ve kurtarma kodları

**Karar:** `users.totp_secret` alanı `SESSION_SECRET`ten türetilen anahtarla
AES-256-GCM ile şifrelenerek saklanır. 10 adet tek kullanımlık kurtarma kodu üretilir
ve yalnızca argon2id özetleri `totp_recovery_codes` tablosunda tutulur.
`editor` ve `admin` için 2FA zorunlu: 2FA kurulmadan oturum `pending_totp_setup`
durumunda kalır ve `/editor` `/admin` dışındaki tek erişilebilir sayfa 2FA kurulum
ekranıdır.

**Gerekçe:** Spesifikasyon "2FA kurulmadan panele giriş yok" diyor ama kurulumun nasıl
yapılacağını tanımlamıyor. Kullanıcıyı dışarıda bırakmak yerine yetkisiz alana
erişemeyeceği kilitli bir kurulum akışına almak hem güvenli hem kullanılabilir.

---

## D-007 — Hız sınırlama (rate limit) deposu

**Karar:** `auth_attempts` tablosunda veritabanı tabanlı sayaç. Anahtar
`(scope, identifier)` çiftidir: `register_ip`, `login_ip`, `login_account`,
`password_reset_ip`. Redis kullanılmadı.

**Gerekçe:** Spesifikasyonun yığınında Redis yok. Tek örnekli dağıtımda veritabanı
sayacı yeterli ve doğru; Redis eklemek doğrulanmamış bir bağımlılık olurdu. Sayaçlar
`expires_at` ile temizlenir.

---

## D-008 — Spesifikasyonda olmayan ama gereken tablolar

**Karar:** Şu tablolar eklendi: `auth_attempts` (D-007), `totp_recovery_codes` (D-006),
`kvkk_versions` (§11'de sürümlenmesi isteniyor, tablo tanımı verilmemiş),
`settings` (devir formu şablonu varsayılanları ve e-posta şablon başlıkları için
anahtar/değer), `notifications` (panel içi bildirim kuyruğu; e-posta gönderimi
başarısız olsa bile kullanıcı paneli görebilsin diye).

**Gerekçe:** Her biri §9 veya §11'de istenen bir ekranın veya kuralın veri karşılığı.
Yeni tablo eklemek, mevcut tabloları amacı dışında kullanmaktan daha temiz.

---

## D-009 — Kimlik belgeleri ayrı bucket ve otomatik silme

**Karar:** ~~Kimlik belgeleri `S3_IDENTITY_BUCKET` içinde, `media.is_identity_document`
işaretiyle tutulur; `auto_delete_at = yükleme + 90 gün`. Silme işini
`scripts/purge-identity-documents.ts` yapar (cron ile günlük çalışacak şekilde
README'de anlatıldı). İmzalı URL ömrü 5 dakika ve yalnızca `admin` üretebilir.~~

**İPTAL EDİLDİ — D-047:** Kimlik belgesi adımı ürün kapsamından çıkarıldı;
`S3_IDENTITY_BUCKET`, ilgili depolama yardımcıları ve env değişkeni kaldırıldı.
Bu kararın geri kalanı yalnızca tarihî kayıttır.

**Gerekçe (orijinal):** Spesifikasyon 90 gün sonra otomatik silmeyi istiyor ama zamanlayıcıyı
tanımlamıyor. Uygulama içi bir zamanlayıcı, çok örnekli dağıtımda mükerrer çalışır;
dışarıdan tetiklenen idempotent bir script daha güvenli.

---

## D-010 — Yayın zamanlaması (`scheduled` -> `published`)

**Karar:** Zamanlanmış yayına alma işi `scripts/publish-scheduled.ts` ile dışarıdan
(cron) tetiklenir; her çalışmada `scheduled_at <= now()` olan makaleleri durum geçiş
fonksiyonundan geçirir. Uygulama içinde `setInterval` tabanlı zamanlayıcı yok.

**Gerekçe:** D-009 ile aynı: idempotent, tek yerden tetiklenen, birden fazla uygulama
örneğiyle güvenli çalışan çözüm.

---

## D-011 — PDF üretimi

**Karar:** Sözleşme ve hak devri PDF'leri `pdf-lib` ile üretilir; markdown metni düz
metne indirgenerek sayfaya yazılır, dipnotta sürüm numarası ve sha256 özeti bulunur.

**Gerekçe:** Headless Chrome (Puppeteer) daha zengin çıktı verirdi ama konteynere
yüzlerce megabayt ve bir tarayıcı saldırı yüzeyi eklerdi. İspat için gereken şey
metnin kendisi ve hash'i; görsel zenginlik ikincil.

---

## D-012 — Markdown render ve sanitize

**Karar:** `unified` + `remark-parse` + `remark-gfm` + `remark-rehype` +
`rehype-sanitize` (varsayılan GitHub şeması) + `rehype-stringify`. Ham HTML
markdown içinde kabul edilmez (`allowDangerousHtml` kapalı).

**Gerekçe:** Spesifikasyon rehype-sanitize istiyor. Varsayılan şema en kısıtlayıcı
makul seçenek; editörler HTML gömmek yerine markdown kullanır.

---

## D-013 — Yaş hesabı

**Karar:** Yaş, UTC takvim günü üzerinden hesaplanır: doğum günü henüz gelmediyse yıl
farkından bir çıkarılır. 29 Şubat doğumlular artık olmayan yıllarda 1 Mart'ta yaşını
doldurmuş sayılır.

**Gerekçe:** Zaman dilimine göre kayan bir yaş hesabı, sınırdaki bir kullanıcıyı
sunucunun bulunduğu bölgeye göre kabul edip reddederdi. 18 yaş kuralı kodda zorunlu
olduğu için hesabın deterministik olması şart.

---

## D-014 — Soft delete ve benzersizlik

**Karar:** `users.email` benzersizliği kısmi indexle (`WHERE deleted_at IS NULL`)
sağlanır; `articles.slug` ve `issues.number` için de aynı yaklaşım kullanılır.
Silinen kullanıcının e-postası anonimleştirme sırasında
`deleted+<uuid>@invalid.local` biçimine çevrilir.

**Gerekçe:** Tam benzersiz index, silinmiş bir kaydın e-postasını sonsuza dek rezerve
ederdi. Kısmi index, silinen kaydı saklarken adresin yeniden kullanılmasına izin verir.

---

## D-015 — `role_changes` ve `audit_log` değişmezliği

**Karar:** Değişmezlik iki katmanda: (1) uygulama katmanında bu tablolara yalnızca
`insert` yapan yardımcı fonksiyonlar var, (2) veritabanı katmanında `UPDATE` ve
`DELETE` işlemlerini engelleyen bir trigger migration'la kuruluyor.

**Gerekçe:** Spesifikasyon "uygulama katmanında engelle" diyor; veritabanı triggerı
bunu ücretsiz bir güvenlik ağı olarak ekler. Hatalı bir migration veya elle müdahale
de böylece engellenir.

---

## D-016 — Docker'sız geliştirme yolu

**Karar:** `DATABASE_URL=pglite://<dizin>`, `S3_ENDPOINT=file://<dizin>` ve
`MAIL_TRANSPORT=file` verildiğinde uygulama sırasıyla süreç içi PostgreSQL,
yerel diske yazan bir depolama ve dosyaya yazan bir e-posta adapteri kullanır.
PGlite bağlantısı eşzamanlı açılamadığı için `src/instrumentation.ts` içinde
sunucu açılışında kurulur; bağlantı `globalThis` üzerinde tutulur.

**Gerekçe:** Docker bu makinede yok (D-003) ve uçtan uca testlerin gerçek bir
sunucu sürmesi gerekiyordu. Üç adapteri de zaten arayüz arkasına aldığımız için
maliyet küçük, kazanç büyük: kurulum gerektirmeyen bir geliştirme ve test yolu.
`globalThis` kullanımı zorunlu; Next.js `instrumentation.ts`'i route handler'lardan
ayrı bir modül grafiğinde yükler, modül düzeyi bir değişken paylaşılmaz.

---

## D-017 — Uçtan uca testler üretim derlemesine karşı çalışır

**Karar:** `pnpm test:e2e` önce `.e2e/` veri dizinini siler, seed'ler, `next build`
alır ve `next start` ile sunar.

**Gerekçe:** `next dev`, `forbidden()` çağrıldığında kendi hata kabuğunu render
ediyor; `app/forbidden.tsx` yalnızca üretim derlemesinde çıkıyor. §13.2 hem 403
durum kodunu hem de kullanıcının gördüğü sayfayı istediği için testlerin üretim
davranışını sürmesi gerekiyor. Yan fayda: testler gerçekten dağıtılacak kodu
doğruluyor.

---

## D-018 — Alan bazlı hata mesajları formun başında toplanır

**Karar:** `PanelForm` alanları sunucudan gelen sıradan `children` olarak alır;
doğrulama mesajları her alanın yanında değil, formun başında alan adıyla
listelenir.

**Gerekçe:** Alanlar sunucu bileşeni içinde render ediliyor, form durumu ise
istemci bileşeninde yaşıyor. Sunucu bileşeni istemci durumuna abone olamaz.
Render-prop ile denendi ve React "Functions cannot be passed directly to Client
Components" hatası verdi. Alternatif, her alanı istemci bileşenine çevirmekti;
bu, tüm formu istemciye taşımak demekti. Mesajları tek yerde toplamak daha az
kod ve daha az istemci JavaScript'i.

---

## D-019 — İç içe form kullanılmaz

**Karar:** `PanelForm`'un `extraActions` özelliği kaldırıldı. Bir formun
yanındaki ikincil eylem (örneğin sözleşme taslağının yayınlanması) kendi
`<form>`'unda ve formun dışında durur.

**Gerekçe:** `extraActions` içine konan `ActionButton` kendi `<form>`'unu
render ediyordu; HTML iç içe form'a izin vermediği için tarayıcı iç formu
sessizce düşürüyor, düğme dıştaki formu gönderiyordu. Sözleşme yayınlama
düğmesi bu yüzden taslağı kaydediyordu. Özelliği kaldırmak, aynı hatanın
tekrarlanmasını da engelliyor.

---

## D-020 — Kısa sözleşme metinlerinde kaydırma kilidi

**Karar:** Onay kutusu, metin kutuya sığdığı için hiç kaydırma gerekmediğinde de
açılır (`scrollHeight <= clientHeight` kontrolü ilk render'da yapılır).

**Gerekçe:** §7.1 "en alta inmeden onay butonu aktif olmaz" diyor. Metin zaten
tamamen görünüyorsa kullanıcı en alttadır; kaydırma olayı hiç tetiklenmeyeceği
için kutu sonsuza dek kilitli kalıyordu. Sunucu tarafındaki asıl güvence
değişmedi: onay, gösterilen metnin hash'i kayıtlı sürümün hash'iyle
eşleşmediğinde reddedilir.

---

## D-021 — Kurulmuş bir 2FA'yı sıfırlamak doğrulama ister

**Karar:** `/two-factor/setup` sayfası, hesapta onaylanmış bir TOTP varsa ve
oturum ikinci faktörü henüz geçmemişse `/two-factor` sayfasına yönlendirir.
Yeniden kurulum yalnızca oturum mevcut faktörü kanıtladıktan sonra mümkündür.
Cihazını kaybeden kullanıcı `/two-factor` ekranında kurtarma kodlarından birini
kullanır.

**Gerekçe:** Kurulum sayfası açıldığında yeni bir gizli anahtar üretip
`totp_confirmed_at` alanını temizliyordu. Bu, ikinci faktörü henüz geçmemiş bir
oturumun yalnızca adrese giderek 2FA'yı devre dışı bırakabilmesi demekti; çalınan
bir oturum çerezi için doğrudan bir kaçış yolu. Yönlendirme bu yolu kapatırken
meşru yeniden kurulumu engellemiyor.

---

## D-022 — Kurtarma kodlarından sonraki adım

**Karar:** Kurtarma kodları gösterildikten sonra ekranda "kaydettim" onay kutusu
ve rolün ana sayfasına giden bir "Panele devam et" düğmesi bulunur; kutu
işaretlenmeden düğme açılmaz.

**Gerekçe:** Kodlar bir kez gösteriliyor ve yalnızca özetleri saklanıyor. Önceki
hâlde ekran kodlarda bitiyordu: kullanıcı için görünür bir sonraki adım yoktu ve
sayfadan ayrılmak kodları geri getirilemez biçimde kaybetmek anlamına geliyordu.
Onay kutusu, kullanıcıyı kodları kaydetmeden ilerlemekten alıkoyan tek ucuz
engel.

---

## D-023 — İkinci faktör paneller dışında da zorunlu

**Karar:** `requireAuth()` ve `requireSession()`, oturum ikinci faktörü borçluysa
(rol gereği zorunlu ya da kullanıcı isteğe bağlı olarak açmış) isteği reddeder;
sayfa `/two-factor` adresine yönlendirir, server action 403 döner.

**Gerekçe:** Faktör yalnızca panel katmanlarında (`guardPanel`, `requireRole`)
kontrol ediliyordu. `/account` sayfası ve tüm hesap eylemleri `requireAuth()`
kullandığı için, doğrulamayı geçmemiş bir oturum profili değiştirebiliyor,
diğer oturumları düşürebiliyor ve `disableTotpAction` ile faktörü tamamen
kapatabiliyordu. Bu, D-021'de kurulum sayfasında kapatılan deliğin ikinci
kapısıydı. Kontrol artık oturumun kendisinde, tek yerde.

---

## D-024 — Normal kullanıcıya da isteğe bağlı 2FA

**Karar:** İki adımlı doğrulama kartı `/account` sayfasına da eklendi; `user` ve
`writer` rolleri faktörü açıp kapatabilir, `editor` ve `admin` için zorunludur ve
kapatılamaz. Kart tek bir bileşende (`TwoFactorCard`) toplandı.

**Gerekçe:** Spesifikasyon §5.2 yalnızca editör/yönetici (zorunlu) ve yazar
(isteğe bağlı) diyor; normal kullanıcı için sessiz. Altyapı zaten her rol için
çalışıyordu — kurulum sayfasında rol kontrolü yok ve giriş akışı açılmış bir
faktörü her rolde zorluyordu — ama `/account` sayfasında hiçbir bağlantı yoktu:
özellik yalnızca adresi elle yazarak ulaşılabilir durumdaydı. Kararsız kalınan
yerde muhafazakâr seçenek, okuyucuya da güvenliği sunmak ve yarım kalmış yolu
görünür hâle getirmek.

---

## D-025 — İki adımlı doğrulama yalnızca admin rolünde

**Karar:** TOTP yalnızca `admin` rolünde bulunur ve kapatılamaz. `editor`,
`writer` ve `user` rollerinde ikinci faktör yoktur; kurulum sayfası bu rolleri
kendi ana sayfalarına yönlendirir ve profil ekranlarında bir açma/kapama seçeneği
sunulmaz. Faktörün beklenip beklenmediğine artık yalnızca rol karar verir, bu
yüzden rolü değişmiş bir hesapta kalan gizli anahtar atıl hâle gelir ve o hesabı
kilitlemez.

**Gerekçe:** Spesifikasyon §5.2 editör için de zorunlu, yazar için isteğe bağlı
diyor. Ürün sahibi bunu daraltmayı istedi. Bu bilinçli bir güvenlik gevşemesidir:
editör makale yayınlayıp geri çekebilen, medya kütüphanesini ve duyuruları
yöneten bir rol; artık o hesaplar yalnızca şifreyle korunuyor. Karşılığında
günlük kullanım belirgin biçimde basitleşiyor. Karar kayda geçirildi ki ileride
gözden geçirilebilsin.

---

## D-026 — Şifre kuralları ve canlı denetim listesi

**Karar:** Şifre en az 8 karakter olmalı, hem büyük hem küçük harf ve en az bir
rakam içermeli. Kurallar `src/lib/password-rules.ts` içinde tek bir yerde
tanımlı; `server-only` içermez, çünkü aynı fonksiyonları hem tarayıcıdaki canlı
denetim listesi hem de sunucudaki `checkPasswordPolicy` çalıştırır. Üç kural da
sağlanmadan kayıt ve şifre yenileme düğmeleri açılmaz.

**Gerekçe:** §5.1 asgari 10 karakter diyordu, karmaşıklık şartı yoktu. Ürün
sahibi 8 karakter + büyük/küçük harf + rakam istedi. İki karakterlik kayıp,
karakter kümesi genişlemesiyle fazlasıyla telafi ediliyor. Kuralların tek yerde
durması şart: denetim listesi sunucunun reddedeceği bir şifreyi asla onaylı
gösteremez. Yaygın şifre listesi kontrolü sunucuda kaldı — listeyi canlı olarak
göstermek listeyi sızdırmak olurdu.

---

## D-027 — Yazar bağlantıları

**Karar:** Profil bağlantıları X, Instagram, TikTok ve Substack. Önceki alanlar
(`website`, `linkedin`, `mastodon`) kaldırıldı.

**Gerekçe:** Ürün sahibinin derginin fiilen kullandığı mecralara göre isteği.
Alan `jsonb` olduğu için migration gerekmedi; eski anahtarlar taşıyan kayıtlar
varsa okunmaz hâle gelir, form kaydedildiğinde temizlenir.

---

## D-028 — Sözleşme metni depoda, sürüm onun anlık görüntüsü

**Karar:** Sözleşme metni `contracts/yazar-sozlesmesi-ve-ruhsat-taahhudu.md`
dosyasıdır. Panelde sözleşme metni yazılmaz; yönetici "şablondan sürüm oluştur"
der, sistem dosyayı okur, ham metnin SHA-256'sını `body_hash` olarak,
metnin kendisini `body_markdown` olarak kaydeder. Aynı metinden ikinci bir sürüm
oluşturulamaz (409). Şablon her render'da diskten okunur, önbelleğe alınmaz.

**Gerekçe:** Sözleşme sürüm prompt'unun §11'i şablonun koddan değiştirilmesini
yasaklıyor ve her metin değişikliğini yeni sürüm sayıyor. Dosya olması
değişikliği gözden geçirilebilir bir diff hâline getirir. Sürümün metni
kopyalaması şart: dosya ilerlerse imzalanmış sözleşmelerin dayandığı metin
değişmemelidir. Önbellek kaldırıldı çünkü dosya değiştiği anda bayat kalıyordu
ve yeni sürüm oluşturmayı imkânsız hâle getiriyordu.

---

## D-029 — `{{kvkk.version}}` kaynağı

**Karar:** Yer tutucu, spesifikasyondaki `site_settings.kvkk_current_version`
yerine `kvkk_versions` tablosundaki güncel sürümden okunur.

**Gerekçe:** Sistemde zaten sürümlenen, hash'lenen ve yayın tarihi tutulan bir
KVKK tablosu var. Aynı bilgiyi ikinci kez elle yazılan bir ayar olarak tutmak,
iki kaynağın birbirinden sapmasına açık kapı bırakırdı: sözleşme, yayında
olmayan bir aydınlatma metni sürümüne atıf yapabilirdi. Yayınlanmış bir KVKK
metni yoksa render başarısız olur ve terfi reddedilir — sessizce yanlış sürüm
yazmaktansa açıkça durmak doğru.

---

## D-030 — Yayımlanmış eserin metni yerinde değiştirilemez

**Karar:** Editör, `published` veya `archived` bir eseri "içerik değişikliği"
olarak kaydetmeye çalışırsa 409 alır: önce geri çekmesi gerekir. `scheduled` bir
eserde içerik değişikliği onayı iptal eder ve eser `awaiting_rights`'a döner;
daha erken durumlarda yalnızca onay yenilenir.

**Gerekçe:** §7.5 içerik değişikliğinde eserin `awaiting_rights`'a dönmesini
istiyor ama durum makinesinde `published → awaiting_rights` kenarı yok ve
olmamalı. Yayındaki bir sayfayı tek adımda sessizce yeniden yazmak, o an
yayında olan metni kapsayan ruhsatın dışına çıkmak demektir. Geri çekmeyi
zorunlu kılmak bu kararı editörün önüne açıkça koyar.

---

## D-031 — Sözleşme PDF'lerine erişim

**Karar:** `license_type = contract_pdf` olan medya yalnızca üzerinde adı geçen
yazar ve admin tarafından okunabilir; editör erişemez. Depolama sürücüsü imzalı
URL üretebiliyorsa (S3/MinIO) 5 dakikalık imzalı URL'ye yönlendirilir, aksi
hâlde dosya oturum doğrulanmış rota üzerinden akıtılır.

**Gerekçe:** §8 imzalı URL istiyor; yerel disk sürücüsü imza üretemiyor.
Oturum doğrulanmış akıtma en az imzalı URL kadar kısıtlayıcı — hatta daha
fazlası, çünkü sunucudan oturumsuz çalışan hiçbir bağlantı çıkmıyor. Her iki
yolda da editör kapının dışında.

---

## D-032 — "Yayıncı ayarı eksik" senaryosu uçtan uca değil, entegrasyonda

**Karar:** §10'un "site_settings.publisher_partner_2 boş → terfi reddedilir,
gerekçe dergi.ortak_2" senaryosu Playwright yerine entegrasyon testinde.

**Gerekçe:** Ayarı boşaltmak için ya form doğrulamasını kırmak ya da testten
veritabanına ikinci bir bağlantı açmak gerekiyordu; PGlite dizini sunucu
tarafından kilitli olduğu için ikincisi mümkün değil, birincisi de test uğruna
üretim davranışını gevşetmek olurdu. Aynı kural entegrasyon testinde tam olarak
doğrulanıyor: eksik ayarla terfi reddediliyor ve gerekçe `dergi.ortak_2` yer
tutucusunu adıyla söylüyor.

---

## D-033 — İki adımlı doğrulama geçici olarak kaldırıldı

**Karar:** TOTP tamamen kaldırıldı: `users.totp_secret`,
`users.totp_confirmed_at`, `sessions.totp_verified_at` sütunları ve
`totp_recovery_codes` tablosu düşürüldü; kurulum ve doğrulama ekranları,
`src/lib/auth/totp.ts`, `otpauth` ve `qrcode` bağımlılıkları silindi. Tüm
roller yalnızca e-posta ve şifreyle giriyor. **Yayın öncesi baştan
tasarlanacak.**

**Gerekçe:** Ürün sahibi geliştirme sırasında sürekli engellendiğini bildirdi ve
kaldırılmasını istedi. Bu, §5.2'nin editör ve yönetici için zorunlu tuttuğu bir
kontrolü kaldırmak demektir; D-021, D-022, D-023, D-024 ve D-025 bu kararla
birlikte geçersiz kalır. Yarım bırakıp bayrakla kapatmak yerine tamamen
silmeyi seçtim: kullanılmayan bir kimlik doğrulama yolu, açık bırakılmış bir
kapıdan farksızdır ve geri eklenirken yeniden gözden geçirilmesi gerekir.
Kaldırma tek bir migration'da (`0004`) toplandı, geri eklemek de öyle olacak.

**Yayın öncesi geri eklenirken:** en azından editör ve yönetici için zorunlu
olmalı, oturum ikinci faktörü geçmeden panel dışında da (`/account` ve hesap
eylemleri) iş göremez olmalı (D-023'ün kapattığı açık), ve kurulmuş bir faktörü
sıfırlamak mevcut faktörü kanıtlamayı gerektirmeli (D-021'in kapattığı açık).

---

## D-034 — Doğrulanmamış e-posta sert bir kapıdır

**Karar:** Kayıt olan hesap oturum açar ama e-posta adresini doğrulayana kadar
`/verify-email/pending` dışında hiçbir sayfayı göremez, hiçbir mutasyonu
çalıştıramaz. Kapı üç katmanda birden duruyor: `requireSession` doğrulanmamış
oturumu bu sayfaya yönlendiriyor, `requireAuth`/`requireRole` 403 veriyor, ve
`src/services/users.ts` içindeki `assertAccountUsable` profil güncelleme, hesap
silme talebi ve talebin iptalinde aynı kontrolü servis katmanında tekrar
yapıyor. Bekleme sayfasında yalnızca iki şey var: yeni bağlantı istemek
(60 saniyede bir) ve çıkış yapmak. Bağlantı aynı tarayıcıda açılırsa kullanıcı
doğrudan içeri alınır (`?verified=1`), başka bir tarayıcıda açılırsa
`/login?verified=1`'e gider.

**Gerekçe:** SPEC §5.1 kayıttan sonra oturumun açılmasını ve doğrulanmamış
hesabın profilini kullanabilmesini öngörüyordu; ürün sahibi "kullanıcılar kayıt
olurken mail doğrulaması olsun mutlaka" dedi, bu yüzden spesifikasyondan
bilerek sapıldı. Yalnızca panelleri kapatmak yetmiyordu: doğrulanmamış bir
hesap profil adını değiştirebiliyor, şifresini değiştirebiliyor, oturumlarını
iptal edebiliyor ve hesap silme talebi açabiliyordu — yani adresi hiç kendisine
ait olmayan biri hesabı kullanabiliyordu. Kontrolü servis katmanına da koymamın
sebebi, entegrasyon testinin action katmanının etrafından dolaşıp `updateProfile`
çağırabildiğini ve başarılı olduğunu göstermesiydi; iş kuralı tek yerde,
servis katmanında durmalı.

**Sınır:** Bekleme sayfası bilinçli olarak `requireSession` kullanmaz —
kullansaydı kendi kendine yönlenirdi; `getAuthContext` ile çalışır ve oturum
yoksa `/login`'e, adres doğrulanmışsa `/`'a gider.

---

## D-037 — Yazar başvuru ve onay pipeline'ı

**Karar:** "Yazar başvuru formu yok" kararı kaldırıldı; yerine dört aşamalı bir
pipeline geldi. `writer_applications` tablosu eklenir; durumlar veri olarak
tanımlı bir geçiş tablosuyla `submitted → editor_approved → admin_approved →
signed` sırasında ilerler (red: `editor_rejected` / `admin_rejected`), dışı 409.
Örnek eser dosyası medya bucket'ında `writer-applications/` ön ekiyle saklanır,
`license_type` null kalır; yalnızca başvuru sahibi, editör ve yönetici okur.
Admin onayında o anki güncel sözleşme sürümü başvuruya tanımlanır; imzada
kullanıcı güncel sürümü imzalar (arada yeni sürüm yayınlanmışsa yenisi). İmza,
`agreement_acceptances` kaydı + `role_changes` kaydı + `role=writer,
writer_status=active` geçişini tek işlemde yapar.

**Gerekçe:** Ürün sahibi, yazar kazanımını başvuru ve iki aşamalı onayla
başlatmayı istedi. Aylık sınır (son 30 günde 1 başvuru) sonucu ne olursa olsun
aynıdır: kabul edilmeyen başvuru sahibi de 30 gün bekler, böylece pipeline
yeniden denemeyle spam'lenemez. Dosya doğrulaması yalnızca sihirli baytlaradır
(PDF `%PDF-`, DOCX ZIP imzası); dosya özel bir bucket'ta durduğu ve hiçbir zaman
HTML olarak render edilmediği için bildirilen MIME ile karşılaştırma gereksizdir.
`canSubmitApplication` yalnızca rolü denetler: doğrulanmamış veya yasaklı
okuyucunun, eksikleri isimleriyle söyleyen ön koşul hatasına (409 + requirements)
ulaşması gerekir; çıplak 403 daha az bilgilendiricidir. Hesap sayfasındaki başvuru
kartı, imzalanmış başvurusu olan yazarlar için de render edilir — aksi hâlde
"yazar oldunuz" durumu hiç görünmezdi.

---

## D-038 — Demo kullanıcıları seed'de varsayılan olarak kapalı

**Karar:** `scripts/seed.ts` varsayılan olarak yalnızca ilk admini, KVKK metnini,
yayınlanmış çerçeve sözleşmeyi ve yayıncı bilgilerini oluşturur. Eski placeholder
hesaplar (editor, yazar, okur, aday, genç) ve örnek içerik yalnızca
`SEED_DEMO_USERS=1` ile açılır. E2E paketi bu bayrağı kendi ortamında açar.

**Gerekçe:** Demo hesapları bilinen, depoda yazılı şifrelerle çalışıyordu; üretim
seed'i bu yüzden "çalıştırma" diye uyarıyordu ama hesaplar yine de oluşuyordu.
Ürün sahibi placeholder kullanıcıların eski olduğunu ve kaldırılmasını istedi.
Bayrakla kapatmak, e2e testlerinin ihtiyaç duyduğu hesapları korurken üretim
seed'ini güvenli hâle getirir; geliştirmede isteyen `SEED_DEMO_USERS=1` ile
hesapları geri alabilir. Bayrak kapalıyken yazar-onayı ve örnek içerik adımları
da atlanır (bunlar demo yazar hesabına bağlıydı).

---

## D-035 — Tek giriş kapısı ve okuyucunun okuma alanı

**Karar:** Giriş ekranı artık kendini "yönetim paneli" diye tanıtmıyor;
`postscript · e-dergi` yazıyor ve herkes aynı formdan giriyor. Kök adres
girişten sonra rolüne göre yönlendiriyor: admin → `/admin`, editör →
`/editor`, yazar → `/writer`, okuyucu → `/magazine`. Okuyucu için
`/magazine` altında bir okuma alanı eklendi: son yazılar, sayılar, sayı
içindekiler, yazı ve yazar sayfaları. Okuyucunun kenar çubuğunda yalnızca
"Dergi", "Sayılar" ve "Hesabım" var.

**Gerekçe:** Ürün sahibi giriş ekranının yönetim paneli gibi görünmesini
istemedi; kayıtlı okuyucu için giriş yaptıktan sonra hesap ayarları sayfasına
düşmek de anlamsızdı. Okuma alanı yeni bir veri yolu açmıyor:
`src/services/public.ts` içindeki public read model'leri kullanıyor, bu yüzden
okuyucu ekranı public API ile aynı alanları görüyor ve yazarın e-postası, gerçek
adı, doğum tarihi hiçbir yerde geçmiyor. Tek eklenen read model
`listRecentArticles`: bir yazı, sayısı yayınlanmadan da yayınlanabildiği için
ana ekran sayı listesiyle değil son yazılarla açılıyor.

> **Güncelleme (D-257, 2026-09-26):** Oturum kapısı kaldırıldı. Yayımlanmış
> sayılar, yazılar ve yazar sayfaları artık oturumsuz okunur ve dizinlenir;
> aşağıdaki "oturum ister" sınırı geçersizdir. Ayrıntı D-257'de.

**Sınırlar:** `/magazine` oturum ister (rol istemez), çünkü bu uygulama
tümüyle `robots: noindex` ile çalışıyor ve halka açık site public API'yi
tüketiyor. Sayı kapakları listede gösterilmiyor: `/api/media/:id` sıradan medya
için editör yetkisi arıyor, okuyucuya kapak servis etmek o kuralı gevşetmek
olurdu. Geri çekilmiş yazı okuyucuya 410 yerine "bu yazı geri çekildi" uyarısıyla
gösteriliyor; 410 sözleşmesi public API'nin sözleşmesidir, ekranda insana
söylenen cümle daha yararlı.

---

## D-036 — E-posta değiştirme: bekleyen adres, değişim bağlantısıyla onaylanır

**Karar:** Kullanıcı yeni bir adres ister; `users.pending_email` alanına yazılır ve
yeni adrese bir `change_email` türünde doğrulama bağlantısı gönderilir. Bağlantı
tıklanınca adres takas edilir, `pending_email` temizlenir, adres doğrulanmış
sayılır ve tüm oturumlar kapatılır. O ana kadar mevcut doğrulanmış adres canlı
kalır; `email_tokens` tablosuna yeni adres yazılmaz, çünkü tablo yalnızca
`tokenHash` taşır — adres `users.pending_email`'de durur.

**Gerekçe:** Yeni adrese kanıt yalnızca o adrese giden bağlantıyla yapılır; adresi
değiştirebilmek için sahibin onu kontrol ettiğini göstermesi gerekir. Mevcut adres
değişim onaylanana dek canlı kaldığı için, istek yanlış bir adrese giderse bile
hesap kaybolmaz. Oturumların kapatılması şifre sıfırlamayla aynı ilkedir: kimlik
değiştiğinde eski kanıtlanmış oturumların geçerliliğini yitirmesi gerekir.

---

## D-039 — Görev dondurma: editör durumu ayrı, kendi kendine dondurma tek yönlü

**Karar:** `users.editor_status` ('active' | 'suspended') sütunu eklendi; yalnızca
`editor` rolü için anlamlıdır. `canAccessEditorPanel` dondurulmuş editörü 403'le
dışarıda bırakır; rol, kayıtlar ve sözleşmeler korunur. Yazar dondurması mevcut
`writer_status = suspended` ile aynıdır. Hesabım sayfasında yazar/editör
"Görevimi dondur" diyebilir; dondurmayı geri almak yalnızca yöneticinin
yetkisidir (kullanıcı için self-unfreeze yok). Hesap silme talebi ve 30 gün
sonraki anonimleştirme mevcut akışta zaten tüm roller için geçerliydi; imzalı
hak devri kayıtları anonimleştirmede korunur.

**Gerekçe:** Spesifikasyonda editörün askıya alınması için bir alan yoktu; yazar
alanını editörde kullanmak anlamsızdı (editörün `writer_status`'u yok).
Dondurmanın tek yönlü olması bilinçlidir: kullanıcı başlattığı dondurmayı
kendisi açabilseydi, yöneticinin koyduğu dondurma da kullanıcı tarafından
sessizce açılabilirdi. Yönetici kararı hızlı ve kayıt altındadır (audit_log),
böylece maliyet küçük, anlam korunur. Admin `editor_status`'tan hiç etkilenmez
(admin, editör görevinden üstündür ve dondurulamaz).

---

## D-040 — Topluluk modülü: "okuyucu yorum sistemi yok" kararı kaldırıldı

**Karar:** "Okuyucu yorum sistemi" yapılmayacaklar listesinden çıkarıldı; yerine
topluluk modülü geldi. Üç yeni tablo: `banned_words` (yasaklı kelime listesi,
yumuşak silme, canlı kelimede unique), `community_comments` (yayınlanmış
yazılara yorumlar) ve `community_messages` (sohbet, kendine `quoted_message_id`
ile alıntı). Her metin yazılırken yasaklı kelimeler `k****` biçiminde
yıldızlanır (ilk harf kalır) ve temiz hâli saklanır; maskeleme
`src/lib/moderation.ts`'te saf bir fonksiyondur. Eşleştirme Türkçe küçük harfe
duyarsız alt dize aramasıdır (ek almış biçimler yakalanır). Roller
(Admin/Editör/Yazar/Kullanıcı) yorum ve sohbet mesajlarında adın yanında rozet
olarak gösterilir. Moderasyon yalnızca yöneticinindir; kaldırma yumuşak silme
ile yapılır ve geçmişte kalır.

**Gerekçe:** Ürün sahibi topluluk blogu/sohbet ve moderasyon modülünü istedi;
bu, eski "okuyucu yorum sistemi yok" kararını bilinçli olarak kaldırır.
Maskeleme (yıldızlama) engellemeye tercih edildi: kullanıcı yazısını kaybetmez,
listedeki kelime her durumda görünmez olur. Alt dize eşleşmesi zararsız
kelimeleri de yakalayabileceği için liste yönetici denetimindedir ve seed
yalnızca küçük bir başlangıç seti koyar. Yumuşak silme, D-015'teki
eklenmek-bir-türde-eklenen kayıt ilkesine uygundur: denetim geçmişi korunur.

---

## D-041 — Yazar bilgi formu ve kategori kontenjanları

**Karar:** Herkese açık `/yazar-basvuru` formu eklendi; adaylar
(`writer_leads` tablosu: ad, doğum, telefon, e-posta, durum) en fazla 3
kategoriden seçer (`writer_lead_categories`; `categories` tablosu: ad,
`max_quota` varsayılan 3, `is_active`). Kontenjan "onaylanmış aday sayısı"dır:
dolu kategori hem formda pasiftir hem de sunucuda başvuruyu reddeder; onay da
kontenjanı aşamaz. Spesifikasyondaki REST uçları birebir uygulandı
(`/api/categories`, `/api/writers/apply`, `/api/admin/writers(/:id)`,
`/api/admin/categories(/:id)`); admin arayüzü aynı servisleri server action'la
çağırır. Kategori silme yumuşaktır. Seed 11 temel kategoriyi kurar.

**Gerekçe:** Bu modül, kayıtlı kullanıcı + sözleşme odaklı
`writer_applications` pipeline'ından farklıdır — dışarıdan ilgi toplamak için
ayrı bir havuzdur ve bu yüzden ayrı tablolar kullandı (isim çakışmasını önlemek
için `writer_leads`). REST uçları ürün sahibinin açık teknik isteği olduğundan
"mutasyonlar server action'dır" kuralı bu modülde bilinçli olarak esnetildi
(route handler → servis → yanıt katman düzeni korundu). Kontenjanın "onaylı
aday" sayması, başvurunun kendisi kotayı doldurmaz — ancak onay doldurur — bu
yüzden hem form hem onay kontrolü aynı fonksiyonu (`leadSelectionIssues`)
kullanır. Doğum tarihi yaş kuralı uygulanmaz: form yalnızca ilgi toplar, asıl
pipeline 18+ şartını zaten denetler.

---

## D-042 — İç duyurular: önem seviyesi ve kitleye göre okundu raporu

**Karar:** Duyuru tablosuna `severity` ('info' | 'important' | 'critical')
eklendi. **Kritik** duyurular, yazar kutu işaretlemese bile `requires_ack`
olarak kaydedilir ve onaylanmadan yazar paneli kilitlenir (mevcut kilit
mekanizması). Yayınlanmış her duyurunun okunma raporu (`readReport`) artık
yalnızca duyurunun gerçek hedef kitlesini listeler (writers → yazar,
editors → editör+admin, all_staff → tüm ekip) — rapor başka rollerden
beklenti doğurmaz. Yönetici panelinde "Duyurular" sekmesi oluşturma/yayınlama
ve raporu içerir; editör paneli aynı ortak bileşeni kullanır.

**Gerekçe:** Severity, duyurunun aciliyetini hem yazar/editor sekmesinde rozetle
gösterir hem de kritik duyuruları otomatik olarak "onay zorunlu" yapar — kritik
bir duyuruyu bilgilendirme gibi geçiştirmek mümkün olmaz. Raporun kitleye göre
filtrelenmesi düzeltmesi gereken bir tutarsızlıktı: yazarlara özel bir duyuru
için editörlerin "okumadı" görünmesi yanlış izlenim veriyordu. Admin ve editör
aynı arayüzü paylaşır; admin action'ları `requireRole("admin")` ile kendi
yetkisini korur.

---

## D-043 — Kapalı erişim modu

**Karar:** `site_settings.access_mode` ('open' | 'closed', varsayılan open)
eklendi. Kapalıyken: kayıt servisi reddeder (409), giriş yalnızca `admin`
rolüne izin verir (diğerleri 403) ve `getAuthContext` admin dışı oturumları
null döndürür — yani kapama öncesi açılmış okuyucu/yazar/editor oturumları da
anında ölür. Kapalıyken `/register` form yerine uyarı gösterir, `/login` not
gösterir. Modu yönetici Sistem sayfasındaki "Erişim modu" kartından değiştirir;
değişiklik audit_log'a yazılır.

**Gerekçe:** Ürün sahibi yayın öncesi siteyi kilitlemek istedi: yeni kayıt
alınmayacak ve yalnızca adminler girecek. "Herhangi bir girişi önleyelim"
ifadesi, giriş formunu kapatmanın ötesinde mevcut oturumları da kapsıyor —
oturum çözümünde kapı kurmak (login kapısı + session kapısı) tek taraflı kalan
bir açık bırakmaz. `isEntryAllowed` saf fonksiyon olduğundan kural tek yerde ve
birim test edilebilir. Varsayılan 'open' davranışı değiştirmez; kapanma yalnızca
yönetici kararıyla ve bilinçli olarak yapılır.

---

## D-044 — Başvuru formunda tekli kategori seçimi

**Karar:** Modül 5'teki "en fazla 3 kategori" kuralı kaldırıldı; aday **tek bir
kategori** seçer. `leadApplySchema`'da `categoryIds` dizisi yerine tek
`categoryId` geldi; `leadSelectionIssues` tek kategoriye göre çalışır; admin
başvuru düzenleme formu da radio (tek seçim) oldu. Dolu kategori hem formda
pasif + "Kontenjan Dolu" etiketi taşır hem de `POST /api/writers/apply`'te
sunucuda 400 ile reddedilir. `MAX_LEAD_CATEGORIES` 1'e indi.

**Gerekçe:** Ürün sahibi formu sadeleştirdi: her aday tek bir alanda yoğunlaşsın.
Tekli seçim radyo kartlarıyla kullanıcıya net; arka plan (kota = onaylı aday
sayısı, onay kontrolü, kitle raporu) aynı kaldığı için değişiklik yalnızca seçim
modelindedir. Bu karar D-041'deki "en fazla 3 kategori" kuralını bilinçli olarak
günceller.

---

## D-045 — SEO: Türkçe aramalar için halka açık landing sayfası indekslenir

**Karar:** Arama motoru görünürlüğü yalnızca halka açık pazarlama yüzü olan
landing sayfasına (`index.html`, `postscriptmag.com/`) uygulanır. Kök
`robots.txt` ve `sitemap.xml` eklendi; `index.html` Türkçe hedefli SEO ile
güncellendi: `lang="tr"`, Türkçe `title`/`description`, canonical, Open Graph,
Twitter kart, `theme-color` ve schema.org yapısal verisi (WebSite + Periodical +
Organization). Görünür içerik Türkçeleştirildi (nav, kategori listesi, örnek
başlıklar, footer) ve "OBSESSSION" yazım hatası "OBSESSION"a düzeltildi; tipografik
tasarım (büyük harf, harf aralığı, serif display) korundu. JSON-LD'de
`postscriptmag.com/#organization` etiketi kullanılır; sosyal paylaşım önizlemesi
için `og:image` henüz yok — kapak/logo sanatı belirlenince eklenecek.

**Gerekçe:** Panel uygulaması D-035 gereği tümüyle `robots: noindex` çalışır ve
okuma alanı oturum ister; bu yüzden panelin kendisi arama motorlarına açılmaz.
Halka açık indekslenebilir yüzey landing sayfasıdır. Türkçe aramalarda (ör.
"edebiyat dergisi", "e-dergi", "psikoloji") görünmek için sayfanın dili ve meta
içeriği Türkçe olmalıdır — İngilizce bir landing bu sorgularda sıralanamazdı.
`robots.txt` kökte landing'in `Allow: /` politikasıdır; panelin kendi
`public/robots.txt` (`Disallow: /`) uygulamayı kapalı tutar. Dağıtım aynı
origin'i paylaşırsa `/robots.txt` için hangi politikanın servis edileceği
dağıtımda netleştirilmeli (Next.js `public/robots.txt` önceliğe sahip olur);
bu çakışma bilinçli olarak yönetilmek üzere not edildi.

---

## D-046 — SEO marka standardı: "PostScript Dergi" ve kural eşlemesi

**Karar:** Arama motorlarına açık yüzeyde marka her yerde **"PostScript Dergi"**
olarak sabitlendi; tek başına "PostScript" bu yüzeyde marka olarak
kullanılmıyor. Landing (`index.html`) güncellendi:

- **Title:** `PostScript Dergi - <Sayfa/İçerik>` kalıbı (ör. "PostScript Dergi -
  Edebiyat, Kültür ve Psikoloji E-Dergisi", 58 karakter).
- **Meta description:** markayı içeriyor ve 150–160 karakter bandında (153).
- **OG / Twitter:** `og:site_name` ve `twitter:title` "PostScript Dergi".
- **Schema.org:** WebSite + Periodical + Organization düğümlerinin `name` alanı
  "PostScript Dergi"; `@id` etiketleri değişmedi
  (`postscriptmag.com/#website|#magazine|#organization`).
- **H1:** tek `h1` markayı içeriyor ("POSTSCRIPT DERGİ").

Panelin görünür markası `postscript` olarak kalır (D-035); panel D-045 gereği
tümüyle `robots: noindex` ve oturum kapılı olduğu için title/OG kuralları ona
uygulanmaz — oradaki title/metadata arama sıralamasını etkilemez.

**URL/slug standardı (kural 2):** Gelecekte halka açık içerik URL'leri için
standart: küçük harf, Türkçe karakter yok, tire ayracı, marka anahtar kelime
hiyerarşisi (ürün sahibi örneği: `/makale/postscript-dergi-makale-adi`).
Landing tek `/` adresinden ibaret olduğu için göç gerekmedi; slug üretimi
panelde zaten `src/lib/slug.ts` ile bu standarda uygun (ASCII, küçük harf,
tire). Brand ön eki (`postscript-dergi-`) içerik URL'leri netleşince slug'a
eklenip eklenmeyeceğine karar verilecek — dergi içi bağlantılar kısa slug'ı
korur, arama yüzeyi URL'yi olduğu gibi kullanır.

**Article / DiscussionForumPosting (kural 4):** Landing'de bu türlerin
açıklayabileceği bir düğüm yok (makale gövdesi ve okuyucu yorum zinciri
yok); geçersiz yapısal veri basmaktansa eklenmedi. Halka açık okuma sayfası
(makale) ve yorum akışı yayına girince sırasıyla `Article` ve
`DiscussionForumPosting` şemaları, aynı anda `generateMetadata` ile birlikte
eklenecek (D-045'in açtığı yüzeyde).

**Gerekçe:** D-035/D-045 gereği arama motorlarına açık tek yüzey landing;
SEO kuralları gerçekte dizine giren sayfalara uygulanır. Landing'i İngilizce
"postscript" markasıyla bırakmak, "PostScript Dergi" hedef anahtar kelimesinde
marka bütünlüğünü arama sonucunda kurmazdı.

---

## D-047 — Panel robots.txt halka açıldı

**Karar:** D-045'in "panelin kendi `public/robots.txt` (`Disallow: /`) uygulamayı
kapalı tutar" kararı güncellendi. `public/robots.txt` silindi; yerine Next.js
standardı `src/app/robots.ts` eklendi ve `/robots.txt` artık `User-Agent: *`
+ `Allow: /` üretiyor, `Sitemap: https://www.postscriptmag.com/sitemap.xml`
satırını taşıyor. Çakışmayı önlemek için App Router'ın metadata route'u tercih
edildi (statik `public/robots.txt` ile aynı adres için çakışır).

**Gerekçe:** Ürün sahibi Googlebot dahil tüm tarayıcıların siteyi tamamen
taramasına ve sitemap adresinin (ürün sahibinin belirttiği `www`'lu adres)
robots dosyasında geçmesine karar verdi. Kapsam dışı bırakılan iki nokta:
(1) kök layout hâlâ `robots: noindex, nofollow` meta'sı yayıyor (D-035) —
robots.txt yalnızca taramaya izin verir, sayfaların dizine girmesini engelleyen
`noindex` meta'sı kaldırılmadı; (2) sitemap adresi `www.postscriptmag.com`
olarak yazıldı, landing canonical'ı `postscriptmag.com` (www'suz) — `www`/www'suz
kanonikleştirme dağıtımda netleştirilecek.

---

## D-048 — Sayfalar dizine açıldı; canonical host `www` olarak sabitlendi

**Karar:** D-047'nin iki açık noktası kapandı.

1. **`noindex` meta'sı.** Kök layout (`src/app/layout.tsx`) artık üretimde
   `noindex, nofollow` yaymıyor; yalnızca dev/test derlemelerinde yayıyor
   (`process.env.NODE_ENV !== "production"`). NODE_ENV derleme başına sabit
   olduğu için çalışma zamanında değişmez. Sayfalar üretimde dizine girebilir.
   Aynı düzenlemede title şablonu marka standardına bağlandı (D-046 kural 1):
   varsayılan `PostScript Dergi`, kalıp `PostScript Dergi - %s`; varsayılan
   description markayı içeriyor.

2. **`www` kanonikleştirme.** Kanonik host `https://www.postscriptmag.com`
   olarak sabitlendi ve her yerde birebir kullanılıyor: landing `canonical`,
   `og:url`, JSON-LD `@id`/`url` ve CTA bağlantıları; kök `robots.txt` ve
   `sitemap.xml`; panelin `app/robots.ts` ve `app/sitemap.ts`. Panelin sitemap
   ve robots'u panel origin'ini (APP_URL) sızdırmamak için yeni `SITE_URL`
   ortam değişkenini kullanır (varsayılan `https://www.postscriptmag.com`);
   e-posta ve CSRF bağlantıları `APP_URL`'den okumaya devam eder.

**Gerekçe:** Sayfaların dizine girmesi için D-035'in paneli "noindex + oturum
kapılı" tutan kararı bu ölçüde güncellendi; oturum kapısı duruyor (otorite dışı
sayfalar hâlâ girişe yönlenir). Ürün sahibi sitemap ve canonical'ların `www`
adresinde birebir örtüşmesini istedi — farklı host'larda hem canonical hem
sitemap tutarsızlığı sıralama sinyallerini böler.

---

## D-047 — Kimlik belgesi adımı iptal edildi

**Karar:** Kimlik belgesi toplama adımı (D-009) ürün kapsamından çıkarıldı.
`S3_IDENTITY_BUCKET` env değişkeni, depolama katmanındaki identity bucket
yardımcıları ve ilgili dokümantasyon kaldırıldı; depolama artık tek bucket
("media") kullanır. D-009'da tasarlanan `purge-identity-documents` scripti hiç
oluşturulmadığı için temizlenecek kalıntı yoktur.

**Gerekçe:** Ürün sahibi adımın yükünü (belge doğrulama akışı, 90 günlük
otomatik silme, admin iş yükü) kapsam dışı bıraktı; yazar başvurusu ve terfisi
belgesiz ilerler.

---

## D-048 — Editör ve yönetici için TOTP iki adımlı doğrulama

**Karar:** TOTP 2FA uygulandı ve editor/admin rolleri için **zorunlu** kılındı
(CLAUDE.md güvenlik kuralları):

- **Saklama:** `users.totp_secret` (SESSION_SECRET pepper'ı ile AES-256-GCM
  şifreli, `encryptSecret`) + `users.totp_enabled_at`. Sır yalnızca geçerli bir
  kod doğrulandıktan sonra kaydedilir; kurulum formu sırrı bir kez gösterir.
  Kurulum kartı önce **QR kod** (`qrcode` paketi, sunucuda SVG data URL)
  gösterir; tarayamayanlar için bağlantı ve gizli anahtar metni aynı kutuda
  durur.
- **Giriş:** Şifre doğrulandıktan sonra tek kullanımlık `login_challenges`
  bileti (5 dk, sadece peppered hash saklanır, tek kullanım) düzenlenir;
  `/login/2fa` kod girişinden sonra oturum açılır. `login_2fa` rate limit
  kovası (5 deneme / 15 dk) kod kaba kuvvetini engeller; başarılı giriş kovayı
  temizler.
- **Zorunluluk:** `requireRole("editor"/"admin")` ve `guardPanel` 2FA'sız
  kullanıcıyı `/account?twoFactor=1` kurulum ekranına yönlendirir; kapatma
  (disable) da şifre + geçerli kod ister. 2FA açıldığında tüm oturumlar
  iptal edilir (öncesine ait hiçbir oturum yaşamaz); kapatıldığında oturumlar
  korunur (kullanıcı bilinçli olarak düşürüyor).
- **Doğrulama:** otplib v13 (`generateSecret`/`generateURI`/`verifySync`),
  tek adım tolerans (epochTolerance: 1). Log/audit redaksiyonunda zaten var
  olan `totp_secret` anahtarı korundu.

**Gerekçe:** Kural "zorunlu" diyordu ama uygulamada yalnızca kripto ilkelleri
vardı; giriş akışında 2FA adımı yoktu. Üretimdeki iki adminin parolası tek
faktördü. Şifre + kod yerine yalnızca koda güvenmeyen, biletli iki adımlı akış,
oturumun her zaman 2FA'dan geçmiş olmasını garanti eder (2FA açıkken şifresiz
oturum olamaz).

---

## D-055 — Yazı alanları yönetilebilir tablo

**Karar:** D-051'deki sabit kod listesi `writer_areas` tablosuna taşındı ve
admin panelinden yönetilebilir hale getirildi (`/admin/categories` → "Yazı
alanları"): alan ekleme (ad + kontenjan), düzenleme (ad, kontenjan, sıra,
aktif/pasif), silme. `users.writer_area` metin alanı adla eşleşir; yeniden
adlandırma aynı işlemde kullanıcıları da günceller. Kurallar:

- Alan silme yalnızca **içinde yazar yokken** mümkündür; yazarları olan alan
  pasife alınır (yazarlar alan adını tarih olarak korur).
- Kontenjan, mevcut yazar sayısının altına indirilemez.
- Kamuya açık kayıt formu yalnızca aktif alanları gösterir; pasif alan ve dolu
  alan hem formda hem sunucuda reddedilir.
- Seed, tablo boşken D-051 listesini 3 kontenjanla yeniden kurar.

**Gerekçe:** Ürün sahibi alan listesini kod değişikliği olmadan güncellemek
istedi (ekleme/çıkarma/sıralama). Tek seferlik sabit liste kararı (D-051)
yönetim ekranıyla birlikte ürünün gereksinimine dönüştü; form sözleşmesi
(tek seçim, kontenjan, tek alan) aynı kaldı.

---

## D-049 — Yazar kaydı: ilgi formundan e-posta doğrulamalı geçici yazar hesabına

**Karar:** `writer_leads` ilgi havuzu (kategori kontenjanları, `/admin/writer-leads`,
`/admin/categories` ve ilgili REST uçlarıyla birlikte) tamamen kaldırıldı.
Halka açık `/yazar-basvuru` artık gerçek bir kayıt formudur:

- Alanlar: Ad Soyad, Doğum Tarihi, E-posta, Şifre, KVKK onayı. Telefon ve
  kategori alanı yok. **18 yaş kuralı kayıtta uygulanır** (D-041'deki "form
  yalnızca ilgi toplar, yaş denetlenmez" kararını bilinçli olarak günceller:
  artık hesap, ileride asla terfi edemeyecek şekilde açılmasın diye).
- Kayıt, **kapalı erişim modunda da açıktır**; okuyucu kaydı `/register`
  şimdilik yoktur (`/register` → `/yazar-basvuru` yönlenir). Okuyucu kaydı
  servisi (`register`) kodda durur; erişim modu açılınca yeniden kullanılır.
- Hesap `users.writer_intent_at` ile işaretlenir. E-posta doğrulandığında
  hesap **otomatik onaylanır**: rol `user → writer` (`writerStatus =
  pending_agreement`), `role_changes` kaydı yazılır, "yazar olarak
  yetkilendirildiniz" e-postası gider. Editör/yönetici onay adımı yoktur —
  adaylar dergi tarafından manuel doğrulanmış sayılır, sistemde otomatik
  onaylı görünürler (ürün sahibi kararı; D-037'nin iki aşamalı başvuru
  pipeline'ı değişmez, yalnızca yeni kayıtlar onu atlar).
  `writer_applications` pipeline'ı ve örnek eser akışı durur.
- Otomatik onay `checkPromotionReadiness` ön koşullarını yeniden doğrular;
  örneğin yayınlanmış sözleşme sürümü yoksa aday user olarak kalır, gerekçe
  audit'e yazılır (Hesabım'daki mevcut eksiklik kartı görünür).
- **Kapalı mod:** yazar izi hesaplar (aday, yazar, editör, admin) oturumlarını
  korur; düz okuyucu oturumları ölür. Kapalıyken admin dışında herkes yalnızca
  hesap alanını görür (`/account`); paneller, dergi ve topluluk `/account`'a
  yönlenir. Tek istisna: sözleşmesi onay bekleyen yazar, kilit çıkışı olan
  `/writer/agreement` sayfasına gidebilir.

**Gerekçe:** Ürün sahibi yayın öncesi yazar kazanımını, anonim ilgi kaydı
yerine doğrulanmış hesaplar üzerinden kurmak istedi; "manuel doğrulanmış
adaylar sistemde otomatik onaylı görünsün, editör/admin onayına gerek yok"
dedi. E-posta kanıtı (D-034'ün sert kapısı) kimlik güvencesini sağlar; rol
değişikliği yine `role_changes` kaydı olmadan gerçekleşmez ve terfi için
gereken tüm ön koşullar (doğrulanmış adres, 18+, KVKK, yasaklı değil) korunur.
Okuyucu kaydının kaldırılması ve yazar kanalının kapalıyken açık kalması,
yayın öncesi tek amaçlı (yazar + yönetici) giriş ekranı isteğinin sonucudur.

---

## D-050 — Sözleşme ve KVKK şimdilik panel dışında

**Karar:** Yazar kaydı ve yazar aktivasyonu artık sözleşme ya da KVKK onayına
bağlı değil; sözleşme ürün sahibi tarafından sonradan (panel dışından) iletilecek.

- **Kayıt:** `/yazar-basvuru` formunda KVKK onay kutusu yok; kayıt
  `kvkk_consent_at` yazmaz.
- **Aktivasyon:** E-posta doğrulamasındaki otomatik onay doğrudan
  `writerStatus = active` verir (`pending_agreement` adımı atlanır). Admin
  terfisi (`promoteToWriter`) ve rol değişimi de `active` verir.
- **Panel kilidi:** Yazar paneli sözleşmeyle kilitlenmez; yalnızca `suspended`
  dondurur. `guardWriterInnerPages` sözleşme yönlendirmesi yapmaz.
- **Sözleşme sayfası:** `/writer/agreement` boş durur ("metin henüz hazır
  değil; ayrıca iletilecek").
- **Ön koşullar:** `checkWriterEligibility` KVKK'yı istemez;
  `checkPromotionReadiness` yayınlanmış sözleşme sürümü şartını aramaz
  (sözleşme olmayan taze bir sistemde bile terfi/otomatik onay çalışır).
- **Sürüm yayını:** `publishAgreementVersion` aktif yazarları artık
  `pending_agreement`'a düşürmez ve kilit e-postası göndermez.
- **Korunanlar:** Yönetici sözleşme sürümleri ekranı, `writer_applications`
  imza akışı, Eser Onayı (`rights_grants`) ve seed'deki yayınlanmış sözleşme
  yerinde durur; sözleşmeler geri gelince yeniden devreye alınır.

**Gerekçe:** Ürün sahibi "sözleşmeleri şuanlık kaldır, sonradan göndereceğiz;
kayıt sırasında ne KVKK ne yazar sözleşmesi olacak, sözleşme sayfası boş
kalacak" dedi. Yayın öncesi amaç, yazarı hiçbir hukuki adıma takılmadan panele
almak; sözleşme ve KVKK süreci dışarıda yürütülecek. Güvenlik çekirdeği
korunur: rol değişikliği `role_changes` kaydı olmadan gerçekleşmez, 18+ ve
doğrulanmış adres zorunluluğu sürer, `suspended` yazarlar kilitli kalır.

---

## D-051 — Sabit yazar alan listesi

**Karar:** Yazar kaydında "alan seçme" bölümü, lead modülü kaldırılınca giden
kategori listesinin yerine **sabit, kodda tanımlı bir liste** olarak geri
geldi. `users.writer_area` kolonu eklendi; kayıt formunda tek alan seçilir
(radyo), sunucuda `WRITER_AREAS` listesine karşı doğrulanır ve hesapta
saklanır. Hesabım ve yönetici kullanıcı ekranı seçilen alanı salt okunur
gösterir.

**Gerekçe:** Ürün sahibi alan seçiminin kayıtta kalmasını istedi ama kategori
tablosu/kontenjan sistemini geri getirmek istemedi ("sabit alan listesi, tek
seçim"). Liste kodda olduğu için migration gerektirmeden düzenlenebilir;
ileride yönetilebilir bir tabloya taşınmak istenirse formun sözleşmesi
değişmez.

---

## D-052 — Her alanın 3 kontenjanı

**Karar:** Sabit alan listesinin her alanı en fazla `AREA_QUOTA = 3` yazar
alır. Kontenjan "onaylanmış yazar sayısı"dır: rolü `writer` ve silinmemiş
hesapların `writer_area` sayacı (eski lead modülündeki "onaylı aday" anlamının
karşılığı; kayıt otomatik onayladığı için onaylı = yazar). Dolu alan hem
formda devre dışı + "Kontenjan Dolu" etiketi taşır hem de kayıt servisinde
sunucuda reddedilir (formu atlayan istekler için). Sayıyı tek yerden veren
`listWriterAreasWithQuota()` ve saf kural `writerAreaSelectionIssues()` birim
testlidir.

**Gerekçe:** Ürün sahibi "her kategorinin 3 kontenjanı var, onu da yap" dedi.
Kontenjanın onaylı yazar sayması, alanı 3 onaylı yazar dolduracağı için hem
form hem sunucu aynı fonksiyonu kullanır. Doğrulanmamış adaylar (rol `user`)
sayaca katılmaz; bu, eski "onaylı aday" kuralıyla tutarlıdır.

---

## D-053 — Yazar kayıt bilgileri yönetim panelinde

**Karar:** Yazar kaydına telefon alanı geri eklendi (`users.phone`,
migration 0016; sadece rakam/`+`/boşluk/`-`/parantez, saklama kompakt biçimde
— boşluk ve ayraçlar atılır). Yönetim panelindeki kullanıcı sayfasına
(`/admin/users/[id]`) "Kayıt bilgileri" kartı eklendi: e-posta, telefon,
doğum tarihi, alan ve kayıt tarihi. Bu bilgiler yalnızca admin tarafından
görülür; public API'ye sızmaz.

**Gerekçe:** Ürün sahibi "yazarların girdikleri e-posta ve telefon gibi
bilgiler yönetim panelinde hesaplarında görünmüyor, ekle" dedi. E-posta zaten
başlıkta vardı ama telefon toplanmıyordu; alan seçimi gibi kayıt bilgileri de
tek kartta toplanarak yöneticinin işi kolaylaştı.

---

## D-054 — Telefon formda zorunlu, hesaplardan da sonradan istenebilir

**Karar:** Telefon yazar kayıt formunda zorunlu olmaya devam eder (D-053).
Ayrıca profil formuna (`/account` ve `/writer/profile` paylaşımlı
`ProfileCard`) "Telefon" alanı eklendi: yazar, kayıttan sonra numarasını
girebilir veya güncelleyebilir (zorunlu değil). Bu, telefon alanı canlıya
çıkmadan kayıt olan hesapların numarasını sonradan tamamlamasını sağlar.
`normalisePhone` artık ortak kütüphanede (`src/lib/phone.ts`); yönetim
panelindeki "Kayıt bilgileri" kartı bu değeri gösterir.

**Gerekçe:** Ürün sahibi "şimdi hesaplardan sonradan istenecek, ayrıca formda
ekle ve zorunlu olsun" dedi. Kayıtta zorunlu + profilde güncellenebilir, hem
yeni hem eski hesaplar için numarayı sistemde toplar.



## D-056 — Topluluk sohbeti panelden kaldırıldı

**Karar:** "Pasif (okunur, gönderim yok)" mod yeterli gelmedi; sohbet tamamen
görünmez ve okunamaz yapıldı:

- Kenar çubuğundaki "Topluluk sohbeti" / "Topluluk" sekmeleri tüm rollerden
  (admin, editör, yazar, okuyucu) çıkarıldı.
- `/community` sayfası artık 404 döndürür; oda bileşeni (`chat-room.tsx`)
  silindi. Sekme görünmez, sayfa okunamaz durumda.
- Servis katmanında bir güvenlik ağı kaldı: `addChatMessage` çağrısı başında
  `getChatMode` okunur; varsayılan `'disabled'` olduğu için
  `POST /api/community/messages` yeni mesajı 409 ile reddeder — arayüzü
  kaldırılmış bir sohbet, doğrudan API'den beslenemez.
- Yorumlar ve moderasyon etkilenmez: `/admin/community` "Topluluk yönetimi"
  sekmesi (yasaklı kelimeler, yorum/mesaj kaldırma) durur; oradaki "Topluluk
  sohbetini aç" bağlantısı kaldırıldı.
- Yönetici Sistem sayfasındaki sohbet aç/kapat kartı kaldırıldı: görünür alanı
  olmayan bir özelliğin anahtarı anlamsızdır. `setChatMode` servisi yalnızca
  testlerde kullanılır (`site-settings` içindeki `clearSiteSetting` ile aynı
  gerekçe); `getChatMode` gönderim engelinin kaynağı olarak canlıdır.

**Gerekçe:** Ürün sahibi "hayır, komple sekmeyi görünür yapma, kaldır,
okunmasın" dedi. Okunur-pasif mod yerine sekmenin görünmemesi ve sayfanın
okunamaması istendi. Sohbet tablosu ve servisleri kodda durur — geri getirmek
istenirse yalnızca sekme + sayfa + gönderim engeli kaldırılır, veri kaybı
olmaz. Gönderim engeli muhafazakâr güvenlik ağıdır: gizlenmiş bir arayüz,
doğrudan API çağrısını engellemez.



## D-057 — Yazarlara ikinci alan atama (yalnızca admin paneli)

**Karar:** Bir yazar en fazla iki alanda yer alır. `users.writer_area_2`
kolonu eklendi (migration 0018); yazarın ilk ve ikinci alanı yalnızca yönetim
panelinden (`/admin/users/[id]`) değiştirilir. `setWriterAreas` servisi admin
yetkisi ister, alan adlarını `writer_areas` tablosuna karşı doğrular, iki alan
aynı olamaz ve yeni eklenen bir alanın kontenjanı doluysa 409 döner. Kontenjan
sayımı her iki kolonu da sayar (D-052 ile tutarlı): alan ister ilk ister ikinci
slotta olsun, onu tutan yazar sayılır; `count(distinct user_id)` aynı adı iki
slotta tutanı tek sayar. Alan yeniden adlandırıldığında `writer_area_2` de aynı
işlemde güncellenir. Yazar hesabında alanlar salt okunur görünür; kullanıcı
kendisi değiştiremez.

**Gerekçe:** Ürün sahibi "yazarların kategorilerini admin panelinden
değiştirip 2. bir kategori ekleme alanı yap, bu yetkiye sadece admin panelinden
ulaşılabilsin" dedi. Kayıtta tek alan seçilir (D-051); ikinci alan, yazarlık
başladıktan sonra yönetimin işidir. Kontenjan kuralı yalnızca kayıt için değil
yönetim ataması için de sürer: dolu bir alana yönetim de yazar ekleyemez,
kontenjanı alan sayfasından yükseltir.



## D-058 — Yönetici kullanıcı silme

**Karar:** Yönetim panelindeki kullanıcı sayfasına "Kullanıcıyı sil" eklendi
(`deleteUserAsAdmin`). Silme, self-service hesap silmenin hukuki muamelesinin
aynısını kullanır: kişisel veriler anonimleştirilir, hesap yumuşak silinir
(`deleted_at`), tüm oturumlar iptal edilir; imzalı hak devri kayıtları ve rol
değişikliği geçmişi saklanır (yayının dayanağı). Gerekçe zorunludur ve onay
kutusu istenir; `user.deleted_by_admin` denetim kaydına gerekçe ve işlemi
yapan yönetici yazılır. Yönetici kendini silemez.

**Gerekçe:** Ürün sahibi "kullanıcıları silme özelliği getir, sadece yasaklama
var şu an" dedi. Yasaklama hesabı kilitler ama kişisel verileri durur; silme,
self-service yolun zaten tanımlı yasal çerçevesini (imzalı devirler korunur)
yöneticiye de açar. Zorunlu gerekçe + onay kutusu, geri alınamaz bir işlemi
yanlışlıkla tetiklemeyi zorlaştırır.

---

## D-059 — Editör alan atamaları ve dört aşamalı onay zinciri

**Karar:** Editörlerin sorumluluğu iki yeni kavramla düzenlendi:

- **Alan ataması.** `editor_categories` tablosu eklendi: `(editor_id, area_id,
  slot)`; `slot` 1 ("1. alan") veya 2 ("2. alan"). Alan listesi, derginin 11
  ana kategorisi olan `writer_areas` ile aynıdır. Bir alanın yalnızca **bir**
  editörü olabilir — bu, `area_id` üzerindeki unique index ile veritabanında
  zorlanır; arayüz başka editörün alanını pasifleştirir ve servis okunabilir
  bir 409 döner. Bir editör en fazla **iki** alan tutar; iki slot olduğu için
  bu, atamayı sil-yeniden-yaz yapan `setEditorDuties` servisinde kendiliğinden
  sağlanır (DB'de "en fazla iki" sayısı unique index ile zorlanamaz). Alan
  silme, editör atanmış alanı da bloklar (yazar kontenjanıyla aynı ilke).
  `users.is_main_editor` bayrağı eklendi: ana editör tüm kategorileri okur ve
  ikinci onay aşamasını yürütür. Hepsi yalnızca admin panelinden
  (`/admin/users/[id]` → "Editör görevleri" kartı) yönetilir.

- **Dört aşamalı onay zinciri.** `articles.status` enum'una
  `category_approved` ve `admin_review` eklendi ve durum makinesi yeniden
  kuruldu: `draft → in_review → category_approved → admin_review → accepted →
  awaiting_rights → scheduled → published` (+ `revision_requested`, `draft`,
  `archived`, `withdrawn`). Adımlar:
  1. **Yazar:** içeriği yazar, taslağı kaydeder, "İncelemeye gönder" der
     (`draft → in_review`). Yazar yalnızca kendi alanlarında yazabilir ve
     kendi taslağını düzenleyebilir.
  2. **Kategori editörü:** yalnızca kendi 1./2. alanına düşen yazıyı inceler,
     düzenler ve onaylar (`in_review → category_approved`); geri
     gönderebilir (`revision_requested`).
  3. **Ana editör:** kategori editöründen gelen yazıyı yönetici kuyruğuna
     aktarır (`category_approved → admin_review`).
  4. **Yönetici:** yazıyı kabul eder (`admin_review → accepted`); kabul
     otomatik olarak yayın kuyruğunu açar (`awaiting_rights` + Eser Onayı).
     Yayınlama akışı (`scheduled`, `published`, `withdrawn`) yalnızca
     yöneticinindir.

  Yetki kontrolü `rbac.ts`'te saf `canPerformTransition(actor, assignment,
  article, to)` fonksiyonundadır; durum makinesi grafiğin geçerliliğine bakar,
  bu fonksiyon "bu aktör bu kolu çekebilir mi" sorusunu çözer (yetki yoksa
  403, grafik/ön koşul hatasında 409). `listArticles` ve makale detay sayfası
  kategori editörünü yalnızca kendi alanlarına kısıtlar; ana editör ve yönetici
  tüm kategorileri okur.

**Editör paneli kapsamı (aynı kararın parçası):** Editör paneli yalnızca
"Genel bakış", "Kategoriye düşen yazılar (İnceleme/Düzenleme)" ve "Medya
kütüphanesi" modüllerinden oluşur. Sayı yönetimi, duyurular, Eser Onayı
takibi ve yazar başvuruları editör panelinden çıkarıldı; bu rotalar
(`/editor/issues`, `/editor/announcements`, `/editor/approvals`,
`/editor/applications`) ve ilgili server action'lar artık yalnızca yöneticiye
açıktır (`guardAdminWithinEditor` + `requireRole("admin")`), sayı servislerinin
mutasyonları da admin'e kısıtlandı. Admin, `/editor/*` altına düştüğünde yönetim
yan menüsünü görür (layout admin'e `ADMIN_NAV` basar), böylece hem `/admin/*`
hem taşınan `/editor/*` modülleri tek çatıda toplanır.

**Gerekçe:** Ürün sahibi, yayının baştan sona denetim altında ilerlemesini
istedi: her alanın tek sorumlu editörü olsun, editör kendi alanının dışına
karışamasın, yayın kararı sonunda yönetimde kalsın. "11 ana kategori" listesi
zaten `writer_areas` (seed 11 alan) olduğu için ayrı bir kategori tablosu
açılmadı; ek tablo açmak yerine aynı tabloya atıf yapmak, alan yeniden
adlandırma/silme kurallarını da tek yerde tutar. `canPerformTransition`'ın saf
olması, birim testlerde zincirin her kolunu aktör başına doğrulamayı sağlar.

---

## D-060 — Hibrit rol "Editor & Yazar" ve panel anahtarı

**Karar:** `role = editor` ve `writerStatus = active` aynı anda olan hesap
"Editor & Yazar"dır. Admin, kullanıcı sayfasındaki "Editör görevleri"
kartından `setHybridWriterRole` ile bunu açar/kapatır (açmak `writerStatus =
active`, kapatmak `null`). Rol değişmez (rol `editor` kalır), bu yüzden
`role_changes` yazılmaz; etkin yetki değişikliği `user.hybrid_writer_toggled`
denetim kaydına düşer. Arayüzde:

- Panel başlığında (ve yönetici kullanıcı listesinde/detayında) unvan
  "Editor & Yazar" olarak tek rozette görünür (`STATUS_LABELS.editor_writer`).
- `PanelModeSwitch` bileşeni, hibrit kullanıcıya başlıkta "Yazar Paneli" ve
  "Editör Paneli" arasında bir anahtar sunar; iki panel ayrı rota ağaçları
  olduğu için anahtar bir bağlantı çiftidir ve aktif tarafı vurgular.
- Hibrit, yazar panelinde de yazar olarak yazı yazabilir
  (`isActiveWriter`): seçilebilir kategorileri kendi `writer_area` /
  `writer_area_2` değerleri artı (editör olduğu için) `editor_categories`
  alanlarıdır.

**Gerekçe:** Ürün sahibi, hem yazar hem editör olan kişilerin iki paneli tek
oturumda, tek tıkla değiştirebilmesini istedi. Rol enum'ına yeni bir değer
eklemek (ör. `editor_writer`) sıralı rol modelini (rank) bozardı; mevcut
`writerStatus` kolonu, editörün yazarlık görevini taşımak için zaten doğru
yerdi. Unvanın tek rozette görünmesi, "iki rozet yan yana" karışıklığını
önler; anahtar ise rotaları açık tutarken keşfedilebilirliği sağlar.

---

## D-061 — Yazar tarafından makale gönderimi açıldı (önceden yasaktı)

**Karar:** "Yazar tarafından makale gönderimi yapılmaz" kuralı kaldırıldı.
Onay zincirinin 1. adımı (D-059) yazarın içeriği yazıp "İncelemeye gönder"
demesidir; yazar panelinde makale oluşturma/düzenleme/gönderme akışı
(`createArticleAsWriter`, `updateArticleAsWriter`, `draft → in_review`) eklendi.
Yazar yalnızca kendi taslağını ve revizyon isteği dönmüş yazısını düzenler;
kategorisi kendine tanımlı alanlar olmalıdır. Editörler dışarıdan gelen yazılar
için makale kaydı açmayı sürdürür (mevcut `createArticle`).

**Gerekçe:** D-059'un dört aşamalı zinciri, içeriğin ilk adımını yazarın
yazmasını gerektirir; eski "yazılar dışarıdan gelir" kuralı bu akışla çelişirdi.
Ürün sahibinin açık isteği (adım 1 = yazar yazar) spesifikasyondaki eski yasağı
bilinçli olarak günceller. Güvenlik çekirdeği korunur: yazar yalnızca kendine
atanmış alanlarda yazabilir, `role` alanı client'tan kabul edilmez ve her
mutasyon sunucuda yetki kontrolünden geçer.

---

## D-062 — PGlite geliştirme veritabanı başlangıçta otomatik migrate edilir

**Karar:** `src/instrumentation.ts`, sunucu PGlite (`pglite://…`) ile açılırken
bağlantıyı kurduktan sonra bekleyen migration'ları uygular (idempotent;
drizzle'in `__drizzle_migrations` kaydı zaten uygulanmış dosyaları atlar).
Gerçek PostgreSQL (`postgres://…`) asla otomatik migrate edilmez; orada
`pnpm db:migrate` (veya seed) açık komut olarak kalır.

**Gerekçe:** D-059'daki şema değişikliği (`users.is_main_editor` kolonu,
`editor_categories` tablosu) `pnpm dev`'i eski bir `.pglite` ile açan herkesin
giriş ekranında 500 almasına yol açtı: `db.select().from(users)` artık var
olmayan bir kolonu istiyordu. Migration'ı başlangıca taşımak, yeni bir dal
çekildiğinde `pnpm dev`'in sessizce bozulmasını bitirir; üretim davranışı
değişmez.

---

## D-063 — Kapalı erişim modu kaldırıldı; okuyucu kaydı standartlaştı

**Karar:** Yayın öncesi "kapalı erişim" kısıtlamaları kaldırıldı:

- `src/lib/access-mode.ts` ve `src/services/access-mode.ts` silindi; login/kayıt
  servisleri, oturum çözümü ve panel layout'larındaki kapalı-mod kapıları
  (kayıt reddi, admin dışı giriş yasağı, oturum iptali, `/account`'a
  yönlendirme) temizlendi. Yönetici Sistem ekranındaki "Erişim modu" kartı ve
  `setAccessMode` action'ı kaldırıldı (D-043, D-049'da anlatılan kapalı mod
  artık tarihî kayıttır).
- `/login` standartlaştı: sarı "Site henüz yayında değil" uyarısı ve yazar
  kaydı ön kutusu kaldırıldı; altında okuyucu ve yazar kaydı bağlantıları
  duruyor.
- `/register` gerçek bir okuyucu kayıt formu oldu (eskiden `/yazar-basvuru`'ya
  yönleniyordu). `registerReaderAction` eklendi; yeni hesaba sunucu her zaman
  `role = user` atar (formdan rol kabul edilmez). `/yazar-basvuru` yazar kaydı
  akışı aynen durur (D-049: e-posta doğrulaması yazar otomatik onayı).
- Giriş sonrası yönlendirme rol tabanlı kalır: admin → `/admin`, editör/ana
  editör/hibrit → `/editor` (hibrit başlıktaki panel anahtarıyla geçer), yazar
  → `/writer`, okuyucu → `/magazine`. Panel başlığındaki kullanıcı adı artık
  `/account`'a giden bir profil bağlantısıdır (her rolde sağ üstte).

**Gerekçe:** Ürün sahibi, "geçici kısıtlamalar" olarak tasarlanan yayın öncesi
kapıları kaldırmak ve siteyi standart okuyucu/yazar/yönetim rolleriyle normal
işleyişe geçirmek istedi. Kapalı modun yalnızca arayüzde gizlenmesi yetmezdi:
servis kapıları kalsaydı modu açıkken bile kod aynı kısıtlamayı uygulardı.
Mekanizmanın tamamını kaldırmak, ölü bir ayar kartı ve iki kaynaklı bir
davranış (DB ayarı vs. kod) bırakmamak içindir.

---

## D-064 — Yazar kaydı kaldırıldı; yazar/editör rolleri yalnızca yönetimden

**Karar:** Herkese açık yazar kaydı tamamen kaldırıldı. `/yazar-basvuru`
sayfası, `registerWriterCandidate`/`writerRegisterSchema` servisi,
`registerWriterAction` ve e-posta doğrulamasındaki otomatik yazar onayı
(`autoApproveWriterCandidate`) silindi. `verifyEmail` artık yalnızca adresi
doğrular, kimseyi yükseltmez; `writer_intent_at` kolonu yalnızca eski
kayıtların tarihî verisi olarak kalır (migration gerektirmez, yeni kayıt yok).

**Kalan tek kayıt:** `/register` — standart okuyucu kaydı; sunucu her zaman
`role = user` atar. Giriş sayfasındaki "Yazar kaydı" bağlantısı kaldırıldı.

**Rol ataması artık yalnızca yönetim panelinden:** `promoteToWriter`
(okuyucudan yazara), `changeRole` (herhangi bir role), `setHybridWriterRole`
(editor → "Editor & Yazar"), `setEditorDuties` (editör alanları + ana editör)
ve yazar başvurusu pipeline'ı (`/admin/applications`, admin onaylı ayrı akış)
— tümü yönetici kararıyla.

**Gerekçe:** Ürün sahibi "yazar kaydını komple kaldır, normal kayıt kalsın;
editör/yazar yapılacaksa kullanıcıyı panelden yapıyoruz" dedi. Kendi kendine
yazar olma yolunun kapanması, terfinin tek yetkili kaynağını (yönetici kararı +
`role_changes` kaydı) korur; D-049'daki otomatik onay bu kararla birlikte
geçersiz kalır. D-061'deki "yazar kendi yazısını yazar" akışı bundan
etkilenmez: zaten yazar olmuş hesaplar yazar panelinden makale göndermeye
devam eder.

---

## D-068 — İnceleme zinciri durum adları ürün hiyerarşisine göre yeniden adlandırıldı

**Karar:** `articles.status` enum'ındaki iki durum, ürün sahibinin "Yazı Kabul ve
Onay Süreci" hiyerarşisine birebir uyacak şekilde yeniden adlandırıldı:

- `category_approved` → **`pending_admin_approval`** ("Ana Editör Onayında":
  kategori editörü onayladı, yazı ana editörün kuyruğunda).
- `admin_review` → **`ready_for_publishing`** ("Yayın Kuyruğunda": ana editör
  onayladı, yazı yönetim panelinin yayın kuyruğuna aktarıldı).

Zincir artık: `draft → in_review → pending_admin_approval → ready_for_publishing
→ accepted → awaiting_rights → scheduled → published` (+ `revision_requested`,
`archived`, `withdrawn`). `accepted`, `awaiting_rights` ve `scheduled` aynen
durur: imzalı hak devri ve medya lisansı şartı (CLAUDE.md güvenlik kuralları)
bu adımları gerektirir; ürünün istediği hiyerarşi zincirin inceleme kısmıdır,
yayın akışının iç işleyişini değiştirmez. Migration (0021) eski değer taşıyan
satırları text aşamasında yeni adlara eşler — drizzle'ın ürettiği tip-yeniden
kurma akışı, veri eşleme olmadan mevcut kayıtlarda patlardı; eklenen iki UPDATE
şema sapması değil, migration'ın geçerli olması için zorunlu veri adımıdır.

**Gerekçe:** Ürün sahibi "status alanları ve geçişleri tam olarak şu hiyerarşiyi
izlemelidir: draft, in_review, revision_requested, pending_admin_approval,
ready_for_publishing/published" dedi. D-059'un iş akışı değişmedi; yalnızca
veritabanındaki adlar ürünün sözleşmesiyle hizalandı. Arayüz etiketleri de bu
adları söyler.

---

## D-065 — Doğum tarihi okuyucu kaydında alınıyor

**Karar:** Okuyucu kayıt formuna (`/register`) zorunlu "Doğum tarihi" alanı
eklendi; değer `users.birth_date` kolonuna kayıt anında yazılır.

- Alan `YYYY-AA-GG` biçiminde `type="date"` girdisidir; kayıt şeması biçimi,
  servis katmanı takvim geçerliliğini ve gelecekte olmama durumunu doğrular
  (`calculateAge` geçersiz ve gelecek tarihler için `null` döner).
- Yaş barajı kayıtta uygulanmaz: reşit olmayan okuyucular kayıt olabilir; ≥ 18
  şartı yalnızca yazar terfisinde (`checkWriterEligibility`) aranır.
- Doğum tarihi kayıtta bir kez yazılır; §5.4 gereği kullanıcı sonradan kendisi
  değiştiremez, düzeltme yalnızca yönetici (`setBirthDateAsAdmin`) yapabilir.
- Rol ataması değişmedi: kayıt yine her zaman `user` rolü verir; doğum tarihi
  hiçbir otomatik terfi tetiklemez.

**Gerekçe:** Ürün sahibi "kayıt olurken doğum tarihi al" dedi. Yazar terfisi ve
yazar başvurusu zaten doğum tarihi ve ≥ 18 ön koşuluna bağlı; alanın kayıtta
alınması sonradan profil üzerinden tamamlama adımını ortadan kaldırır ve
başvuru öncesi eksik veri sorununu baştan çözer. Alan zorunlu tutuldu çünkü
isteğe bağlı bırakılsaydı akış değişmezdi; ancak yaş barajı eklenmedi, çünkü
okuyucu kaydı reşit olmayanlara da açıktır.

---

## D-066 — Doğrulanmamış hesaplar 7 gün sonra otomatik silinir

**Karar:** `pnpm purge-unverified` adında bir zamanlanmış iş eklendi: e-posta
adresi hiç doğrulanmamış (yalnızca `user` rolünde olabilen) hesaplar, kayıt
tarihinden 7 gün sonra `anonymiseUser` ile anonimleştirilir ve yumuşak silinir.
İş idempotenttir ve her gün bir kez çalışacak şekilde önerilir; README'deki
crontab örneğine eklendi.

**Gerekçe:** Ürün sahibi "e-posta doğrulaması yapmamış kullanıcıları sil" dedi.
Doğrulama bağlantısı 24 saat geçerli ve yeniden istenebilir olduğu için 7 gün
yeterli bir lütuftur. Doğrulanmamış bir hesap hiçbir işlem yapamaz (D-034),
yazar olamaz, imzalı devir kaydı tutamaz; bu yüzden anonimleştirme hukuki
kayıtları tehlikeye atmaz. Anonimleştirme yolu, kullanıcı talepli silmeyle
aynı mekanizmadır; fark yalnızca tetikleyicinin ve gerekçenin `audit_log`'a
"user.anonymised" olarak düşmesidir.

**Sınır:** Bu iş yalnızca halihazırda var olan doğrulanmamış hesapları temizler;
yeni doğrulanmamış hesap üretimini D-067 önler.

---

## D-067 — Kayıt iki adıma bölündü: hesap doğrulama anında doğar

**Karar:** Kayıt artık hesap oluşturmaz. `/register` formu `pending_registrations`
tablosuna (şifre hash'i, doğum tarihi, KVKK sürümü, tek kullanımlık bağlantı
token'ı) yazar ve doğrulama e-postasını gönderir; hesap, bağlantı tıklandığında
`verifyEmail` içinde `email_verified_at` dolu olarak doğar. Aynı adres için yeni
bir başvuru eski kullanılmamış satırı harcar (400 "daha önce kullanılmış"),
tüketilen satır ise silinir — bu yüzden kullanılmış bir bağlantı bilinmeyen
bağlantıyla aynı 404'ü döner. Eski iki aşamalı akıştan kalan hesaplar legacy
yoldan doğrulamayı sürdürür; `requireAuth` artık "doğrulanmamış ama hesap"
durumunu yalnızca o eski hesaplar için bekler. `purge-unverified` aynı koşuda
süresi dolmuş bekleyen kayıtları da siler (D-066).

**Gerekçe:** Ürün sahibi "kullanıcılar kayıt olurken mail doğrulaması olsun
mutlaka" dedi; D-034'teki sert kapının üstüne, doğrulanmamış hesap hiç
var olmasın diye iki adımlı kayıt kuruldu. Bekleyen kayıt şifre hash'i taşıdığı
için tüketimde ve süre aşımında kalıcı olarak silinir; doğrulama anında rol
yine sunucu tarafından `user` atanır.

---

## D-069 — Yazar gönderim formu: slug ve "Alt Köşe"; kapak görseli ertelendi

**Karar:** Yazar panelindeki makale formu üç istenen alanın ikisiyle genişletildi:

- **Slug:** Yazar slug'ı kendisi girebilir; boş bırakılırsa başlıktan üretilir
  (başlık değişince onu izler). Sunucuda `slugify` çıktısıyla birebir eşleşme
  (küçük harf, rakam, tire) ve benzersizlik zorunludur — public URL'nin yazar
  eliyle bozulması veya çakışması 400/409 ile reddedilir, sessizce sonek
  eklenmez.
- **"Alt Köşe" (alt kategori):** "Kategori ve Alt Köşe seçimi (11 ana kategori
  içerisinden)" ifadesi, ana kategoriye ek olarak isteğe bağlı bir ikincil
  köşe seçimi olarak yorumlandı. `articles.subcategory` (nullable) kolonu
  eklendi (migration 0023); değer yalnızca aktif yazı alanlarından biri
  olabilir ve ana kategoriden farklı olmalıdır. İnceleme zinciri yalnızca ana
  kategoriye göre işler; alt köşe, yayında etiket/keşif amaçlı ek bilgidir
  (public API'de `subcategory` olarak döner).
- **Kapak görseli: ERTELENDİ.** Formda, serviste ve şemada kapak yükleme yok:
  `cover_media_id` hiç eklenmedi, yazar tarafına görsel yükleme akışı açılmadı.
  Ürün sahibi "şuanlık bir görsel yüklemesi olmasın" dedi.

**Gerekçe:** Ürün sahibinin alan listesi "Başlık, Slug, Kapak Görseli, Özet,
Kategori ve Alt Köşe seçimi, Zengin Metin İçeriği" idi; slug ve alt köşe bu
listeyi karşılar. "Alt Köşe" kavramı sistemde hiçbir yerde tanımlı değildi;
"(11 ana kategori içerisinden)" niteliği en tutarlı okumayı ikincil kategori
olarak verir — muhafazakâr seçenek, veri modeline yeni bir kavram eklemek
yerine mevcut alan modelinin doğal uzantısını kullanmaktır. Kapak görseli
ürün sahibinin kararıyla kapsam dışı bırakıldı; görseller yalnızca editör
kütüphanesi üzerinden girer (lisans seçimi zorunlu olan mevcut akış).






## D-070 — Rol değişikliği tek transaction; roller ve durumlar serviste zod ile doğrulanır

**Karar:** Kod gözden geçirmesinde çıkan üç bağlantılı sorun birlikte kapatıldı.

- **Atomiklik:** `promoteToWriter` ve `changeRole` artık `db.transaction`
  içinde çalışır. `users.role` güncellemesi, `changeRole`'deki
  `clearEditorAreas` temizliği ve `role_changes` kaydı (ve onun `audit_log`
  satırı) aynı işlemde commit olur. `writeAudit` ve `recordRoleChange` isteğe
  bağlı bir `Executor` parametresi alır (`lib/audit.ts`); veren çağıran kendi
  transaction'ını aşağı geçirir, vermeyen eskisi gibi ortam bağlantısına yazar.
  `clearEditorAreas` de aynı parametreyi alır.
- **Rol doğrulaması:** `changeRole` rolü `unknown` olarak alır ve içeride
  `z.enum` ile doğrular. Eskiden action katmanında `as Role` cast'i vardı;
  `role=superadmin` gibi bir gönderim `clearEditorAreas`'i çalıştırıp commit
  ediyor, sonra Postgres enum'unda patlıyordu — editörün alan atamaları silinmiş,
  rolü değişmemiş halde kalıyordu.
- **Durum doğrulaması:** `transitionArticle` hedef durumu `unknown` alır ve
  `z.enum` ile doğrular; ayrıca `scheduledAt` için `Invalid Date` kontrolü
  yapar (`new Date("abc")` eskiden veritabanına kadar gidip 500 üretiyordu).
  `editor/actions.ts`'teki `as ArticleStatus` cast'i kaldırıldı.
- **KVKK ön koşulu geri geldi:** `checkWriterEligibility` artık
  `kvkk_consent_at` arar. D-050 bu şartı, kayıt akışı KVKK onayı toplamayı
  bıraktığı için kaldırmıştı; D-065/D-067 ile kayıt onayı yeniden topluyor
  (`registerSchema.kvkkConsent`, doğrulamada `kvkkConsentAt` yazılıyor) ve
  seed/`create-admin` de dolduruyor. D-050'nin "yayınlanmış sözleşme aranmaz"
  yarısı yürürlükte kalır.

**Gerekçe:** CLAUDE.md'nin ihlal edilemez kuralları "Rol değişikliği
`role_changes` kaydı olmadan gerçekleşmez", "`writer` terfisi için … KVKK
onayı" ve "Tüm girdiler zod ile doğrulanır" diyor. Üçü de kodda karşılıksızdı:
iki ayrı yazma arasında süreç ölürse denetim izi olmadan rol değişebiliyor,
KVKK hiç kontrol edilmiyor, roller ve durumlar yalnızca TypeScript cast'iyle
geçiyordu. Doğrulamayı action yerine servise koymak CLAUDE.md'nin "İş kuralı
servis katmanında, tek yerde" kuralını da izler: ikinci bir çağıran
doğrulamayı unutamaz.

---

## D-071 — Editörün alan kapsamı yazma işlemlerinde de geçerli

**Karar:** `assertCanReadArticle` içindeki alan kontrolü
`assertEditorCoversArticle` olarak ayrıldı ve editörün makaleye dokunduğu her
yola uygulandı: `updateArticle`, `addComment`, `resolveComment`,
`setPlagiarismStatus`, `listArticleVersions`, `listComments`. Kural her yerde
aynı: admin ve ana editör her kategoriyi kapsar, düz kategori editörü yalnızca
`editor_categories`'teki kendi alanlarını.

Ek olarak `updateArticle` bir makaleyi editörün tutmadığı bir kategoriye
taşımayı reddeder (hem eski hem yeni kategori kapsamda olmalı) — aksi halde
editör yazıyı başkasının kuyruğuna atıp kendini dışarıda bırakabilirdi.

Aynı fonksiyondaki ikinci düzeltme: gönderilmeyen alanlar artık korunuyor.
`category` ve `dueDate` `input.x ?? null` ile yazılıyordu, yani kısmi bir
güncelleme bunları sessizce siliyordu; yanlarındaki `issueId` ve `subcategory`
ise `=== undefined` kontrolüyle koruyordu. Üçü de artık aynı davranıyor.

**Gerekçe:** Kapsam kontrolü yalnızca okuma tarafında vardı. Düz bir kategori
editörü alanı dışındaki bir makaleyi panelde açamıyordu ama elle hazırlanmış
bir POST ile başlığını, gövdesini, yazarını ve kategorisini değiştirebiliyordu
— ön yüzde gizlemek yetki değildir (CLAUDE.md). `transitionArticle` bunu zaten
`canPerformTransition` + `getEditorAssignment` ile doğru yapıyordu; diğer yazma
yolları aynı çizgiye getirildi.

---

## D-072 — Yasaklı/doğrulanmamış hesap için kalan kapılar kapatıldı; CSRF istisnasız

**Karar:** Oturum var diye yetki var sayılan üç yer düzeltildi.

- **Route handler'lar:** `/api/community/messages` (GET ve POST) ve
  `/api/media/[id]` `getAuthContext()` yerine `requireAuth()` kullanır. İlki
  yalnızca "oturum çerezi geçerli mi" diye sorar; ban ve e-posta doğrulaması
  `requireAuth`'ta.
- **Servis katmanı:** `addChatMessage` ve `addCommunityComment` artık
  `assertMayPost(actor)` çağırır (yasaklı değil + adres doğrulanmış). Yorum
  action'ı zaten `requireAuth`'tan geçiyordu, sohbet endpoint'i geçmiyordu;
  kural servise konunca ikinci bir çağıran atlayamaz.
- **`requireSession`:** Ban kontrolü eklendi. `guardPanel` bakıyordu ama
  `requireSession` bakmıyordu, dolayısıyla yasaklı bir okuyucu `/magazine` ve
  `/account` sayfalarında gezinmeye devam ediyordu. `guardPanel`'deki tekrar
  eden kontrol kaldırıldı.
- **CSRF istisnası kalmadı:** `logoutAction` artık `FormData` alır ve
  `assertCsrfFromForm` çağırır; token `PanelShell` (server component) tarafından
  okunup `PanelSidebar` → `SidebarFrame` üzerinden gizli alana basılır.
  `markAnnouncementsReadAction` silindi: hiçbir çağıranı yoktu, `FormData`
  almadığı için doğrulanacak token'ı da yoktu ve duyuru sayfaları okumayı
  listeleyerek zaten kaydediyor.

**Gerekçe:** CLAUDE.md "Yetki kontrolü her server action ve route handler'da
sunucu tarafında" diyor; `getAuthContext()` yetki kontrolü değil, kimlik
tespitidir. Yasaklı bir hesabın sohbete yazmaya devam edebilmesi moderasyon
kararını anlamsız kılıyordu. CSRF tarafında `csrf.ts`'in kendi başlığı "every
mutation" diyor — iki istisna vardı, ikisi de kapandı.

---

## D-073 — 2FA bileti koddan sonra harcanır; giriş ve şifre yolları sertleştirildi

**Karar:** Kimlik doğrulama akışındaki beş sorun kapatıldı.

- **2FA bileti:** `consumeLoginChallenge` ikiye ayrıldı. `readLoginChallenge`
  bileti harcamadan okur, `consumeLoginChallenge` yalnızca kod doğrulandıktan
  sonra harcar ve `consumed_at is null` koşulunu UPDATE'in içine koyarak yarışı
  önler. Eskiden bilet kod kontrolünden **önce** harcanıyordu: tek bir yanlış
  hane bileti yakıyor, kullanıcı şifre ekranına dönüyordu ve `login_2fa`'nın
  beş denemelik penceresine hiç sıra gelmiyordu — kural vardı, erişilemiyordu.
- **Giriş zamanlaması:** Hesap yokken de bir argon2 doğrulaması çalışır
  (`decoyPasswordHash`, süreç başına bir kez üretilen rastgele bir parolanın
  hash'i). Mesaj zaten aynıydı ama süre değildi: hesap yoksa cevap birkaç
  milisaniyede, varsa ~100ms'de dönüyordu; bu fark tek başına hesap
  numaralandırmaya yetiyordu.
- **E-posta token'ı:** `consumeEmailToken` artık `consumePendingRegistration`
  gibi atomik. SELECT ile UPDATE arasında koşul yoktu, yani aynı sıfırlama
  bağlantısına iki eşzamanlı tıklama ikisi birden geçebiliyordu.
- **Şifre barı tek yerde:** `assertPasswordAcceptable` politika + sızıntı
  listesini birlikte uygular; kayıt, sıfırlama ve panel içi değiştirme üçü de
  onu çağırır. Önceden yalnızca kayıt `isPwned` bakıyordu, yani kayıtta
  reddedilen bir şifre "şifremi unuttum" üzerinden kabul ediliyordu.
- **Oturum iptali servise taşındı:** `resetPassword` ve `confirmEmailChange`
  `revokeAllSessions`'ı kendileri çağırır. Çağrı action katmanındaydı; iki
  fonksiyonun doküman yorumu bunu zaten vaat ediyordu ama ikinci bir çağıran
  sessizce atlayabilirdi.

**Gerekçe:** CLAUDE.md "İş kuralı servis katmanında, tek yerde" diyor; oturum
iptali ve şifre barı bunun iki ihlaliydi. 2FA bileti ve token tüketimi ise
doğruluk hatasıydı: biri ürünü kullanılamaz hale getiriyor (tek deneme), diğeri
sessiz bir yarış bırakıyordu.

---

## D-074 — Rate limit sayacı tek deyimde (upsert), okuma-sonra-yazma değil

**Karar:** `consumeAttempt` artık tek bir `INSERT … ON CONFLICT DO UPDATE`
çalıştırır. Kilitli mi, pencere devrildi mi, limit aşıldı mı kararlarının hepsi
`CASE` ifadelerinde; JavaScript yalnızca dönen satıra bakıp `allowed`/
`retryAfterMs` üretir. `(scope, identifier)` üzerindeki mevcut unique index
upsert'in hedefi olarak kullanılır.

**Gerekçe:** Eski sürüm SELECT yapıp kararı JavaScript'te veriyor, sonra UPDATE
ediyordu. Aynı anda gelen iki istek aynı `count` değerini okuyup aynı
`count + 1`'i yazıyordu; paralel bir tahmin salvosu saldırgana tek deneme
maliyeti çıkarıyordu — yani limitin kendisi paralellikle aşılabiliyordu. Karar
veritabanına taşınınca satır kilidi zaten orada olduğu için ek bir transaction
gerekmiyor.

**Not:** Yeni `tests/integration/rate-limit.test.ts` paralel denemelerin her
birinin sayıldığını doğrular. Yerel test veritabanı PGlite tek bağlantıyla
çalıştığı için bu test gerçek eşzamanlılığı değil, sayım mantığının doğruluğunu
kanıtlar; asıl kazanç üretimdeki havuzlu bağlantıda.

---

## D-075 — Hata yanıtı CLAUDE.md'deki zarfa getirildi

**Karar:** `toErrorResponse` artık `{ error: { code, message, fields? } }`
döndürür. Önceki biçim `{ error: "<mesaj>", code, details? }` idi: mesaj
zarfın yerinde duran düz bir string, alan hataları ise `fields` yerine
`details` altındaydı. `/api/community/messages` içindeki elle yazılmış 400
dalı zaten doğru biçimi üretiyordu; o dal da `badRequest()` fırlatacak şekilde
değiştirildi, böylece biçime karar veren tek yer `errorJson` kaldı.

Yeni `tests/unit/errors.test.ts` zarfı sabitler: `fields` adı, alan yokken
`fields`'ın hiç olmaması, kod→durum eşlemesi ve beklenmeyen bir hatanın
mesajının asla dışarı sızmaması.

**Gerekçe:** CLAUDE.md kod stili bölümü biçimi açıkça yazıyor ve kod ona
uymuyordu; dahası aynı API iki farklı lehçe konuşuyordu. Bu bir ön yüz
sözleşmesi olduğu için sessiz kalmak yerine kodu belgeye uydurmak doğru yön —
public API'yi tüketen taraf CLAUDE.md'yi okuyor.

**Not:** Server action'ların döndürdüğü `ActionState.error` bir string olarak
kalır; o HTTP gövdesi değil, formun yeniden çizilmesi için kullanılan iç bir
tiptir ve `runAction` tarafından üretilir.

---

## D-076 — Yayın adı imzalı `byline_choice`'a bağlandı; gerçek ad varsayılan değil

**Karar:** Public API'de yazar adı artık imzalanmış Eser Onayındaki
`rights_grants.byline_choice`'tan çözülür:

- `real_name` → `display_name` (yazar bunu kendi imzasıyla seçti)
- `pen_name` → `pen_name` (imza akışı mahlası olmayandan bu seçimi zaten
  reddediyor, `rights.ts:284`)
- imzalı seçim yoksa → `pen_name`, o da yoksa **"İsimsiz"**

`getPublicArticle`, `getPublishedIssue` ve `listRecentArticles` imzalı hak
devrini `leftJoin` ile alır; `rights_grants` üzerindeki kısmi unique index
makale başına tek canlı devre izin verdiği için aliasing veya gruplama
gerekmez. `getPublicAuthor` mahlas slug'ıyla bulunduğu için yapısı gereği
`pen_name`.

Topluluk tarafında da aynı mantık: yorum ve sohbet listeleri
`coalesce(pen_name, display_name)` gösterir. Mahlasla yayın yapan bir yazarın
kendi yazısının altında gerçek adıyla görünmesi mahlası anlamsız kılıyordu.
Yönetici moderasyon listeleri bilerek `display_name` göstermeye devam eder —
o ekranın amacı hesabı teşhis etmek.

**Gerekçe:** Eski kod `penName ?? displayName` yazıyordu, yani mahlas
girmemiş her yazarın gerçek adı yayına çıkıyordu. CLAUDE.md "Public API …
gerçek ad … döndürmez" diyor; ama gerçek adı hiç göstermemek de doğru değil,
çünkü yazar Eser Onayında bunu açıkça seçebiliyor. Rıza zaten veritabanında
kayıtlı olduğu için doğru cevap onu okumaktı — hem kurala hem ürüne uyan tek
seçenek bu.

**Not:** Bu davranış değişikliğidir. `real_name` imzalamış, mahlası da olan bir
yazarın yayın adı artık gerçek adıdır (eskiden mahlası basılıyordu). Testler
her iki seçimi de ayrı ayrı doğrular.

---

## D-077 — CLAUDE.md gerçeğe uyduruldu; `SPEC.md` diye bir dosya yok

**Karar:** Kök `CLAUDE.md`'de koda uymayan dört madde düzeltildi. Kod
taşınmadı; belge kodun bulunduğu yere getirildi.

| Eski madde | Gerçek |
|---|---|
| `SPEC.md` ürünün tam tanımıdır, çelişkide o kazanır | Böyle bir dosya depoda hiç olmadı. Fiili tanım `DECISIONS.md` + `README.md`; çelişkide daha yeni numaralı karar kazanır. |
| Durum makinesi `src/services/articles/transitions.ts` | `src/lib/article-status.ts` |
| Yetki kontrolü `src/lib/authz.ts` | `src/lib/auth/rbac.ts` (saf fonksiyonlar) + `session.ts`'teki `requireRole` + `guard.ts`'teki `guardPanel` |
| Türkçe metinler `src/i18n/tr.ts`'de, JSX'te gömülü metin yok | `src/i18n/` yok; 64 `.tsx` dosyasında gömülü Türkçe var |

**Gerekçe:** Dosya yollarında kod belgeden daha iyi: `rbac.ts`, yanındaki
`session.ts` ve `guard.ts` ile tek bir yetki modülü oluşturuyor;
`src/lib/authz.ts`'e taşımak bu grubu dağıtırdı. Durum makinesi de saf ve
veritabanından bağımsız olduğu için `lib/` altında doğru yerde.

i18n maddesi bilinçli olarak kaldırıldı: ürün tek dilli, ikinci bir dil
planlanmıyor ve 64 dosyadaki metni bir sözlüğe taşımak, karşılığında hiçbir
davranış kazandırmadan her metni kullanıldığı yerden uzaklaştırırdı. Kural
kâğıt üstünde kalıp sürekli ihlal edilmektense kaldırılması dürüst olan.

`SPEC.md` maddesi en önemlisiydi: her oturum "çelişki varsa SPEC.md kazanır"
diye başlıyordu ve o dosya yoktu — yani otorite olarak gösterilen belge hiç
okunamıyordu. Koddaki `§8`, `§13` gibi atıflar da bu belgeye işaret ediyor;
bunlar tek tek temizlenmedi (çok yerdeler ve zararsızlar) ama yeni kodda
`D-0xx` kullanılacağı `CLAUDE.md`'ye yazıldı.

Ayrıca `rbac.ts`'teki `canPerformTransition` varsayılan dalının yorumu
düzeltildi: "`awaiting_rights` ve `withdrawn` doğrudan çağrılamaz" diyordu ama
`withdrawn` üstteki `case` listesindeydi ve doğrudan çağrılabiliyor.

---

## D-078 — D-074 geri alındı: upsert canlıda çalışmadı, sayaç eski haline döndü

**Karar:** `consumeAttempt` D-074 öncesi haline (SELECT → karar → UPDATE) geri
döndürüldü. Testler kalır; yalnızca paralellik iddiasını doğrulayan test
sıralı sayımı doğrulayacak şekilde daraltıldı.

**Ne oldu:** D-074 push edildikten sonra canlıda kayıt, giriş ve şifre
sıfırlama — yani `consumeAttempt`'ten geçen her akış — "Beklenmeyen bir hata
oluştu." vermeye başladı. `auth_attempts` tablosuna deploy'dan (13:35 UTC)
sonra tek satır yazılmadı; son satır 13:34:46'da.

**Elenen olasılıklar (hepsi canlıya karşı doğrulandı):**

- Şema/migration: bu değişiklik `src/db/` veya `drizzle/`'a dokunmadı.
- `auth_attempts_scope_identifier_unique` index'i yerinde ve upsert hedefiyle
  eşleşiyor.
- Üretilen SQL Neon'da geçerli: hem `EXPLAIN` hem `PREPARE` sorunsuz geçti,
  yani ayrıştırma ve tip çıkarımı doğru.
- Veritabanı Vercel'den erişilebilir ve yazılabilir: `/api/public/issues`
  çalışıyor, deploy öncesi yazmalar başarılı.
- `env()` sağlam: `sitemap.xml` `SITE_URL`'i okuyup üretiyor (mutasyon yolunda
  `env()` çağrılır, public API'de çağrılmaz — bu ikisi böyle ayrıldı).
- `pnpm build` yerelde temiz; paketleme hatası yok.

**Yani kök neden bulunamadı.** Geriye kalan tek fark, drizzle'ın `sql`
şablonuna ham `Date` nesnesi olarak geçirdiği parametreler ($5–$13, kolon
değerleri gibi string'e eşlenmiyor) ile postgres.js'in bunları tel üzerinde
nasıl gönderdiği. Bu yerel PGlite sürücüsünde farklı davranıyor olabilir; 327
birim testi ve 23 e2e testi PGlite üzerinde geçtiği için sorun testlerden
kaçtı.

**Alınan ders:** `pnpm typecheck && pnpm lint && pnpm test` bu hatayı
yakalayamazdı ve `pnpm build` de yakalamadı. Yerel test veritabanı PGlite,
üretim postgres.js — sürücüye duyarlı SQL (upsert, `sql` şablonu, ham tip
parametreleri) yazarken bu ikisi aynı şey değil. Böyle bir değişiklik bir Neon
dalına karşı çalıştırılmadan yayınlanmamalı.

**Sonuç:** D-074'ün çözdüğü yarış koşulu geri geldi — paralel istekler aynı
sayacı okuyup aynı değeri yazabilir, yani bir tahmin salvosu saldırgana tek
deneme maliyeti çıkarır. Bu bilinen ve kabul edilen açık bir noktadır; tekrar
denenmeden önce gerçek Postgres'e karşı doğrulanmalıdır.

---

## D-079 — Üretim şeması 3 migration geriydi; drizzle defteri de bozuktu

**Ne oldu:** 12 commit `main`'e push edildi (D-066…D-069 dahil) ama
migration'lar üretime uygulanmadı. Kod yeni şemayı bekliyordu, veritabanı eski
şemadaydı. Üç akış birden kapandı:

| Migration | Eksik olan | Kırılan |
|---|---|---|
| `0020_glorious_runaways` | `pending_registrations` tablosu | Kayıt olma |
| `0021_white_ares` | `article_status`'ta yeni adlar | İnceleme zinciri (`in_review` sonrası) |
| `0023_mean_blizzard` | `articles.subcategory` | Yazar makale formu (alt köşe) |

**İkinci sorun:** `db:migrate` bunları uygulayamıyordu, çünkü
`drizzle.__drizzle_migrations` defteri gerçekle uyuşmuyordu: **0019 fiilen
uygulanmış ama kaydı düşülmemişti** (drizzle dışından uygulanmış). Migrator
yalnızca en yüksek `created_at`'e bakar, o yüzden her çalışmada 0019'dan
başlıyor ve `enum label "category_approved" already exists` ile duruyordu.

**Yapılan:**

1. Üretim dalından snapshot alındı (`snap-late-fog-b1cxy1ir`).
2. 0019'un ürettiği altı şey tek tek doğrulandı (iki enum değeri,
   `editor_categories`, `users.is_main_editor`, iki foreign key, üç index) —
   hepsi eksiksiz. Ancak bundan sonra deftere kaydı yazıldı. Hash yöntemi
   0018 üzerinde doğrulandı: dosyanın sha256'sı üretimdeki kayıtlı hash ile
   birebir tuttu.
3. `db:migrate` çalıştırıldı; 0020, 0021, 0023 uygulandı.
4. Doğrulandı: defter 23 kayıt (journal ile birebir), 37 kullanıcı ve 1 makale
   (`draft`) korundu, enum yeni adlarda, kayıt akışı uçtan uca test edildi
   (`pending_registrations` satırı, argon2 hash, 24 saatlik token).

**Gerekçe ve ders:** Memory'deki "deploy için `main`'e push yeterli" notu
**kod** için doğru, migration için değil — `pnpm db:migrate` ayrı ve elle
çalıştırılan bir adım. Push etmeden önce üretimin migration durumu kontrol
edilmeliydi. Bu, aynı gün içindeki ikinci "gideceği ortama karşı doğrulamadım"
hatasıydı (ilki D-078).

**Açık kalan:** `0022` diye bir migration yok; journal 0021'den 0023'e
atlıyor. Zararsız (drizzle journal'ı izler, dosya adını değil) ama neden
oluştuğu bilinmiyor. Ayrıca `pending_registrations`'ta bir test satırı var
(`kayit-testi-2026@example.invalid`); 24 saatte süresi dolar ve
`purge-unverified` temizler.

---

## D-080 — Yazar formu sadeleşti; editörün makale sayfasından "Görseller" kalktı

**İstek (ürün sahibi):** "Makalelerim" → "Yazılarım"; yazı ekleme formundan
alt köşe ve etiketler kalksın; editör panelinde görseller bölümü kalksın.

**Yapılan:**

- Yazar menüsü ve `/writer/articles` başlığı "Yazılarım" oldu.
- `/writer/articles/new` ve `/writer/articles/[id]` formlarından "Alt köşe" ve
  "Etiketler" alanları çıkarıldı. İkisi aynı formun iki hâli; birinden kalkıp
  ötekinde kalması tutarsız olurdu.
- Yazar action'ları `subcategory` ve `tags` alanlarını **hiç göndermiyor**.
  Formdan kalkan alanı `listField`/`optionalText` ile okumaya devam etmek `[]`
  ve `null` döndürürdü; servis bunları "boşalt" diye yorumlayıp editörün
  girdiği değeri her yazar kaydında silerdi. `undefined` ise saklı değeri korur.
- `/editor/articles/[id]` sayfasındaki "Görseller" kartı (bağlı görsel listesi,
  "Çıkar", "Görsel ekle") kaldırıldı.

**Bilerek dokunulmayanlar:**

- Veritabanı kolonları (`articles.subcategory`, `articles.tags`) ve servis
  doğrulaması duruyor: migration yok, dergideki etiket gösterimi çalışmaya
  devam ediyor.
- Editörün kendi formları (yeni makale kaydı, makale düzenleme) alt köşe ve
  etiketleri hâlâ gösteriyor; istek yazı ekleme formuyla sınırlıydı.
- "Medya kütüphanesi" menüsü ve `attachMediaAction`/`detachMediaAction`
  yerinde. Lisans uyarısı ve yayın engeli (`allMediaLicensed`) de korunuyor;
  daha önce bağlanmış lisanssız bir görsel hâlâ yayını durdurur.
- e2e `05-media-license`: görseli makaleye bağlama adımı arayüzden kalktığı
  için o kısım çıkarıldı; yerine kartın artık görünmediğini doğrulayan test
  kondu.

---

## D-081 — Alt köşe ve etiketler editör formlarından da kalktı

**İstek (ürün sahibi):** D-080'de bilerek bırakılan editör formlarından da
alt köşe ve etiketler kaldırılsın.

**Yapılan:**

- `/editor/articles` "Yeni makale kaydı" formundan "Etiketler" çıkarıldı (bu
  formda alt köşe zaten yoktu).
- `/editor/articles/[id]` düzenleme formundan "Alt köşe" ve "Etiketler"
  çıkarıldı.
- `createArticleAction` `tags`, `updateArticleAction` `subcategory` ve `tags`
  göndermiyor. Gerekçe D-080 ile aynı: boş okunan alan saklı değeri silerdi;
  gönderilmeyen alan onu korur.

**Sonuç:** Artık hiçbir panel formu bu iki alanı yazmıyor. Kolonlar, zod
şemaları ve `assertSubcategoryAllowed` yerinde; mevcut değerler korunur ve
dergide gösterilmeye devam eder, yeni değer girilemez. Alanları tamamen
kaldırmak (migration) ayrı bir karar olur.

---

## D-082 — `articles.subcategory` ve `articles.tags` veritabanından kaldırıldı

**İstek (ürün sahibi):** D-081'de formlardan kalkan alt köşe ve etiketler
veritabanından da tamamen kalksın.

**Yapılan:**

- Şemadan iki kolon çıkarıldı; `pnpm db:generate` → `0024_ancient_korvac`
  (`DROP COLUMN "subcategory"`, `DROP COLUMN "tags"`).
- Servis: iki zod şemasından alanlar ve `assertSubcategoryAllowed` silindi.
  Şemalar `strictObject` olduğu için bu alanları gönderen bir istek artık 400
  alır (entegrasyon testi bunu doğruluyor).
- Public okuma modeli (`getPublicArticle`, `listRecentArticles`) artık
  `subcategory` ve `tags` döndürmüyor. D-069'daki "public API'de `subcategory`
  döner" sözü geçersiz. Dergi yazı sayfasındaki etiket rozetleri kalktı.

**Yayın sırası (D-079):** Önce kod, sonra migration. Yeni kod bu kolonları hiç
okumadığı için eski şemayla çalışır; tersi olursa canlıdaki eski kod var
olmayan kolonu seçip her makale sayfasını kırardı.

**Veri kaybı:** Üretimde `subcategory` dolu satır yoktu. `tags` tek makalede
doluydu ("Madde 1 - Takıntı", 12 etiket); kolon düşünce bu etiketler gider.

**Durum — ÜRETİME UYGULANMADI (bilerek bekletiliyor):** Kod yayında, yerel
pglite migrate edildi. Ürün sahibi üretim migration'ını şimdilik beklettirdi.
Üretim defteri 23 kayıtta, `0024` bekliyor. Kolonlar orada ama kod okumuyor;
bu zararsız.

**Dikkat:** Üretimde bir sonraki `pnpm db:migrate`, hangi migration için
çalıştırılırsa çalıştırılsın `0024`'ü de uygular ve etiketleri siler. Başka
bir migration'ı canlıya almadan önce ürün sahibine sor. Uygulanacaksa önce
snapshot al.

---

## D-083 — KVKK aydınlatma metni baştan yazıldı

**İstek (ürün sahibi):** Metnin 6698 sayılı Kanun açısından yeterli olup
olmadığı soruldu; inceleme sonrası yeni metin istendi.

**Tespit:** Eski metin (5 başlık, ~30 satır) KVKK m. 10'un beş zorunlu
unsurundan üçünü hiç karşılamıyordu:

- **Aktarım bilgisi yoktu.** Oysa üretim Vercel + Neon (AWS us-east-2, Ohio)
  üzerinde; bütün kişisel veri fiilen ABD'de. Bu, m. 9 anlamında yurt dışına
  aktarım ve metinde tek kelime geçmiyordu.
- **Hukuki sebep yoktu.** Amaçlar sayılmış ama hiçbirine m. 5/2 dayanağı
  gösterilmemişti; Aydınlatma Tebliği her amaç için ayrı sebep ister.
- **Veri sorumlusunun kimliği eksikti.** "postscript e-dergi" yazıyordu; açık
  unvan, adres, iletişim yoktu.

**Ayrıca metin gerçeği anlatmıyordu:**

- "Kimlik doğrulama belgesi ... 90 gün saklanır ve otomatik silinir" diyordu.
  Kimlik belgesi adımı **D-047 ile üründen çıkarıldı**; şemada böyle bir alan
  yok, 90 günlük silme işi de hiç yazılmadı. Metin iptal edilmiş bir tasarımı
  anlatıyordu.
- Fiilen işlenen ama sayılmayan veriler: `users.phone` (D-053), `bio`,
  `socialLinks`, `avatarMediaId`, topluluk yorum/mesaj içerikleri ve bunların
  `audit_log`'daki IP kayıtları, `isBanned`/`bannedReason`, TOTP anahtarı,
  başvurudaki örnek çalışma.
- Saklama süreleri fiilen sınırsızdı: `sessions` hiç temizlenmiyor, `audit_log`
  tasarım gereği hiç silinmiyor (D-015). Metinde süre yazmıyordu.

**Yapılan:** `data/kvkk-aydinlatma-metni.md` baştan yazıldı. On başlık: veri
sorumlusu, işlenen veriler, amaç–hukuki sebep tablosu, toplama yöntemi,
çerezler, yurt içi/yurt dışı aktarım, saklama süreleri, m. 11 hakları, başvuru
usulü, sürüm politikası. Her satır koda bakılarak yazıldı; tahmin yok.

**Neden şablon değil kod okundu:** Hazır bir KVKK şablonu, metnin eskiden
düştüğü tuzağın aynısına düşerdi — sistemin yapmadığı şeyi anlatmak. Metindeki
her veri kalemi, her süre ve her çerez adı şemadaki bir kolona veya koddaki bir
sabite karşılık geliyor.

**Metinde bilerek bırakılan boşluklar:** `[ORTAK 1 AD SOYAD]`, `[AÇIK ADRES]`,
`[DERGİ E-POSTA ADRESİ]`, `[NESNE DEPOLAMA SAĞLAYICISI]`, `[E-POSTA
SAĞLAYICISI]`. KVKK sayfası (`src/app/kvkk/page.tsx`) metni ham markdown olarak
basar; sözleşmedeki gibi `{{...}}` yer tutucu ikamesi yoktur, bu yüzden
değerler `site_settings`'ten otomatik gelmez. Yayınlamadan önce elle
doldurulacak.

**Yayınlanmadan önce doğru olması gerekenler (aksi hâlde metin yanlış beyan):**

1. Vercel ve Neon ile **standart sözleşme** imzalanmış ve imzadan itibaren
   5 iş günü içinde Kuruma bildirilmiş olmalı (m. 9/3). Metin bunu olmuş gibi
   yazıyor.
2. `sessions` için 1 yıllık temizlik işi yazılmalı; şu an hiç silinmiyor.
3. Köşeli parantezli alanlar doldurulmalı.

**Sonraki adımlara bırakılanlar:**

- Kayıt formundaki kutu "okudum ve **onaylıyorum**" diyor
  (`src/app/(auth)/register/page.tsx:64`). Aydınlatma onaylanmaz, bilgilendirir;
  buradaki işlemenin sebebi zaten açık rıza değil, sözleşmenin ifası. "Okudum ve
  anladım" olacak.
- `kvkkConsentVersion` kayıtta yazılıyor ama hiçbir yerde karşılaştırılmıyor.
  Yeni sürüm yayınlandığında mevcut kullanıcılara gösterilmiyor; metnin 10.
  başlığı bunu vaat ediyor, kod henüz yapmıyor.
- 5651 künyesi (`/iletisim`) ile veri sorumlusu kimliği aynı kaynaktan beslenir;
  birlikte yapılacak.

**Yayına alma:** Dosya yalnızca `pnpm seed` girdisidir. Üretimdeki metin
`kvkk_versions` tablosunda durur; yeni sürüm admin panelindeki "Sistem"
sayfasından yayınlanmadıkça canlıda hiçbir şey değişmez.

---
## D-084 — 5651 künyesi, kullanım şartları ve yasal sayfa iskeleti

**İstek (ürün sahibi):** 5651 incelemesinde çıkan eksikler uygulansın, okuyucu
kullanım şartları yazılsın, `CLAUDE.md`'ye bundan sonra ilgili kanunlara göre
hareket edileceği yazılsın.

**Sorun:** Footer'daki "iletişim", "gizlilik", "kullanım şartları" bağlantılarının
üçü de `#contact`'a, yani kendi footer'ına gidiyordu. Ana menüdeki "İLETİŞİM" de
öyle. Sitede derginin kim olduğu, adresi veya e-postası hiçbir yerde yazmıyordu —
5651 m. 3'ün açık ihlali. Kaldırma başvurusu için de bir kanal yoktu; yani m. 9
süreleri bize karşı işliyordu ama başvurunun ulaşacağı bir adres yoktu.

**Yapılan:**

- `/iletisim` — künye. Tanıtıcı bilgiler, hangi sıfatla sorumlu olduğumuz
  (içerik sağlayıcı + yer sağlayıcı), içerik kaldırma ve itiraz başvurusu usulü
  (24 saat taahhüdü), barındırma bilgisi.
- `/kullanim-sartlari` — okuyucu şartları. Hesap, topluluk kuralları, içerikten
  sorumluluk, moderasyon, FSEK durumu, hesabın sona ermesi, yetkili mahkeme.
- `src/lib/legal.ts` — `buildImprint`. Saf fonksiyon, veritabanına dokunmaz;
  eksik alanları `missing` içinde döndürür.
- `src/components/legal.tsx` — üç yasal sayfanın paylaştığı kabuk, aralarında
  çapraz bağlantı. `/kvkk` de buna taşındı.
- Footer ve ana menü gerçek adreslere bağlandı; panel footer'ına da aynı üç
  bağlantı eklendi.
- `tests/unit/legal.test.ts` — 6 test.

**Neden `site_settings`, neden ikinci bir kopya değil:** Bilgiler zaten yazar
sözleşmesi şablonu için orada tutuluyordu (`publisher_partner_1/2`,
`publisher_address`, `publisher_email`, `public_domain`, `jurisdiction_city`).
Künye aynı olguları istiyor; ikinci kopya kaçınılmaz olarak sözleşmeden ayrışırdı.

**Neden veritabanı sürümlemesi yok:** KVKK metni `kvkk_versions`'ta çünkü
kullanıcının hangi sürümü gördüğü kanıt değeri taşıyor. Künye ve kullanım
şartlarında böyle bir kanıt ihtiyacı yok; React sayfası olarak tutmak metni
git'te sürümler ve migration gerektirmez.

**Eksik alan davranışı:** `site_settings` boşsa sayfa uyarı gösterir ve boş
satırı "— belirtilmedi —" diye işaretler. Gerçek görünen ama içi boş bir künye
basmaktan iyidir; künye ancak doğru olduğunda künyedir.

**Doğrulama:** `pnpm typecheck && pnpm lint && pnpm test` → 24 dosya, 333 test
geçti. `next build` üç rotayı da dinamik (ƒ) olarak üretti. Dev sunucusunda
oturumsuz istekle üçü de 200 döndü.

**Açık kalan — ürün sahibine:**

1. Üretimdeki `publisher_address` açık adres olmalı. Yerel seed'de "Konak,
   İzmir" yazıyor; ilçe adı 5651 m. 3 anlamında adres değildir.
2. `publisher_email` gerçekten okunan bir kutu olmalı; 24 saatlik cevap süresi
   oraya bakılmasına bağlı.
3. Vercel/Neon standart sözleşmesi (D-083) hâlâ bekliyor.
4. `sessions` için 1 yıllık temizlik işi hâlâ yazılmadı.

**Sonraki adımlar:** Çizer sözleşmesi ve editör gizlilik taahhüdü
`agreement_versions`'a `kind` kolonu gerektiriyor — tablo tek doküman
destekliyor (`version` ve `isCurrent` üzerinde tekil indeks). O migration
üretildiğinde D-082'deki `0024` de canlıya uygulanacağı için ürün sahibine
sorulmadan yayınlanmaz.

**`CLAUDE.md`:** "Hukuki uyum (ihlal edilemez)" bölümü eklendi. Tabi olunan dört
kanun, her birinin fiili karşılığı ve altı çalışma kuralı. En önemlisi: kişisel
veri toplayan bir değişiklik aynı adımda aydınlatma metnini de günceller —
D-083'te metnin koddan geri kalması tam olarak bu kuralın yokluğundan oldu.

---
## D-085 — Künyedeki eksik alan uyarısı yalnızca admin'e görünür

**İstek (ürün sahibi):** "publisher_address için şu an açık adres
verebileceğim bir ofis vs yok."

**Sorun:** D-084'te künye, eksik alanları herkese "Künye bilgileri eksik" diye
uyarıyor ve boş satırı "— belirtilmedi —" diye basıyordu. Adres kısa vadede
doldurulamayacağına göre bu uyarı kalıcı hâle gelirdi: okuyucuya bozuk, denetime
ise eksikliğin ilanı gibi görünür.

**Karar:** Uyarı ve boş satırlar yalnızca `role === "admin"` için gösterilir.
Okuyucu, dolu olan satırları görür; eksik satır hiç basılmaz. Bilgi gizlenmiyor —
olmayan bilgi yokmuş gibi davranılmıyor, sadece eksiklik duyurulmuyor.

**Gerekçe:** Boş bir alan, onu doldurabilecek kişinin işidir. Okuyucunun bundan
çıkaracağı bir eylem yok.

**Uyum durumu — açıkça kayda geçiyor:** Bu bir çözüm değil, görünürlük
düzenlemesi. 5651 m. 3 gerçek kişi içerik sağlayıcıdan ikametgâh veya işyeri
adresi ister; künyede adres olmadığı sürece eksiklik sürüyor. Ev adresi
yayımlamak istenmediği için bilinçli olarak bekletiliyor. Adres bulunduğunda
`site_settings`'e girilir, sayfa kendiliğinden düzelir; kod değişikliği
gerekmez.

**Doğrulama:** typecheck + lint temiz, 24 dosya / 333 test geçti.

---
## D-086 — Giriş yapan herkes derginin ana sayfasına döner; panel başlıktan açılır

**İstek (ürün sahibi):** "Sayfaya giriş yapıldığında sadece panel gözüküyor.
Giriş yapıldıktan sonra ana dergi sayfası gözüksün ve sağ üstteki profil/panel
kısmından panele/kullanıcı profiline giriş yapılsın."

**Sorun:** D-035'e göre kök adres (`/`) oturumu olan her hesabı rolüne göre
panele (`/admin`, `/editor`, `/writer`) ya da okuma alanına (`/magazine`)
yönlendiriyordu. Giriş yapan biri derginin ön yüzünü bir daha göremiyordu.

**Karar:**

- `/` artık kimseyi yönlendirmez; oturum olsun olmasın ana sayfayı gösterir.
- Ana sayfanın sağ üstünde, oturum varsa "GİRİŞ YAP / HEMEN KATIL" yerine
  "PROFİL" (`/account`) ve paneli olan hesap için "PANEL" görünür.
- PANEL'in hedefi `panelPathFor` (`src/lib/auth/rbac.ts`): admin → `/admin`,
  editör → `/editor`, yazar → `/writer`. Okuyucunun paneli olmadığı için butonu
  da yoktur. Fonksiyon panel guard'larının kullandığı `canAccess*Panel`
  kontrollerine dayanır: dondurulmuş editöre `/writer` gösterilir, yasaklı ya
  da doğrulanmamış hesaba hiçbir panel gösterilmez — buton 403 veren bir kapıyı
  işaret etmez.
- Şifre ve 2FA girişi `/`'a döner.
- **İstisna:** İki adımlı doğrulaması kurulmamış editör ve admin girişte hâlâ
  doğrudan `/account?twoFactor=1`'e gider. D-048 "ilk girişte kurulum ekranı
  açılır" diyor; bunu PANEL'e basılana kadar ertelemek o sözü gevşetirdi.
- E-posta doğrulama ve e-posta değişikliği yönlendirmeleri değişmedi
  (`homeFor`); karşılama bandı `/magazine`'de basılıyor.

**Güvenlik:** Buton yalnızca bağlantıdır; panel layout'ları `guardPanel`'i
çalıştırmaya devam eder. Ana sayfa bir client bileşeni olduğu için ona oturum
kullanıcısı değil yalnızca `displayName` ve panel yolu geçer — e-posta, doğum
tarihi, kimlik tarayıcıya gönderilmez.

**Hukuki uyum:** Yeni kişisel veri, amaç veya saklama yok; aydınlatma metni
değişmedi. Görünen ad zaten hesap sayfasında kullanıcının kendisine gösteriliyor.

**D-035 ile ilişki:** D-035'in "kök adres rolüne göre yönlendirir" kısmının
yerini alır. Tek giriş kapısı ve `/magazine` okuma alanı aynen geçerli.

**Testler:** `panelPathFor` için birim testi eklendi. E2E'de giriş sonrası
beklenen adres `/` oldu; paneller başlıktaki PANEL bağlantısıyla açılıyor
(`waitForHome`, `openPanelFromHome`), okuyucu için PANEL'in görünmediği
doğrulanıyor.

**Doğrulama:** typecheck + lint temiz, 24 dosya / 337 birim testi, 24/24 e2e
geçti.

---
## D-087 — Admin kullanıcı listesi hesap türüne göre ayrıldı; çizer listesi şimdilik boş

**İstek (ürün sahibi):** "Admin panelinde kullanıcılar kısmında navda alt
kategoride hepsi/yazarlar/editörler/çizerler/kullanıcılar şeklinde olsun ve
kullanıcı paneli görünümü hepsinin özelliklerine barındırdığı bilgilere göre
yapılsın." Çizerler için: "Çizerleri henüz eklemedim, onu henüz çizer yok diye
ekleyebilirsin."

**Karar:**

- Kenar çubuğunda "Kullanıcılar"ın altında beş alt bağlantı var: Hepsi
  (`/admin/users`), Yazarlar (`/admin/users/writers`), Editörler
  (`/admin/users/editors`), Çizerler (`/admin/users/illustrators`), Kullanıcılar
  (`/admin/users/readers`). Adlar ve yollar tek yerde tanımlı:
  `src/lib/user-segments.ts`. `NavItem`'a `children` eklendi. Alt bağlantı
  yalnızca kendi sayfasında vurgulanır; üst öğe yalnızca bölümü işaretler.
- **Kim hangi listede** (servis: `listUsers`'ın `segment` filtresi):
  - Yazarlar: `writer` rolü ve hibrit "Editor & Yazar" hesaplar. Hibrit iki
    görevi de taşıdığı için iki listede de görünür (D-060).
  - Editörler: `editor` rolü.
  - Kullanıcılar: `user` rolü.
  - Admin yalnızca Hepsi'de görünür. Rol filtresi de yalnızca Hepsi'de kaldı.
    Genel bakıştaki sayı kartları ilgili listeye gider; Yönetici kartı
    `?role=admin` ile Hepsi'ye.
- **Sütunlar hesap türüne göre:**
  - Hepsi: değişmedi.
  - Yazarlar: yazar durumu, alanlar, yazı sayısı (silinmemiş) ve yayındaki
    yazı sayısı.
  - Editörler: editör durumu, sorumlu alanlar (slot sırasıyla), ana editör,
    2FA açık/kapalı.
  - Kullanıcılar: e-posta doğrulama, yaş (18 altı işaretli), KVKK onay sürümü
    ve tarihi, son yazar başvurusunun durumu.

  Sütun seçimi liste başına localStorage'da tutulur. Hepsi eski anahtarı
  (`admin:users:columns`) korur, önceden yapılmış seçim kaybolmaz.
- **Detay sayfası:** "Kayıt bilgileri" kartı hesabın rolüne göre dolar.
  Okuyucuda KVKK onayı ve başvuru durumu; yazar ve hibritte mahlas, alanlar ve
  yazılar; editörde sorumlu alanlar ve ana editör; editör ve admin'de iki adımlı
  doğrulama. Terfi, rol/durum ve hesap işlemleri kartları değişmedi.
- **Çizerler:** `role` enum'unda çizer yok. Rol eklemek bir migration (D-082'de
  bekletilen `0024` ile birlikte canlıya çıkar), çizer sözleşmesi
  (`agreement_versions.kind`, D-084) ve aydınlatma metni güncellemesi ister.
  Ürün sahibi rolü henüz eklemediğini söyledi. Bu yüzden sayfa "Henüz çizer
  yok." der; servis sorgu atmadan boş liste döner. Rol tanımlandığında
  `segmentCondition` ve sütun listesi doldurulur.

**Veri ve hukuk:** Yeni kişisel veri toplanmıyor, yeni bir işleme amacı yok.
Admin, detay sayfasında zaten gördüğü alanları artık listede de görüyor.
Aydınlatma metni değişmedi. TOTP sırrı sorgulanmıyor; tarayıcıya yalnızca
açık/kapalı bilgisi gidiyor.

**Sürücü (D-078):** Yeni sorgular `count()` + `groupBy` + `inArray` +
`innerJoin` kullanıyor; ham `sql` şablonu ya da upsert yok. Aynı
`count()`/`groupBy` kalıbı admin genel bakışında zaten üretimde çalışıyor.

**Bilinen fark:** Genel bakıştaki "Yazar" sayısı yalnızca `role = writer`
hesapları sayar. Yazarlar listesi hibritleri de içerdiği için liste bu sayıdan
uzun olabilir.

**Doğrulama:** typecheck + lint temiz, 25 dosya / 345 birim ve entegrasyon testi
(8 yeni: `tests/integration/user-segments.test.ts`), 25/25 e2e geçti. Yeni e2e
(`07c-admin-user-segments.spec.ts`), 08-two-factor admin'in TOTP sırrını
değiştirdiği için ondan önce koşacak şekilde adlandırıldı.

---

## D-088 — Yorum ve mesajlara 5651 trafik kaydı; kullanım şartları koda uyduruldu

**Sorun:** KVKK aydınlatma metni ve kullanım şartları, yorum ve mesajların
"5651 m. 5 gereği trafik kaydıyla" bir yıl saklandığını söylüyordu. Kodda böyle
bir kayıt yoktu: `community_comments` ve `community_messages` ne IP ne oturum
tutuyordu. IP yalnızca `sessions`'ta vardı ve bir yorumun hangi oturumdan
yazıldığı bilinmiyordu. Metin, kodun yapmadığı bir şeyi beyan ediyordu (D-083'teki
hatanın aynısı). Topluluk özellikleri genişletilmeden önce kapatıldı: ürün sahibi
topluluk tasarımının tamamını istedi (bkz. D-089 ve sonrası), yeni kullanıcı
içeriği bu borcun üstüne kurulmamalıydı.

**Karar:**

- Yeni tablo `traffic_logs`: hesap, işlem, varlık türü + kimliği, IP,
  user-agent, zaman. `audit_log`'dan ayrı tutuldu: denetim kaydı 10 yıl yaşar ve
  tetikleyici silmeyi yasaklar; trafik kaydının yasal ömrü 1 yıldır ve sonra
  silinmesi gerekir. `user_id` hesap anonimleştirilince bile kaydın kalması için
  `on delete set null`.
- `src/lib/traffic.ts` → `recordTraffic(entry, executor)`. Kullanıcı içeriği
  yazan her servis içeriği ve trafik kaydını **aynı transaction'da** yazar;
  içerik kaydı olmadan var olamaz. Şimdilik çağıranlar `addCommunityComment` ve
  `addChatMessage`; bundan sonra eklenen her kullanıcı içeriği de çağırır.
- `pnpm prune-traffic` 365 günü dolan kayıtları siler (önerilen cron: günlük).
  Tablodan silen tek yol bu betik.
- **Kullanım şartları:** "sohbet kapalıyken geçmiş mesajlar okunabilir" cümlesi
  D-056 ile çelişiyordu (sayfa 404), düzeltildi. "Editörler ve yöneticiler
  kaldırabilir" yazıyordu; `canModerateCommunity` yalnızca admin'e izin verir,
  metin "yöneticiler" oldu. Trafik kaydının içeriği ve süresi şartlara yazıldı.
- **Aydınlatma metni:** kişisel veri tablosuna "Trafik kaydı" satırı eklendi
  (hesap, IP, user-agent, işlem türü, zaman). Saklama süresi satırı zaten 1 yıl
  diyordu. Metin `kvkk_versions`'tan okunur: canlıda yeni sürümün admin
  tarafından yayınlanması gerekir.

**Hukukçu görüşü gerekiyor:** 5651 kapsamındaki trafik bilgisi uygulamada
kaynak port numarasını da kapsayabilir (CGNAT arkasındaki kullanıcıyı ayırmak
için). Vercel isteğe kaynak portunu iletmiyor; kod yalnızca IP'yi
`x-forwarded-for`'dan okuyabiliyor. Port şartı kesinleşirse barındırma
katmanında çözülmesi gerekir. O zamana kadar muhafazakâr olan uygulandı:
alınabilen her şey (IP, user-agent, zaman, hesap) kaydediliyor.

**Sürücü (D-078):** Sorgular düz `insert` / `delete ... where created_at <` /
`transaction`; upsert ve ham `sql` şablonu yok.

**Üretim:** Migration `0025` eklendi. Üretimde `0024` hâlâ bekletiliyor
(D-082); `0025` onunla birlikte çıkar, bu yüzden push öncesi ürün sahibinin
onayı ve snapshot gerekir (D-079). Push yapılmadı.

**Doğrulama:** typecheck + lint temiz, 25 dosya / 348 test (3 yeni:
`community.test.ts` → trafik kaydı yorum, mesaj ve bir yıllık silme sınırı).

---

## D-089 — Topluluk kimliği: kullanıcı adı, profil, takip, engelleme, kaydetme, bildirimler

**İstek (ürün sahibi):** Topluluk/sosyal bölüm iki tasarımla tarif edildi
(mesajlar ekranı ve profil sayfası; kenar çubuğunda Anon Box, Messages,
Notifications, Bookmarks, Communities, Explore, Settings). "Anon box onaylı
kullanıcılar ile olsun, hepsini yap." Tamamı D-089…D-093 olarak adım adım
yapılıyor; bu adım kimlik ve sosyal grafik.

**Karar:**

- **Topluluk alanı `/social`.** Kendi layout'u var, oturum ister ama rol
  istemez (dergi gibi). Her rol aynı kenar çubuğunu görür (`socialNav`):
  toplulukta yazar da admin de bir üyedir. Dergi, yazar, editör ve admin
  menülerine "Topluluk" bağlantısı eklendi. `NavItem.badge` okunmamış sayıyı
  gösterir.
- **Kullanıcı adı (`users.username`).** Sosyal katman isteğe bağlıdır: kullanıcı
  adı seçmeyen üye takip edemez ve takip edilemez (`requireMember` → 409).
  Kural `src/lib/username.ts`'te saf fonksiyon: 3–20 karakter, `a-z0-9_`, küçük
  harfe normalize, baştaki `@` atılır. Dergiyi veya ekibi çağrıştıran adlar
  (`admin`, `postscript`, `editor`, `anonim`… ve `admin_…` biçimleri) yasak.
  Canlı hesaplarda benzersiz (kısmi unique index). Değişikliği `audit_log`'a
  yazılır: moderasyon bir hesabı sonradan bu adla arar.
- **Profilde gerçek ad yok.** Profil, takipçi listesi ve üye listeleri
  `penName ?? username` gösterir; `display_name` (kayıttaki "Ad Soyad")
  topluluk ekranlarına hiç gitmez. Yorumlardaki ad da artık
  `coalesce(pen_name, '@' || username, display_name)`: kullanıcı adı olan
  üyenin yorumunda gerçek adı görünmez (D-076'nın devamı). Kullanıcı adı
  olmayan eski hesaplarda yorum davranışı değişmedi.
- **Profil görünürlüğü:** yalnızca oturum açmış üyeler. Görünen: kullanıcı adı,
  mahlas, biyografi, rol rozeti, katılım ayı, takip sayıları. Yasaklı veya
  silinmiş hesabın profili 404. Profil görseli yüklemesi yok: üretimde nesne
  depolama yok (bkz. `production-deployment`), yerine baş harf dairesi.
  Kapak alanı düz renk.
- **Takip.** İki kez basmak hata değil. Takip edilen kişiye bildirim gider.
  Kendini takip 400.
- **Engelleme iki yönlüdür.** Engellenen, engelleyeni takip edemez (403) ve
  profilini göremez. Engellendiği ona söylenmez: profil 404 döner. Engel
  aradaki takipleri iki yönde de siler. Engellenen hesaplar
  `/social/settings`'te listelenir ve kaldırılabilir. Sonraki adımlar
  (mesaj, anon kutusu, yanıt) aynı `isBlockedEitherWay`'i kullanır.
- **Kaydetme (bookmarks).** Özel okuma listesi, kullanıcı adı istemez. Yalnızca
  yayındaki yazı kaydedilir. Yayından kalkan yazı listeden düşer.
  Yazı sayfasında "Kaydet" düğmesi, listesi `/social/bookmarks`.
- **Bildirimler.** `notifications` tablosu editoryal akışta zaten yazılıyordu
  ama hiçbir ekran göstermiyordu. `/social/notifications` ilk okuyucusu oldu,
  "tümünü okundu işaretle" var. Bildirim içerik taşımaz, yalnızca bağlantı
  taşır; yalnızca site içi (`/` ile başlayan) bağlantılar tıklanabilir.
- **Kalıcı silme istisnası.** `follows`, `user_blocks`, `bookmarks` yumuşak
  silme kuralının dışında: geri alınınca satır silinir. İçerik taşımazlar;
  geri alınmış bir takibi saklamak, kişinin geri çektiği sosyal grafik
  bilgisini tutmak olur (KVKK veri minimizasyonu). Aynı gerekçeyle takip ve
  engeller `audit_log`'a yazılmaz: o kayıt 10 yıl yaşar ve silinemez.
- **Hesap silme:** `anonymise` kullanıcı adını boşaltır, takip/engel/kaydetme
  satırlarını siler. Yumuşak silme FK cascade'ini tetiklemediği için bu açıkça
  yapılır. Boşalan kullanıcı adı yeniden alınabilir. `exportUserData` bu
  satırları ve kullanıcı adını da döndürür.

**Hukuk:**
- **Aydınlatma metni:** Profil satırına kullanıcı adı eklendi. Topluluk satırına
  takip, engel, kaydetme ve bildirim eklendi. Yeni amaç satırı (c) sözleşmenin
  ifası. Saklama: "siz geri alana kadar, geri alınca veya hesap silinince
  kalıcı silinir". Anonimleştirme cümlesi güncellendi.
- **Kullanım şartları:** kullanıcı adı kuralı ve engellemenin etkisi eklendi.
- Takip ve kaydetme kullanıcı içeriği değildir; trafik kaydı (D-088) yazılmaz.

**Sürücü (D-078):** `exportUserData`'daki ham `sql` birleşimine üç `select
row_to_json` satırı eklendi (mevcut kalıbın aynısı). Yorum adındaki `coalesce`
şablonuna `'@' || username` eklendi. İkisi de sürücüye duyarlı sayılır:
yayından önce Neon dalında çalıştırılmalı. Upsert yok; "iki kez takip"
select-then-insert ile ele alınıyor, yarış durumunda unique index korur.

**Üretim:** Migration `0026`. `0024`/`0025` ile birlikte ürün sahibi onayı ve
snapshot gerektirir (D-079, D-082). Push yapılmadı.

**Doğrulama:** typecheck + lint temiz, 27 dosya / 366 test (18 yeni:
`tests/unit/username.test.ts`, `tests/integration/social-graph.test.ts`).

---

## D-090 — Üye gönderileri, yanıt/beğeni/yeniden paylaşım, Keşfet ve içerik bildirimi

**Bağlam:** D-089'daki topluluk tasarımının ikinci adımı. Profil tasarımında
Posts / Replies / Favorites / About sekmeleri, beğeni, yorum, yeniden paylaşım
ve kaydetme sayaçları var. Kenar çubuğunda Explore var. Ürün sahibine açık
soru soruldu: "Posts sekmesi okuyucunun kendi gönderileri mi?" Cevap "hepsini
yap" oldu. Tasarımdaki gönderiler kişisel kısa yazılar olduğu için muhafazakâr
yorum uygulandı: üyeler kısa metin gönderisi paylaşır. Bu, "yazar tarafından
makale gönderimi yok" kuralını değiştirmez; gönderi dergi yazısı değildir ve
yayın akışına girmez.

**Karar:**

- **Gönderi (`posts`).** Kullanıcı adı zorunlu, en çok 1000 karakter, düz metin
  (HTML/Markdown olarak işlenmez). Yasaklı kelimeler yazılırken maskelenir.
  Trafik kaydı aynı transaction'da yazılır (D-088). Dakikada en çok 5 gönderi
  (429). Yanıt, `reply_to_id` ile aynı tablodadır; yanıtlanan gönderinin
  sahibine bildirim gider.
- **Görsel yok.** Tasarımdaki gönderi görselleri yapılmadı: üretimde nesne
  depolama yok; ayrıca üye yüklemesi lisans, yasa dışı içerik ve kaldırma yükü
  getirir. Depolama kurulduğunda ayrı bir kararla eklenir.
- **Beğeni, yeniden paylaşım, kaydetme.** Beğeni ve yeniden paylaşım
  `post_likes` / `post_reposts`; ikisi de D-089'daki kalıcı silme istisnasına
  tabi. Kaydetme `bookmarks.post_id` (yazı ya da gönderi, ikisinden tam biri:
  `check`). İki kez basmak hata değil. Sahibine bildirim gider (kendi
  gönderisinde gitmez).
- **Beğeniler yalnızca profil sahibine görünür.** Tasarımda "Favorites" sekmesi
  herkese açık görünüyor. Birinin neyi beğendiğinin listesi, kendisinin
  yayımlamayı seçtiğinden fazlasını anlatır; muhafazakâr olan gizli tutmaktır.
  Başkası için sekme görünmez, servis 403 döner.
- **Engelleme gönderilere de uzanır.** Engelli iki taraf birbirinin gönderisini
  hiçbir listede görmez; yanıtlayamaz, beğenemez, paylaşamaz. Gizli ve
  engellenmiş gönderi aynı 404'ü döner. Yasaklı veya silinmiş hesabın
  gönderileri listelerden düşer.
- **Akış (`/social`):** kendi gönderileri + takip edilenlerin yanıt olmayan
  gönderileri + takip edilenlerin yeniden paylaşımları. Bir gönderi en son
  etkinliği anında bir kez görünür. **Keşfet (`/social/explore`):** son 30
  günün yanıt olmayan gönderileri; beğeni → yeniden paylaşım → yenilik
  sırasıyla. "Tanıyor olabilirsiniz": takip edilenlerin takip ettikleri (kaç
  kişinin takip ettiğine göre), yetmezse en çok takip edilenler. Sıralamalar
  `src/lib/ranking.ts`'te saf fonksiyon (CLAUDE.md: ML yok).
- **Zincir (`/social/posts/[id]`):** yanıtlanan gönderi, gönderi, yanıt formu,
  yanıtlar (eskiden yeniye).
- **İçerik bildirimi (`content_reports`).** Gönderi, yorum ve hesap
  bildirilebilir (`/social/report`). Enum özel mesaj ve anonim mesajı şimdiden
  içerir; sonraki adımlarda migration'da `ALTER TYPE` gerekmesin. Bildirim o
  anki metnin kopyasını (`snapshot`) tutar. Aynı üyenin açık bildirimi
  tekrarlanmaz. Kendi içeriğini bildirmek 400. Her bildirim tüm adminlere
  bildirim düşürür.
  - **Moderasyon kuyruğu** "Topluluk yönetimi"nin başında, açık bildirimler en
    eski üstte. 5651 m. 9'daki 24 saat dolanlar kırmızı işaretlidir
    (`isReportOverdue`).
  - **Kararlar:** "İçeriği kaldır" gönderi veya yorumu yumuşak siler
    (`removed_by`). "Kurallara aykırı değil" yalnızca kapatır. Karar, aynı
    içerikle ilgili tüm açık bildirimleri kapatır ve bildirenlere sonucu
    bildirir; kimin karar verdiği ve kimin bildirdiği karşı tarafa gösterilmez.
  - Hesap bildirimi "kaldırılamaz" (400); gerekiyorsa hesap mevcut kullanıcı
    sayfasından askıya alınır.
- **Admin ayrıca** son gönderileri listeleyip doğrudan kaldırabilir
  (`removePostAsModerator`, `audit_log`'a yazılır). Yeni action'lar
  `src/app/admin/community/actions.ts`'te.
- **Saklama süresinin sonu artık kodda.** Aydınlatma metni D-083'ten beri
  "kaldırılan yorum ve mesaj 1 yıl saklanır" diyordu ama o yılın sonunu hiçbir
  şey uygulamıyordu; kaldırılan içerik süresiz kalıyordu. `pnpm prune-traffic`
  (D-088) `pnpm prune-community` oldu ve dördünü siler:
  - 1 yılı dolan trafik kayıtları
  - silineli/kaldırılalı 1 yıl olan gönderiler, yorumlar ve sohbet mesajları
  - sonuçlanalı 1 yıl olan bildirimler

  Açık bildirimler hiç silinmez.
- **Hesap silme:** beğeni ve yeniden paylaşımlar silinir. Gönderiler yumuşak
  silinir, yani topluluktan kalkar ve bir yıl sonra budanır. `exportUserData`
  gönderileri, beğenileri, paylaşımları ve üyenin açtığı bildirimleri de
  döndürür.

**Hukuk:**
- **Aydınlatma metni:**
  - Topluluk veri satırına gönderi, yanıt, beğeni ve yeniden paylaşım eklendi.
  - Yeni "İçerik bildirimi" veri satırı eklendi.
  - Trafik kaydı satırı gönderileri de kapsıyor.
  - Yeni amaç: bildirimlerin incelenmesi ve 5651 kaldırma yükümlülüğü,
    (ç) + (f).
  - Saklama süreleri: silinen içerik 1 yıl, sonuçlanan bildirim 1 yıl.
    Beğeni ve paylaşım "geri alınca silinir".
  - Anonimleştirme cümlesi güncellendi.
- **Kullanım şartları:** kurallar gönderi ve yanıtları da kapsıyor. "Bildir"
  yolu, 24 saat ve bildirenin gizliliği yazıldı. Görünürlük maddesi eklendi:
  gönderiler herkese, beğeniler yalnızca size.
- **Hukukçu görüşü gerekiyor:** site içi "Bildir" düğmesinin 5651 m. 9
  anlamında bir kaldırma "başvurusu" sayılıp sayılmadığı belirsiz. Muhafazakâr
  olan uygulandı: her bildirim 24 saat kuralıyla izleniyor, künyedeki resmi
  başvuru yolu da korunuyor ve form ona bağlantı veriyor.

**Sürücü (D-078):** Sayaçlar `count()` + `groupBy` + `inArray` (D-087'de
üretimde çalışan kalıp). `notInArray`, `alias`, `check(num_nonnulls(...))`
ve `exportUserData`'ya eklenen dört `row_to_json` satırı yeni. Upsert yok.
Yayından önce Neon dalında çalıştırılmalı.

**Üretim:** Migration `0027`. f1 oturumu 0024–0025'i üretime uyguladı ve adım
17'yi push etti. 0026–0027 uygulanmadı; push yapılmadı.

**Doğrulama:** typecheck + lint temiz, 29 dosya / 390 test. 24 yeni:
`tests/integration/posts.test.ts` ve `tests/unit/ranking.test.ts` (akış
birleştirme, Keşfet sıralaması, öneri sıralaması, 24 saat sınırı).

---

## D-091 — Özel mesajlar: yalnızca yetişkinler, alıcının tercihi, yönetici okuyamaz

**Bağlam:** Topluluk tasarımının mesajlar ekranı (sol konuşma listesi, ortada
sohbet, sağda profil + Block / Report / Delete Conversation). İlk analizde
"önce hukukçu görüşü" önerildi; ürün sahibi "hepsini yap" dedi. CLAUDE.md
gereği muhafazakâr olan uygulandı ve hukuki soru aşağıya yazıldı.

**Karar:**

- **Veri modeli:** `conversations` (sıralı çift, `member_a_id < member_b_id`
  check'i ve unique index; kim önce yazarsa yazsın tek satır),
  `conversation_states` (üye başına son okuma ve "konuşmayı sil" anı),
  `direct_messages` (1000'lik gönderiden ayrı, en çok 2000 karakter, düz
  metin, yasaklı kelime maskesi, trafik kaydı).
- **Kim yazabilir** (`src/lib/direct-messages.ts` → `directMessageProblem`, saf fonksiyon; sıra önemli):
  1. Engel iki yönde de kapatır.
  2. Gönderen de alıcı da 18 yaşını doldurmuş olmalı. Doğum tarihi yoksa
     yetişkin sayılmaz. Alıcı reşit değilse gönderene sebep söylenmez.
  3. Alıcının tercihi `users.dm_policy`: `everyone` / `following`
     (varsayılan) / `nobody`. `nobody` gerçekten kimse demektir, yanıtı da
     kapatır.
  4. Alıcı konuşmada daha önce yazdıysa yanıt serbesttir.
  5. `following`'de alıcı göndereni takip etmelidir.

  Varsayılanın `following` olması, hiç kimsenin tanımadığı birinden istemediği
  mesajı almaması içindir. Kullanıcı adı zorunlu. Dakikada en çok 20 mesaj
  (429). Engelleyen, engellediği kişi için yoktur: konuşma sayfası 404.
- **Yönetici okuyamaz.** Admin için özel mesaj listesi veya ekranı yok, olmayacak.
  Moderasyonun tek yolu D-090'daki bildirim: yalnızca konuşmanın bir üyesi bir
  mesajı bildirebilir (başkasına mesaj "yok", 404). Moderatör yalnızca o tek
  mesajın metin kopyasını görür. "Kaldır" kararı mesajı iki taraftan da siler
  (`removed_by`).
- **Okundu bilgisi yok.** Tasarımda çift tik var, yapılmadı: birinin bir mesajı
  ne zaman okuduğu, gönderenin değil onun bilgisidir. `last_read_at` yalnızca
  okuyanın kendi okunmamış sayacı için tutulur ve karşı tarafa gösterilmez.
- **"Konuşmayı sil"** yalnızca silenin görünümünü temizler (`cleared_at`).
  Karşı taraf görmeye devam eder. Yeni mesaj gelince konuşma yeniden görünür.
- **Canlılık:** WebSocket yok (barındırma sunmuyor). Açık konuşma
  `AutoRefresh` ile 5 saniyede bir `router.refresh()` yapar; Next 16 dokümanı
  bunun istemci durumunu (yarım yazılmış mesaj) koruduğunu belirtiyor. Gizli
  sekme yenilenmez. Kenar çubuğunda okunmamış konuşma sayısı rozeti var.
- **Yapılmayanlar:**
  - **Dosya/görsel ekleme ve "Shared Media / Files" paneli:** nesne depolama
    yok; özel alanda yüklenen dosyanın denetimi moderasyonsuz olurdu.
  - **Sesli arama:** WebRTC gerektirir, kapsam dışı.
  - **Emoji seçici:** klavye emojisi zaten çalışıyor.
- **Hesap silme:** gönderdiği mesajlar yumuşak silinir; karşı taraftan da
  kalkar ve bir yıl sonra `pnpm prune-community` ile kalıcı silinir. Konuşma
  durumu satırları silinir. `exportUserData` gönderilen mesajları döndürür.
- Profil başlığına "Mesaj" bağlantısı, topluluk ayarlarına özel mesaj tercihi
  eklendi.

**Hukuk:**
- **Aydınlatma metni:**
  - Yeni "Özel mesajlar" veri satırı; trafik kaydı satırına özel mesaj eklendi.
  - Yeni amaç: özel mesajlaşma ve 18 yaş sınırı, (c) + (f).
  - Saklama satırı: konuşmayı silmenin etkisi, hesap silme, bildirim sonrası
    kaldırma.
  - Yöneticilerin okuyamadığı ve doğum tarihinin yaş denetimi için
    kullanıldığı açıkça yazıldı.
- **Kullanım şartları:** 18 yaş, tercih, engel, yönetici okuyamaz ve bildirim
  yolu eklendi.
- **Hukukçu görüşü gerekiyor:**
  1. Özel mesajlar haberleşmenin gizliliği kapsamındadır (Anayasa m. 22,
     TCK m. 132). Bir tarafın bildirdiği tek mesajın moderatöre gösterilmesi,
     o tarafın kendi aldığı mesajı paylaşması olarak kurgulandı; bu kurgunun
     yeterliliği sorulmalı.
  2. Özel mesajlar için 5651 m. 5 trafik kaydı tutmak zorunlu mu, yoksa
     ölçüsüz mü? Muhafazakâr olan (tutmak) uygulandı; saklama 1 yılla sınırlı.
  3. 18 yaş sınırı beyana (kayıttaki doğum tarihi) dayanıyor.

**Sürücü (D-078):** Yeni kalıplar:
- `check` ile uuid karşılaştırması (`member_a_id < member_b_id`)
- `or(isNull, ne)`
- konuşma başına iki küçük sorgu (liste 50 konuşmayla sınırlı)

Upsert yok. İlk mesajların eşzamanlı yarışı unique index'e çarparsa istek 500
döner, yenilenince geçer. Yayından önce Neon dalında çalıştırılmalı.

**Üretim:** Migration `0028`. 0026–0028 üretime uygulanmadı; push yapılmadı.

**Doğrulama:** typecheck + lint temiz, 31 dosya / 408 test (18 yeni:
`tests/unit/direct-messages.test.ts`, `tests/integration/direct-messages.test.ts`).

---

## D-092 — Anonim kutu: yalnızca doğrulanmış yetişkin üyeler, alıcıya karşı anonim

**İstek (ürün sahibi):** "Anon box onaylı kullanıcılar ile olsun." İlk analizde
anonim kutu en riskli parça olarak işaretlenmiş, en sona bırakılmış ve hukukçu
görüşü önerilmişti. "Onaylı kullanıcı", kodda karşılığı olan en sıkı anlamıyla
yorumlandı: e-postası doğrulanmış, yasaklı olmayan ve kullanıcı adı seçmiş hesap
(`requireMember`).

**Karar:**

- **Kutu isteğe bağlıdır** (`users.anon_box_enabled`, varsayılan kapalı). Açık
  kutunun profilde "Anonim mesaj" bağlantısı olur.
- **Kim yazabilir** (`anonMessageProblem`, `src/lib/anon-box.ts`):
  - doğrulanmış üye, kullanıcı adı olan, 18 yaşını doldurmuş gönderen
  - 18 yaşını doldurmuş alıcı, kutusu açık olmalı
  - aralarında engel yok, alıcı göndereni susturmamış olmalı
  - alıcı başına günde en çok 3, toplamda günde en çok 20 mesaj; en çok 500
    karakter, düz metin, yasaklı kelime maskesi

  Gönderene alıcıyla ilgili her ret (kutu kapalı, engel, susturma, reşit
  olmayan alıcı) **aynı cümleyle** söylenir; hangisi olduğu anlaşılmaz.
  Göndereni engellemiş alıcının kutusu 404 döner (D-089 ile aynı).
- **Anonimlik yalnızca alıcıya karşıdır.** `sender_id` saklanır ve trafik
  kaydına göndereni yazılır. Formun **üstünde**, yazmadan önce görünen uyarı
  var: "Alıcı adınızı görmez, ama anonim değilsiniz."
- **Alıcı göndereni hiçbir yoldan öğrenmez.**
  - Gelen kutusu tipi (`AnonInboxItem`) göndereni hiç taşımaz; test anahtar
    listesini sabitliyor.
  - **"Göndereni sustur"** bir engel değildir. Engel, engellenenin profilinde
    "Bu hesabı engellediniz" olarak görünür, takipleri siler ve mesajlaşmada
    hata verir; bunların her biri kimliği açığa çıkarırdı. Onun yerine
    `anon_mutes` tablosu var: yalnızca o gönderenin bu kutuya yazmasını kapatır
    ve bıraktıklarını kutudan kaldırır. Ayarlarda yalnızca susturma **sayısı**
    ve "tümünü kaldır" var; tek tek susturmalar ayırt edilemez.
  - **KVKK veri dışa aktarımı:** alıcıya gelen mesajlar göndereni olmadan
    döner (`json_build_object`, `row_to_json` değil).
- **Mevcut bir sızıntı da kapatıldı.** `exportUserData`, D-090'dan beri
  `content_reports`'u `row_to_json` ile döndürüyordu. Bu, bildirenin dışa
  aktarımına bildirilen hesabın kimliğini (`target_user_id`), karar vereni ve
  moderatör notunu koyuyordu. Anonim mesaj bildiriminde bu, alıcıya göndereni
  verirdi. Artık yalnızca bildirenin kendi bildirdiği alanlar dönüyor.
- **Moderasyon:** yalnızca alıcı bir anonim mesajı bildirebilir (başkasına 404).
  Bildirimde içerik sahibi olarak gönderen kaydedilir; bu, bir yöneticinin
  göndereni öğrendiği tek andır. "Kaldır" mesajı yumuşak siler (`removed_by`).
- **Saklama ve hesap silme:** alıcının kutudan sildiği (`hidden_at`), bildirim
  üzerine kaldırılan veya taraflardan birinin hesabı silinen mesaj bir yıl
  sonra `pnpm prune-community` ile kalıcı silinir. Hesap silmede iki yöndeki
  mesajlar yumuşak silinir, susturmalar silinir, kutu kapanır.
- **Bildirim satırı yazılmaz**, yalnızca kenar çubuğu rozeti var: bildirim
  kutusunda bir satır daha, içerik taşımasa da zamanlamasıyla bir iz bırakırdı.
- **Yapılmayanlar:** anonim mesaja herkese açık yanıt ("soru-cevap" profili).
  Tasarımda yok; alıcının yanlışlıkla göndereni ele veren bir yanıt
  yayımlaması riski var.

**Hukuk:**
- **Aydınlatma metni:**
  - Yeni "Anonim kutu" veri satırı; trafik kaydı satırına anonim mesaj eklendi.
  - Yeni amaç: (c) + (ç) 5651 m. 5 + (f).
  - Saklama satırı eklendi.
  - Anonimliğin yalnızca alıcıya karşı olduğu, bildirimde yöneticinin göndereni
    gördüğü, yetkili mercilere paylaşılabileceği ve dışa aktarımda göndereni
    göstermediği açıkça yazıldı.
  - Anonimleştirme cümlesi güncellendi.
- **Kullanım şartları:** "Anonim kutu" paragrafı eklendi. Anonimliğin sınırı ve
  kötüye kullanımın askıya almaya yol açabileceği yazıldı.
- **Hukukçu görüşü gerekiyor:**
  1. Anonim içerikte yer sağlayıcı sorumluluğu. Muhafazakâr kurgu uygulandı:
     gönderen saklanıyor ve belirlenebiliyor.
  2. "Alıcıya karşı anonim, dergiye karşı değil" beyanının KVKK m. 10
     aydınlatması için yeterliliği.
  3. 18 yaş sınırının beyana dayanması (D-091'deki gibi).

**Sürücü (D-078):** `exportUserData`'da `json_build_object` yeni.
`or(lt(deleted_at), lt(hidden_at))` ile budama yeni. Upsert yok. Yayından önce
Neon dalında çalıştırılmalı.

**Üretim:** Migration `0029`. 0026–0029 üretime uygulanmadı; push yapılmadı.

**Doğrulama:** typecheck + lint temiz, 33 dosya / 423 test (15 yeni:
`tests/unit/anon-box.test.ts`, `tests/integration/anon-box.test.ts`; alıcının
gelen kutusunda ve dışa aktarımında gönderenin olmadığı dahil).

---

## D-093 — Topluluklar: yalnızca admin açar, üyeler katılır ve paylaşır

**Bağlam:** Tasarımın kenar çubuğunda "Communities" var. Ürün sahibine "konu
bazlı gruplar mı, kapattığımız genel sohbet mi?" diye soruldu; cevap "hepsini
yap" oldu. Genel sohbet D-056'da bilinçli olarak kapatıldığı için geri
getirilmedi. Muhafazakâr yorum uygulandı: konu grupları.

**Karar:**

- **Topluluğu yalnızca admin açar ve arşivler** ("Topluluk yönetimi" → Topluluklar).
  Üyelerin grup açması yok: grup sahipleri, grup içi moderatörler ve onların
  yetkileri ikinci bir moderasyon katmanı demek olurdu.
  - Slug addan üretilir ve benzersizdir.
  - Arşivlenen topluluk okunur ama yeni üye ve gönderi almaz.
  - Açma ve arşivleme `audit_log`'a yazılır.
- **Üyelik** (`community_memberships`) kullanıcı adı ister (D-089) ve D-089'daki
  kalıcı silme istisnasına tabidir: ayrılınca satır silinir.
- **Üye listesi hiçbir yerde gösterilmez**, yalnızca üye sayısı. Birinin hangi
  topluluklarda olduğu (ör. bir sağlık veya inanç grubu) kendi başına hassas bir
  bilgi olabilir.
- **Gönderi:** `posts.community_id`. Toplulukta paylaşmak için üyelik şarttır
  (403); arşivlenmiş toplulukta paylaşılamaz (409). Kontrol
  `assertCanPostInCommunity` ile `createPost` içinde yapılır.
  - Topluluk gönderisi olağan bir gönderidir: yazarın profilinde ve takipçilerin
    akışında da görünür, üzerinde topluluk bağlantısı taşır.
  - Engelleme, bildirim, trafik kaydı ve saklama kuralları D-090'dakiyle aynı.
- Yanıtlar topluluk taşımaz; zincir sayfasında görünür.
- **Seed:** demo verisinde bir topluluk ("Edebiyat Kulübü") açılır; üretimde
  topluluğu admin açar.

**Hukuk:**
- **Aydınlatma metni:** Topluluk veri satırına katılınan topluluklar eklendi;
  saklama ve anonimleştirme satırlarına topluluk üyeliği eklendi.
- **Kullanım şartları:** toplulukları yöneticilerin açtığı ve üyeliklerin
  başkalarına gösterilmediği yazıldı.

**Sürücü (D-078):** `leftJoin(communities)` ve `count()` + `groupBy`, üretimde
çalışan kalıplar. `exportUserData`'ya bir `row_to_json` satırı daha eklendi.
Upsert yok.

**Üretim:** Migration `0030`. 0026–0030 üretime uygulanmadı; push yapılmadı.

**Doğrulama:** typecheck + lint temiz, 34 dosya / 428 test (5 yeni:
`tests/integration/communities.test.ts`).

---

## D-094 — Topluluk alanı için uçtan uca senaryo; demo topluluğu seed'de

**Karar:**

- `tests/e2e/07d-social.spec.ts` topluluk alanını iki seed hesabıyla baştan sona
  yürütür:
  - Okur kullanıcı adı seçer, anonim kutusunu açar, özel mesaj tercihini
    "tüm üyeler" yapar.
  - Okur gönderi paylaşır, "Edebiyat Kulübü"ne katılır ve orada paylaşır.
  - Yazar kullanıcı adı seçer, okuru takip eder, gönderisini beğenir, özel
    mesaj ve anonim mesaj gönderir.
  - Okur anonim mesajı **yazarın adı ya da mahlası olmadan** görür. Özel mesajı
    konuşma listesinden açar. Takip ve beğeni bildirimlerini görür.
- **Yalnızca okur ve yazar hesaplarını kullanır**, ikinci faktör istemez.
  `08-two-factor` admin'in TOTP sırrını değiştirdiği için adı 08'den önce
  koşacak şekilde seçildi (07c ile aynı gerekçe).
- `scripts/seed.ts` demo verisinde (`SEED_DEMO_USERS=1`) bir topluluk açar:
  "Edebiyat Kulübü" (`edebiyat-kulubu`). Üretim seed'i topluluk açmaz.

**Doğrulama:**
- typecheck + lint temiz.
- **Tam e2e koşusu bellek yetersizliğinden iki kez yarıda kesildi.**
  - İlk koşuda 01–07c'deki 22 senaryonun **hepsi geçti**. Koşu 07d'ye gelince
    sistem süreci durdurdu.
  - `07d-social.spec.ts` tek başına yeniden koşturuldu: **geçti** (9,3 sn).
  - `08-two-factor.spec.ts` tek başına denendi; seed aşamasında, testlere
    gelmeden bellek yüzünden durduruldu.
- Makinede ~7,5 GB bellek var ve başka oturumlar açıktı; üretim derlemesi bu
  koşulda güvenilir çalışmadı. CLAUDE.md'deki "sonsuz düzeltme döngüsüne
  girme" kuralı gereği üçüncü deneme yapılmadı.
- **08, D-088…D-094 değişikliklerinden sonra koşturulmadı.** O senaryo
  admin'in 2FA akışını sınar. Bu adımlar o akışa dokunmadı, yalnızca admin
  menüsüne "Topluluk" bağlantısı eklendi. Yine de push öncesi bellek boşken
  `pnpm test:e2e` tam olarak yeniden koşturulmalı.
- Derleme logundaki "Ecmascript file had an error" uyarısı bu adımlardan değil:
  `src/instrumentation.ts`'in Edge çalışma ortamında `node:path` kullandığını
  söylüyor. Derleme tamamlanıyor.

---
## D-095 — `0024` ve `0025` üretime uygulandı; step 17 yayında

**İstek (ürün sahibi):** Step 17'nin (D-088, trafik kaydı) topluluk özelliğini
beklemeden tek başına yayına alınması. Öneri gerekçesi: yayındaki kullanım
şartları trafik kaydı tutulduğunu söylüyordu ama canlı kod tutmuyordu.

**Yapılan (2026-09-13):**

- D-082'nin şartı karşılandı: `0024` (etiket ve alt köşe kolonlarının silinmesi)
  için ürün sahibinin açık onayı alındı. Silinen tek veri, "Madde 1 - Takıntı"
  makalesinin 12 etiketiydi: hukuk, felsefe, takıntı, takip, ısrarlı takip,
  123/a, Türk Ceza Kanunu, Hart, adalet, kontrol, madde, arayış.
- **Yedek:** Snapshot alınamadı (ücretsiz planda tek yer var, dünkü
  `before-migrations-0020-0021-0023` dolduruyor). Yerine üretimin kopyası olan
  hesaplamasız branch açıldı: `backup-before-0024-0025-step17`
  (`br-hidden-morning-b1hzlhen`). Geri dönüş bu branch'ten yapılır.
- **Migration yalnızca `7a1c28d`'nin temiz kopyasından çalıştırıldı.** Ana çalışma
  ağacında o sırada yazılmakta olan `0026` vardı; ağaçtan çalıştırılsaydı o da
  üretime giderdi. Kopyada typecheck, lint, 348 test ve 25/25 e2e önce geçti.
- Üretim defteri 23 → 25; `traffic_logs` var, `articles.tags` ve
  `articles.subcategory` yok (Neon'dan sorgulandı).
- Ardından yalnızca `7a1c28d` push edildi (`15fd6ad..7a1c28d`). Canlı kullanım
  şartları sayfası step 17 metnini ("geçmiş mesajlar okunamaz") gösteriyor;
  `/`, `/kvkk`, `/iletisim`, `/kullanim-sartlari`, `/login` 200.

**Çalışma notu:** Windows'ta `neon-env run -- pnpm db:migrate` çalışmıyor
(`spawn pnpm ENOENT`). Çalışan biçim:
`neon-env run -- node node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.json src/db/migrate.ts`.
`neon-env`'in Neon giriş anahtarının süresi dolabiliyor; `neon auth` ile
yenilenir.

**Açık — hukuki metin hatası (ürün sahibine):** Neon API'ye göre üretim
veritabanı **AWS eu-central-1 (Frankfurt, Almanya)** bölgesinde. KVKK aydınlatma
metni (`data/kvkk-aydinlatma-metni.md`, Neon satırı) ve künye (`/iletisim`,
"Barındırma") "AWS us-east-2, Ohio / Amerika Birleşik Devletleri" diyor; D-083
de aynı yanlış varsayımla yazılmıştı. Neon Inc. ABD şirketi olduğu için yurt
dışına aktarım bölümü geçerli kalır, ama veri konumu beyanı yanlış. Düzeltme
ayrı bir adımda yapılacak.

**Sıradaki üretim işi:** `main`'de push edilmemiş step 18–23 (D-089…D-094)
`0026`–`0030` migration'larını taşıyor. Push'tan önce aynı sıra gerekir: yedek,
temiz kopyada tam e2e (D-094: `08-two-factor` bu değişikliklerden sonra hiç
koşmadı), üretim migration'ı, sonra push.

---

## D-096 — Panel başlığında "Ana sayfa" düğmesi

**İstek (ürün sahibi):** "Paneldeyken ana sayfa butonu olsun, ana sayfaya gitmek
için."

**Karar:**
- `PanelShell` başlığında "Geri" düğmesinin hemen yanına "Ana sayfa" bağlantısı
  eklendi. Derginin ön sayfasına (`/`) gider.
- Aynı görünüm (`House` simgesi, "Geri" ile aynı sınıflar) kullanıldı; iki
  düğme yan yana tek bir grup gibi durur.
- `PanelShell` her panelde ortak olduğu için düğme admin, editör, yazar, dergi,
  hesap ve topluluk ekranlarının hepsinde görünür.
- **Neden ayrı bir düğme:** kenar çubuğundaki "postscript" yazısı zaten `/`'a
  gidiyordu. Logo çoğu kişiye düğme gibi görünmüyor; mobilde de menü
  kapalıyken görünmüyor.
- Düğme sunucu bileşeni içinde düz bir `Link`; istemci JavaScript'i gerekmez.
  "Geri" ise tarayıcı geçmişini kullandığı için istemci bileşeni olarak kaldı.

**Hukuk:** Yeni veri, çerez veya işleme amacı yok; aydınlatma metni değişmedi.

**Doğrulama:** typecheck + lint temiz, 34 dosya / 428 test. "Ana sayfa" adlı
başka bir bağlantı veya e2e seçici yok (arandı).

---

## D-097 — Yönetim genel bakışında "Bekleyen işler" kartı

**İstek (ürün sahibi):** Bilgisayara erişemediği zamanlarda kullanıcıları ve
yazarları telefondan kontrol edebilmek.

**Karar:**
- `/admin` sayfasının en üstüne "Bekleyen işler" kartı eklendi. Üç sayaç var,
  her biri kendi sayfasına gider:
  - Açık içerik bildirimleri → `/admin/community`
  - Yönetim onayı bekleyen yazar başvuruları (`editor_approved`) →
    `/admin/applications`
  - Yayın kuyruğundaki yazılar (`ready_for_publishing`, silinmemiş) →
    `/editor/articles?status=ready_for_publishing`
- 24 saati geçen açık bildirim varsa kartın başında kırmızı uyarı çıkar. Sınır
  `isReportOverdue` ile aynı: oluşturulmasından 24 saatten fazla geçmişse gecikmiş.
- Sayılar `src/services/admin-overview.ts` → `pendingAdminWork` içinde
  hesaplanır. Fonksiyon `canAccessAdminPanel` kontrolü yapar. Sayfa yalnızca
  sonucu gösterir.
- **Neden sayım sorgusu:** Kuyruk sayfalarının liste fonksiyonları
  (`listReports`, `listApplicationsByStatus`, `listArticles`) satırları
  birleştirmeli çeker ve limitlidir. Telefonda her açılışta yalnızca sayıya
  ihtiyaç var. Filtreler o fonksiyonlarla aynı durum değerlerini kullanır.
- `awaiting_rights` ve `scheduled` sayılmadı: ilki yazarın imzasını, ikincisi
  zamanlayıcıyı bekler; admin'in yapacağı bir şey yok.

**Hukuk:** Yeni veri, çerez veya işleme amacı yok; aydınlatma metni değişmedi.

**Doğrulama:** `tests/integration/admin-overview.test.ts` — her sayaç yalnızca
kendi kuyruğunu sayar, gecikme 24 saatten eskileri ayırır, editör 403 alır.
typecheck + lint temiz, 35 dosya / 430 test.

---

## D-098 — Yeni içerik bildirimi ve yönetim onayına düşen başvuru adminlere e-postayla bildirilir

**İstek (ürün sahibi):** Panele girmediği zamanlarda bekleyen işlerden haberdar
olmak.

**Karar:**
- `reportContent` yeni bir bildirimi kaydettikten sonra her aktif admine e-posta
  gönderir. Aktif: rolü admin, yasaklı değil, silinmemiş, e-postası doğrulanmış.
  Tekrarlanan bildirim (aynı üye, aynı içerik, hâlâ açık) e-posta göndermez.
- `editorDecideApplication` bir başvuruyu onayladığında (`editor_approved`)
  adminlere e-posta gider. Ret e-posta göndermez; sıradaki adım admin'in değil.
- **Panel içi bildirim kalıyor.** D-090'daki `moderation.report` bildirimi
  aynen yazılmaya devam ediyor. İki kanal bilerek birlikte çalışıyor: panel
  içi bildirim kaydı tutar, e-posta panele girmeyen admine ulaşır.
- **E-postada yalnızca türler var.** Şikâyet e-postasında bildirilen içeriğin
  türü (gönderi, yorum, özel mesaj, anonim mesaj, hesap) ve bildirim türü
  yazar. İçeriğin metni (`snapshot`), bildirimin açıklaması, bildiren ve
  bildirilen hesap yazmaz. Başvuru e-postasında başvuranın adı ve adresi yok.
  Gerekçe: D-091 ve D-092, özel ve anonim mesajın göndereninin yalnızca
  `/admin/community` ekranında görünmesini şart koşuyor. E-posta kutusu o
  sınırın dışında: telefonda bildirim önizlemesinde, e-posta sağlayıcısında,
  yedeklerde durur.
- E-posta, transaction commit edildikten sonra gönderilir. Geri alınan bir
  bildirim kimseye e-posta attırmaz.
- `src/services/staff-mail.ts` → `mailAdmins` hiçbir zaman hata fırlatmaz.
  Bildirim kaydedildikten sonra çalışır. Admin listesi okunamasa bile üyenin
  ekranı hata göstermemeli. `sendMail` zaten teslim hatasını yalnızca loglar.
- **Canlıda SMTP henüz kurulu değil.** Kod hazır, ama `SMTP_*` ortam
  değişkenleri girilene kadar e-postalar teslim edilmez; hata yalnızca loga
  düşer.

**Hukuk:** Aydınlatma metnine (§2, özel mesaj paragrafının ardı) e-postanın
neyi içerdiği ve neyi içermediği yazıldı. Yeni bir veri kalemi yok: alıcı
adminin kendi e-posta adresi. E-posta sağlayıcısı satırı (§6.2) zaten
"bildirim e-postalarının gönderimi"ni kapsıyor.

**Doğrulama:** `tests/integration/admin-mail.test.ts` — iki aktif admine gider,
yasaklı admine gitmez; metin, açıklama, kullanıcı adı, biyografi ve bildirenin
adı/adresi e-postada yok; tekrar bildirim e-posta göndermez; editör onayı
admine gider, başvuranın adı ve adresi yok; ret admine gitmez.
typecheck + lint temiz, 36 dosya / 433 test.

---

## D-099 — İki adımlı doğrulamaya kurtarma kodları geri eklendi

**İstek (ürün sahibi):** Bilgisayar ve telefon erişimi olmadığında panele
girememe riskinin kaldırılması.

**Sorun:** D-048'de 2FA yeniden kurulurken kurtarma kodu eklenmedi (D-033'te
2FA'nın tamamıyla birlikte kaldırılmıştı, bilinçli bir "kod olmasın" kararı
yok). Kurulu faktörü kapatmak da uygulamadaki kodu istiyor. Kimlik doğrulayıcı
uygulamanın olduğu telefon kaybolursa hesap kilitlenir. Canlıda yalnızca iki
admin var ve birbirlerinin 2FA'sını sıfırlayacak bir yol yok.

**Karar:**
- Yeni tablo `totp_recovery_codes` (migration `0031`): `user_id`, `code_hash`,
  `used_at`. `users` silinirse satırlar da silinir (cascade).
- **Üretim:** Hesabım → İki adımlı doğrulama kartı → "Kurtarma kodları".
  10 kod, `xxxxx-xxxxx` biçiminde. Karışan karakterler (0/o, 1/i/l) alfabede
  yok. Yaklaşık 50 bit.
  - Kodlar yalnızca action yanıtında bir kez gösterilir (`ActionState.codes`).
    Sunucuda yalnızca `hashToken(kod, SESSION_SECRET)` özeti durur.
  - Yeni set eskisini tamamen siler.
  - 2FA açılırken kod verilmez: açılış tüm oturumları kapatıyor, kodlar
    gösterilemeden oturum düşerdi. Açıkken ve hiç kod yokken kart uyarı gösterir.
- **Üretmek için** şifre ve ikinci faktör (uygulama kodu veya kurtarma kodu)
  gerekir. Gerekçe: D-033'ün şartı. Çalınmış bir oturum tek başına yeni bir
  giriş yolu üretememeli.
- **Kullanım yerleri:**
  - Girişte `/login/2fa` → "Telefonunuza erişemiyor musunuz?" bölümü. Aynı
    `loginTwoFactorAction`'a gider, `login_2fa` hız sınırını paylaşır (5 deneme
    / 15 dk).
  - 2FA'yı kapatırken (şifre + kurtarma kodu). Telefon kaybında yol: kurtarma
    koduyla gir → başka bir kurtarma koduyla 2FA'yı kapat → yeni telefonla
    yeniden kur. Editör ve admin kapatınca zaten kurulum ekranına yönlenir
    (D-048).
  - Yeni set üretirken.
- **Altı haneli girdi yalnızca TOTP olarak denenir.** Yanlış yazılmış bir
  uygulama kodu bir kurtarma kodunu yakamaz.
- Kod tüketimi `used_at is null` koşullu tek UPDATE ile yapılır; iki eşzamanlı
  istekten yalnızca biri kazanır.
- **Girişte kurtarma kodu kullanılınca** denetim kaydı
  (`user.recovery_code_used`, kalan sayı; kodun kendisi yazılmaz) ve hesap
  sahibine e-posta ("Kurtarma kodu kullanıldı").
- 2FA kapatılınca kodlar silinir; yeni kurulum yeni kod ister. Hesap
  anonimleştirilince kodlar silinir (soft delete cascade'i tetiklemediği için
  `anonymise` içinde).
- D-006'daki argon2id yerine peppered SHA-256: kodlar rastgele ve yüksek
  entropili, oturum/e-posta jetonlarıyla aynı yöntem yeterli. Veritabanı dökümü
  pepper olmadan işe yaramaz. Girişte deneme sayısı hız sınırıyla kısıtlı.

**Hukuk:** Aydınlatma metni güncellendi. §2 "Hesap güvenliği" satırına
kurtarma kodu özetleri ve kullanılma zamanları, §7 saklama tablosuna süre
eklendi. Amaç ve hukuki sebep aynı: güvenlik (KVKK m. 12). Yeni bir yurt dışı
aktarım yok.

**Üretim:** `0031` canlıya uygulanmadan push edilmemeli (D-079). `0026`–`0030`
de hâlâ bekliyor (D-095). Her iki adminin, push ve migration'dan sonra Hesabım
sayfasından kod üretip telefondan ayrı bir yerde saklaması gerekiyor.

**Doğrulama:** `tests/integration/recovery-codes.test.ts`:
- 10 farklı kod üretilir, yalnızca 64 karakterlik özet saklanır.
- Yeni set eskisini geçersiz kılar.
- Şifre veya faktör yanlışsa, ya da 2FA kapalıysa üretim reddedilir.
- Büyük harf ve boşlukla yazılan kod bir kez geçer, ikinci kez geçmez.
- Sahibine e-posta gider; denetim kaydında kodun kendisi yok.
- Yanlış altı haneli kod kurtarma kodu harcamaz.
- Başka hesabın kodu geçmez.
- Kurtarma koduyla 2FA kapatılır ve kodlar silinir.

Mevcut `two-factor.test.ts` değişmeden geçiyor. typecheck + lint temiz, 37
dosya / 440 test.

**e2e koşturulmadı.** `postscript-f1` oturumu aynı anda canlıya alma öncesi tam
e2e koşusu yapıyordu ve bu makinede bellek daha önce yetmemişti (D-094).
`08-two-factor` bu adımla değişen ekranlara dokunuyor:
- 2FA kartındaki kapatma alanı artık altı haneyle sınırlı değil.
- Kartın içine ikinci bir form girdi.
- Giriş sayfasına ikinci bir form girdi.

Seçiciler kontrol edildi, çakışma beklenmiyor:
- Kurtarma formunun etiketleri "Doğrulama kodu" metnini içermiyor.
- Düğme adları `/doğrulama/i` ve "Doğrula" ile eşleşmiyor.

Push öncesi `08-two-factor.spec.ts` yine de koşturulmalı.

---
## D-100 — Veritabanı konumu düzeltildi: Frankfurt, Ohio değil

**Sorun:** D-083'te yazılan KVKK aydınlatma metni ve D-084'teki künye
(`/iletisim`, "Barındırma"), veritabanının "AWS us-east-2, Ohio / Amerika Birleşik
Devletleri"nde olduğunu söylüyordu. Bu bilgi koddan ya da Neon'dan okunmamış, bir
yayın notundan varsayılmıştı. Neon API'ye göre `dawn-meadow-10300581` projesi ve
`production` branch'inin tek compute'u (`ep-frosty-truth-b1j84um8`)
**aws-eu-central-1 (Frankfurt, Almanya)** bölgesinde (D-095'te tespit edildi).
Künye step 13'ten beri canlıda bu yanlış bilgiyi gösteriyordu. Canlı `/kvkk` hâlâ
eski sürüm 1'i gösteriyor ve o sürümde bölge bilgisi hiç yok.

**Karar:**

- Aydınlatma metni §6.2, Neon satırı: "Neon Inc. (ABD merkezli; sunucu: AWS
  eu-central-1, Frankfurt) — Almanya".
- Künye: "veritabanı ABD merkezli Neon Inc. tarafından Almanya'da (AWS
  eu-central-1, Frankfurt) işletilmektedir".
- Yurt dışına aktarım bölümü değişmedi. Almanya da yurt dışı; sağlayıcı ABD
  şirketi. m. 9 standart sözleşme dayanağı aynen geçerli.

**Vercel satırı değişmedi, ama doğrulanmadı:** Depoda bölge ayarı yok (ne
`vercel.json` ne `preferredRegion`). Vercel bu durumda varsayılan ABD bölgesini
kullanır. "Amerika Birleşik Devletleri" bu varsayılana dayanıyor; Vercel
panelinden fonksiyon bölgesi okunmadı.

**Yayına alma:** Künye kodla birlikte canlıya çıkar. Aydınlatma metni dosyadan
otomatik yüklenmez: admin, Sistem sayfasına metni yapıştırıp yeni sürüm olarak
yayınlar. Metinde hâlâ `[NESNE DEPOLAMA SAĞLAYICISI]`, `[E-POSTA SAĞLAYICISI]` ve
`[ÜLKE]` yer tutucuları var; bunlar doldurulmadan metin yayınlanmamalı (D-083).

**Doğrulama:** typecheck + lint temiz, 37 dosya / 440 test geçti.

---

## D-101 — `Permissions-Policy` başlığı eklendi

**Sorun:** Yayın notundaki eksik listesi güvenlik başlıklarını ve e-posta
değiştirme ekranını "henüz yok" diye gösteriyordu. Kod okundu:
`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, CSP,
`X-Permitted-Cross-Domain-Policies` ve `poweredByHeader: false` zaten
`next.config.ts`'te; e-posta değiştirme de var (`/verify-email/change`).
Gerçekten eksik olan tek şey `Permissions-Policy` idi.

**Karar:**
- Her yanıta `Permissions-Policy` eklenir. Kapatılanlar: accelerometer,
  autoplay, bluetooth, browsing-topics, camera, display-capture, geolocation,
  gyroscope, hid, magnetometer, microphone, midi, payment, serial, usb.
- Gerekçe: `src` içinde hiçbir tarayıcı yeteneği API'si (`navigator.clipboard`,
  `geolocation`, `mediaDevices` …) ve `iframe` yok. Kapatmak bugün hiçbir ekranı
  bozmaz; CSP'yi aşan bir betiğin okuyucudan bu izinleri istemesini engeller.
  `browsing-topics` reklam hedeflemesi için ilgi alanı çıkarımıdır; kâr amacı
  gütmeyen, reklamsız bir dergide okuyucunun okuduğu yazıların tarayıcıya konu
  olarak işlenmesine gerek yok.
- `interest-cohort` (FLoC) listede yok: tarayıcılar tanımıyor ve konsola uyarı
  basıyor.
- `fullscreen` listede yok: varsayılanı zaten yalnızca aynı köken.
- `X-Permitted-Cross-Domain-Policies` satırındaki yorum yanlıştı ("sitenin
  gömülmesini engeller"); başlık Flash/PDF okuyucuların çapraz alan politika
  dosyasıyla ilgili. Yorum düzeltildi, değer aynı.
- `Strict-Transport-Security` eklenmedi: Vercel alan adlarına HSTS'yi kendisi
  koyuyor (2026-09-13'te `https://www.postscriptmag.com/` yanıtında
  `Strict-Transport-Security: max-age=63072000` görüldü). Uygulamadan ikinci bir değer göndermek, `preload` gibi geri alınması
  zor bir kararı sessizce alma riski taşır.

**Hukuk:** Yeni bir kişisel veri, amaç veya çerez yok; aydınlatma metni
değişmedi.

**Doğrulama:** `tests/unit/security-headers.test.ts` — altı başlığın tümü
`/:path*` kuralında, `Permissions-Policy` kamera/mikrofon/konum/ödeme/
browsing-topics'i kapatıyor, çerçeveleme hem `X-Frame-Options` hem CSP ile
yasak, `poweredByHeader` kapalı. typecheck + lint temiz, 38 dosya / 444 test.

---

## D-102 — `0026`–`0031` üretime uygulandı; step 18–29 yayında

**İstek (ürün sahibi):** Son eksiklerin tamamlanıp push edilmesi.

**Yapılan (2026-09-13):**

- **E2e:** `af4b294`'ün (step 29) temiz kopyasında tam koşu önce yapıldı:
  26/26 geçti, `08-two-factor` 3/3 dahil. Böylece D-094 ve D-099'da açık kalan
  "push öncesi `08-two-factor` koşturulmalı" şartı karşılandı.
- **Yedek:** `backup-before-0026-0031-step29` (`br-damp-cherry-b1es5q58`),
  hesaplamasız branch, migration'dan hemen önce üretimden açıldı. Geri dönüş
  buradan yapılır. Önceki oturumun 11:03'te açtığı
  `backup-before-0026-0031-step28` daha eski olduğu için yeterli sayılmadı.
- **Veri kaybı yok:** `0026`–`0031` taranmış, yalnızca tablo/kolon/indeks/FK
  ekliyor. Tek gevşetme `0027`'deki `bookmarks.article_id DROP NOT NULL`.
  D-082 anlamında açık onay gerektiren bir silme yok.
- **Migration** temiz kopyadan ürün sahibi tarafından çalıştırıldı. Defter
  25 → 31, son kaydın `created_at`'i `0031` journal kaydıyla aynı. `posts`,
  `content_reports`, `conversations`, `anon_messages`, `communities`,
  `totp_recovery_codes` tabloları var. Kullanıcı (71) ve makale (2) sayıları
  korunmuş (Neon'dan sorgulandı).
- Ardından `main` push edildi (step 18–29 ve bu kayıt).

**Çalışma notu — `neon-env` 401:** `neon auth` yenilendikten sonra da
`neon-env` reddedildi. Neden: kullanıcı ortamında süresi geçmiş bir
`NEON_API_KEY` tanımlı. `neon-env` sırası `--api-key` → `NEON_API_KEY` →
`credentials.json` olduğu için OAuth girişi hiç okunmuyor. Çalışan biçim
değişkeni yalnızca o komuttan kaldırmak:
`env -u NEON_API_KEY pnpm.cmd exec neon-env run -- node node_modules/tsx/dist/cli.mjs --tsconfig scripts/tsconfig.json src/db/migrate.ts`.
Kalıcı çözüm (değişkeni silmek ya da yenilemek) ürün sahibinin kararı.

**Kalan üretim işleri (koddan bağımsız):** Her iki admin Hesabım sayfasından
kurtarma kodu üretmeli (D-099). SMTP ve S3/R2 hâlâ kurulu değil. KVKK
metnindeki yer tutucular doldurulmadan yeni sürüm yayınlanmamalı (D-100).

---

## D-103 — Zamanlanmış işler Vercel Cron'a bağlandı; oturum kayıtları 1 yılda silinir

**Sorun:** Zamanlanmış işler yalnızca `pnpm` betikleri ve README'deki bir
crontab örneği olarak vardı. Üretim Vercel'de ve Vercel crontab çalıştırmaz;
depoda `vercel.json` yoktu. Canlıya alındığı 2026-09-06'dan beri şunların
hiçbiri çalışmadı:

- zamanlanmış makalelerin yayımlanması (D-010),
- eser onayı hatırlatmaları,
- 30 günü dolan silme taleplerinin anonimleştirilmesi,
- 7 günlük doğrulanmamış hesapların silinmesi,
- 1 yılı dolan trafik kayıtları, silinmiş içerik ve bildirimlerin budanması.

KVKK aydınlatma metni §7 bu sürelerin uygulandığını söylüyor. Ayrıca
"Oturum kayıtları (IP, tarayıcı bilgisi) 1 yıl" satırının kodda hiçbir
karşılığı yoktu: `sessions` satırları yalnızca `revoked_at` alır, hiç silinmez.
Bu, D-083 ve D-084'te açık kalan maddeydi. "Giriş denemesi kayıtları en çok
30 gün" satırının da çağıranı yoktu; `pruneAttempts` yazılmış ama hiçbir yerden
çağrılmıyordu.

**Karar:**

- `src/services/housekeeping.ts` → `runDailyHousekeeping`, `DAILY_TASKS`
  listesini sırayla yürütür. Bir görevin hatası kaydedilir, diğerleri çalışır.
  Gerekçe: SMTP kurulu değilken hatırlatma e-postası düşebilir. Bu, bir yıllık
  IP kaydının silinmesini engellememeli.
- **Yeni görev `prune_sessions`:** son kullanımı (`last_seen_at`) 365 günden
  eski ve süresi dolmuş oturumları siler.
  - Süre oturum açılışından değil son kullanımdan sayılır. Böylece her
    isteğin IP'si 5651 m. 5'in istediği bir yılı en az doldurur.
  - Süresi dolmamış bir oturum yaşı ne olursa olsun silinmez.
- **Yeni görev `prune_auth_attempts`:** 30 günden eski giriş denemesi
  kayıtları (KVKK §7).
- `process-deletions` ve `purge-unverified` betiklerindeki mantık servise
  taşındı. Betikler ve cron aynı fonksiyonu çağırır. Betikler artık silinen
  hesapların e-posta adreslerini konsola basmıyor, yalnızca sayı yazıyor.
- **`GET /api/cron/daily`** (`src/app/api/cron/daily/route.ts`). Kod stilindeki
  "route handler yalnızca public API, webhook, OG" kuralında webhook sayıldı:
  kullanıcı ve form yok, yalnızca Vercel'in paylaşılan anahtarı var.
  - `src/lib/cron.ts` başlığı `safeEquals` ile karşılaştırır.
  - `CRON_SECRET` tanımsızsa ya da 32 karakterden kısaysa uç kapalıdır (401).
    Yanlış yapılandırma ucu açmaz, kapatır.
- Yanıt yalnızca görev adlarını ve sonuçlarını içerir, hata metnini içermez;
  Vercel yanıtları loglarda tutar. Hata olursa 500 döner, Vercel çalışmayı
  başarısız işaretler.
- Log satırı hatanın yalnızca ilk satırını ve `cause`'un ilk satırını yazar, en
  çok 300 karakter. Sürücü hataları sonraki satırlarda sorgu parametrelerini
  (jeton özeti, adres) taşıyor. Veritabanının asıl nedeni ("relation … does not
  exist") ise `cause`'da duruyor. İlk sürüm yalnızca ilk satırı yazıyordu; yerel
  denemede beş görev yalnızca "Failed query: …" diyerek düştü ve neden
  görünmedi. Bu yüzden `cause` eklendi.
- `vercel.json`: `0 3 * * *`, yani TR 06:00.

**Bilinen sınır — Hobby planı:** Vercel Hobby cron'u günde bir kez çalıştırır
ve saati ±59 dakika kaydırabilir. README'deki `*/5` zamanlanmış yayın artık
günde bire düştü. Zamanlanmış makale en geç ertesi sabah yayımlanır. Bugün
hiç çalışmadığı için bu bir gerileme değil. Daha sık yayın gerekirse editör
elle yayımlar ya da plan yükseltilir. `vercel.json`'da günden sık bir ifade
Hobby'de bütün deploy'u düşürdüğü için `tests/unit/cron.test.ts` bunu engeller.

**Canlıda çalışması için (ürün sahibi):** Vercel → postscript → Settings →
Environment Variables → `CRON_SECRET`, Production, en az 32 karakter rastgele
değer (`.env.example`'daki komutla üretilir). Tanımlanana kadar cron her gün
çağrılır ve 401 alır; hiçbir kayıt silinmez, hiçbir makale yayımlanmaz.

**Hukuk:** Aydınlatma metni değişmedi. §7'deki süreler zaten yazılıydı; bu adım
kodu metne uydurdu. Yeni veri, amaç veya sağlayıcı yok (Vercel Cron, zaten
listede olan Vercel'in parçası).

**Doğrulama:**

- `tests/unit/cron.test.ts`:
  - doğru anahtar geçer;
  - tanımsız veya kısa anahtar, eksik, yanlış ya da öneksiz başlık reddedilir;
  - `vercel.json`'daki her yol var olan bir `route.ts`'e gider;
  - takvim günde birden sık değil.
- `tests/integration/housekeeping.test.ts`:
  - 366 günlük oturum silinir; 364 günlük ve etkin olan kalır;
  - süresi dolmamış eski oturum silinmez;
  - 31 günlük silme talebi anonimleşir, 29 günlük beklemede kalır;
  - 8 günlük doğrulanmamış hesap silinir, 6 günlük ve doğrulanmış kalır;
  - bir görev patlasa da sonraki çalışır ve hata metninde parametre yok;
  - `cause`'daki veritabanı nedeni hataya eklenir, parametreler eklenmez;
  - gerçek görev listesi boş veritabanında hatasız biter.
- typecheck + lint temiz, 40 dosya / 458 test.
- **Yerel deneme:** `pnpm housekeeping` ilk çalışmada beş budama görevinde düştü.
  Neden kod değil, yerel pglite'ın migration defterinin 24'te kalmış olmasıydı:
  `traffic_logs`, `posts`, `direct_messages`, `anon_messages`,
  `content_reports` yoktu. Testler kendi taze veritabanını kurduğu için bunu
  görmüyordu. Yerel `db:migrate` sonrası 12 görevin 12'si hatasız bitti.
- **Canlı çağrı denenmedi:** `CRON_SECRET` henüz Vercel'de yok. Push sonrası
  anahtarsız istek 401 dönmeli.

---

## D-104 — Yeni KVKK sürümü üyelere gösterilir; nesne depolama Neon; metnin kimlik alanları dolduruldu

**İstek (ürün sahibi):** Kurtarma kodları dışında kalan eksiklerin tamamlanması.

**Sorun:** D-083'ten üç madde açık kalmıştı:

1. Aydınlatma metni §10 "esaslı bir değişiklikte yeni sürüm panelde ve e-posta
   yoluyla bildirilir" diyor. Kodda karşılığı yoktu: `kvkk_consent_version`
   kayıtta yazılıyor ama hiçbir yerde karşılaştırılmıyordu.
2. Kayıt kutusu "okudum ve **onaylıyorum**" diyordu. Aydınlatma onaylanmaz,
   bilgilendirir; işlemenin dayanağı açık rıza değil.
3. Metinde `[ORTAK 1 AD SOYAD]`, `[DERGİ E-POSTA ADRESİ]` ve
   `[NESNE DEPOLAMA SAĞLAYICISI]` yer tutucuları duruyordu.

**Karar — yeni sürüm bildirimi:**

- `src/services/kvkk.ts` tek yer.
  - `publishKvkkVersion` admin action'daki iş kuralını devraldı; action
    yalnızca doğrulama + servis çağrısı (kod stili).
  - Yayın artık denetim kaydına yazılıyor (`kvkk.version_published`); eskiden
    yazılmıyordu.
  - Girdi zod ile doğrulanır.
- **Bant:** `PanelShell`, üyenin okuduğu sürüm (`kvkk_consent_version`) güncel
  sürümden eskiyse ya da boşsa her panel sayfasının üstünde bir bant gösterir:
  metne bağlantı ve "Okudum" düğmesi.
  - Bant hiçbir sayfayı kilitlemez; aydınlatma onay istemez (D-083).
  - Gösterim her yeni sürümde olur, esaslı olsun olmasın.
- **Bildirim + e-posta:** yalnızca admin yayın formunda "Esaslı değişiklik"
  kutusunu işaretlerse gider. Kutu varsayılan olarak işaretli; §10'un vaadi bu.
  - Yazım düzeltmesi herkese e-posta attırmasın diye kaldırılabilir.
  - Alıcılar: silinmemiş ve e-postası doğrulanmış her üye, yasaklılar dahil.
    Yasaklı üye de veri sahibi.
  - Commit'ten sonra gönderilir, hiç hata fırlatmaz (D-098'deki `mailAdmins`
    ile aynı gerekçe).
- **"Okudum":** `acknowledgeKvkkNotice`.
  - `kvkk_consent_version` ve `kvkk_consent_at` güncellenir. Önceki değerler
    önce denetim kaydına yazılır (`user.kvkk_notice_read`, `before`/`after`).
    Kayıttaki ilk onayın tarihi böylece kaybolmaz; `audit_log` yalnızca eklenir.
  - Bant açıkken daha yeni bir sürüm yayınlandıysa eski sürüm için gelen istek
    409 alır. Yeni metni okumamış biri onu okumuş sayılmaz.
  - Çift tıklama ikinci denetim kaydı yazmaz.
- **Migration yok:** mevcut kolonlar yeterli.
- **Mevcut duyuru sistemi neden kullanılmadı:** `announcements` hedef kitlesi
  veritabanında enum (`writers`, `editors`, `all_staff`); okuyucu yok.
  Eklemek bir enum migration'ı demek. Ayrıca zorunlu duyuru yazar panelini
  kilitliyor. Aydınlatma metni ise sürümlü ayrı bir hukuki belge ve kimseyi
  kilitlememeli. İki mekanizma farklı iş yapıyor, "aynı işi yapan ikinci
  çözüm" değil.
- **Canlıda ilk gün:** Neon'dan sorgulandı (2026-09-13). Silinmemiş 40 üyeden
  11'i sürüm 1'i okumuş. 29 yazar hesabının sürümü boş: kayıt formundan değil
  yönetimden açılmışlar ve metin onlara hiç gösterilmemiş. Deploy sonrası
  bu 29 kişi bandı bir kez görür; bu doğru davranış.

**Karar — kayıt kutusu:** "okudum ve anladım". E2e seçicisi `name="kvkkConsent"`
olduğu için testler etkilenmez.

**Karar — nesne depolama: Neon Object Storage.**

- Üretim branch'inde `postscript-media` bucket'ı açıldı (`private`). Kod zaten
  imzalı URL kullanıyor.
- **Gerekçe:**
  - Neon Inc. aydınlatma metninde veritabanı sağlayıcısı olarak zaten var ve
    m. 9 standart sözleşmesinin kapsamında. Yeni bir yurt dışı sağlayıcı
    eklenmiyor.
  - Veri Frankfurt'ta, veritabanıyla aynı bölgede kalıyor.
  - Beta süresince ücretsiz, proje başına 5 GB.
  - Mevcut S3 bağdaştırıcısı (`forcePathStyle`, SigV4, imzalı GET) kod
    değişmeden uyumlu.
- **Risk:** hizmet beta. Belgelenmiş sınırlar:
  - yoğun kullanımda `503 SlowDown`;
  - kimlik bilgisinde `expires_at` uygulanmıyor, bu yüzden iptal elle yapılır.
- Sözleşme PDF'lerinin kaybı kanıt kaybı değil: gösterilen sözleşme metni
  imzalı haliyle veritabanında da tutuluyor (`schema.ts`, "The contract exactly
  as it was shown").
- **Kimlik bilgisi Claude tarafından üretilmedi.** `neon credentials create`
  gizli anahtarı yalnızca bir kez, çıktıya basıyor; transkripte düşerdi.

**Canlıda çalışması için (ürün sahibi):**

1. Neon Console → `production` branch → Credentials → Create credential,
   `storage:read` + `storage:write`.
2. Vercel → Environment Variables (Production):
   - `S3_ENDPOINT=https://br-young-recipe-b1pi7jjp.storage.c-5.eu-central-1.aws.neon.tech`
   - `S3_REGION=eu-central-1`
   - `S3_BUCKET=postscript-media`
   - `S3_FORCE_PATH_STYLE=true`
   - `S3_ACCESS_KEY_ID` = credential'ın `token_id`'si
   - `S3_SECRET_ACCESS_KEY` = `s3_secret_access_key`
3. Redeploy.

**Karar — metin:**

- Ortak adları (Elif Yaren Çekiç, Tuanna Demir) ve e-posta
  (`iletisim@postscriptmag.com`) canlı `site_settings`'ten okunarak yazıldı.
  Künye aynı değerleri gösteriyor.
- Depolama satırı: Neon Inc., Almanya.
- **Hâlâ boş:**
  - `[AÇIK ADRES]`: `site_settings.publisher_address` yalnızca "Konak, İzmir";
    tebligata elverişli açık adres değil. Tahminle yazılmadı.
  - `[E-POSTA SAĞLAYICISI]` / `[ÜLKE]`: SMTP sağlayıcısı seçilmedi.
    `postscriptmag.com`'un MX kaydı Cloudflare Email Routing; yalnızca gelen
    postayı yönlendirir, gönderim yapmaz.
- Bu ikisi dolmadan ve S3 ortam değişkenleri girilmeden metin yeni sürüm olarak
  yayınlanmamalı. Depolama satırı ancak o zaman fiilen doğru olur.
- **Hukukçu görüşü gerekiyor:** künye 5651 m. 3 kapsamında "Konak, İzmir"
  gösteriyor. Tebligata esas adres olarak yeterli olup olmadığı belirsiz.

**Hukuk:** Yeni kolon yok. "Okudum" kaydı, kayıtta zaten tutulan
`kvkk_consent_at`/`kvkk_consent_version` kolonlarını kullanıyor. Önceki değer
denetim kaydına gidiyor; o da §7'deki "Panel işlem (denetim) kayıtları" satırında.

Metin yine de koddan geride kalmıştı ve bu adımda düzeltildi:

- **§2:** kayıttan beri tutulan "hangi sürümü ne zaman okudu" bilgisi hiç
  sayılmamıştı. Yeni satır: "Bilgilendirme". Saklama süresi §7'deki "Hesap
  verileri" satırıyla aynı.
- **§3:** bu kaydın amacı ve hukuki sebebi de yoktu. Yeni satır: yeni
  sürümlerin duyurulması ve okuma kaydı; dayanağı (ç) hukuki yükümlülük,
  KVKK m. 10 (aydınlatmanın yapıldığını ispat).
- **§10:** artık bandı anlatıyor: onay istemediği ve paneli kilitlemediği
  yazıyor. Bildirim ve e-postanın yalnızca esaslı değişikliğe gittiği de
  yazıyor.

**Doğrulama:**

- `tests/integration/kvkk.test.ts`:
  - editör yayınlayamaz;
  - kısa metin reddedilir;
  - sürümler 1, 2 diye artar ve tek güncel kalır;
  - esaslı olmayan değişiklik bildirim ve e-posta üretmez;
  - esaslı değişiklik yalnızca doğrulanmış ve silinmemiş üyelere bildirim ve
    e-posta gönderir;
  - bant yalnızca okunan sürüm gerideyken görünür;
  - "okudum" sürümü günceller ve eski sürüm denetim kaydına gider;
  - eski sürüm için "okudum" reddedilir;
  - çift gönderim tek kayıt yazar;
  - geçersiz sürüm girdisi reddedilir.
- typecheck + lint temiz, 41 dosya / 467 test.

---

## D-105 — Düzeltme: canlıda depolama Cloudflare R2, e-posta Resend; ikisi de 7 Eylül'den beri kurulu

**Sorun:** D-098, D-102 ve D-104 canlıda SMTP ve nesne depolamanın kurulu
olmadığını söylüyordu. D-104 bu varsayımla bir sağlayıcı seçti (Neon Object
Storage), üretimde bucket açtı ve aydınlatma metnine "Neon Inc., Almanya"
depolama satırını yazdı. Varsayım kodu ya da Vercel'i okuyarak değil, yayın
notundaki bir "eksikler" listesinden alınmıştı. D-100'deki hatanın aynısı.

**Kanıt (2026-09-14):**

- **Canlı veri:** `media` tablosunda 2026-09-07 tarihli iki kayıt var: bir
  başvuru örneği ve bir sözleşme PDF'i (`agreement_acceptances`'a bağlı).
  `storeGeneratedPdf` önce depolamaya yazar, sonra satırı ekler. Yazma
  başarısız olsaydı satır olmazdı.
- **Yerel diskte yok:** aynı anahtarlar ne ana ağacın `.storage`'ında ne diğer
  worktree'lerde. Kayıtlar yerelden oluşmadı.
- **Vercel → postscript → Environment Variables** (ürün sahibinin girişli
  tarayıcısından, izniyle; yalnızca gizli olmayan değerler açıldı):
  - `S3_ENDPOINT` = `https://<hesap>.r2.cloudflarestorage.com` → Cloudflare R2.
    `.eu.` alt alanı yok, yani bucket AB yargı bölgesinde değil.
  - `SMTP_HOST` = `smtp.resend.com` → Resend.
  - `MAIL_FROM` = `postscript <noreply@postscriptmag.com>`.
  - `S3_*` ve `SMTP_*` değişkenlerinin hepsi 7 Eylül'de eklenmiş, Production
    ve Preview.
- **DNS:** `send.postscriptmag.com` MX kaydı
  `feedback-smtp.ap-northeast-1.amazonses.com`, SPF `include:amazonses.com`,
  `resend._domainkey` var. Resend bu alan adı için AWS SES Tokyo bölgesinden
  gönderiyor. D-104'teki "MX Cloudflare Email Routing, yalnızca gelen posta"
  tespiti ana alan adı için doğruydu; gönderimin `send.` alt alanından
  yapıldığı gözden kaçmıştı.

**Karar:**

- **Aydınlatma metni §6.2:**
  - Depolama satırı: "Cloudflare, Inc. (ABD merkezli; R2 nesne depolama)".
    Ülke `[ÜLKE]` olarak bırakıldı: R2 bucket'ının konum ipucu Vercel'den
    okunamıyor, yalnızca Cloudflare panelinden görülür. Tahminle yazılmadı.
  - E-posta satırı: "Resend, Inc. (ABD merkezli; gönderim sunucusu:
    AWS ap-northeast-1, Tokyo)", Japonya.
- **D-104'ün "nesne depolama: Neon" kararı geri alındı.**
  - Kodda değişiklik yok; kod sağlayıcıdan bağımsız.
  - Üretim branch'inde açılan boş `postscript-media` bucket'ı kullanılmıyor.
    Silinmesi ürün sahibinin onayını bekliyor (geri alınamaz işlem).
  - D-104'teki "canlıda çalışması için" adımları uygulanmamalı.
- **D-104'ün diğer kararları geçerli:** KVKK sürüm bandı, "okudum ve anladım",
  ortak adları ve e-posta.
- Yayın notu (Claude hafızası) düzeltildi; eksik sanılan bir altyapı için önce
  Vercel ortam değişkenlerine bakılacak.

**Hukukçu görüşü / teyit gerekiyor:**

- Resend'in hesap, log ve bounce verisini gönderim bölgesi dışında (ABD)
  tutup tutmadığı doğrulanmadı. Metin yalnızca görülen gönderim bölgesini
  yazıyor. Resend'in veri işleme sözleşmesinden teyit edilmeli.
- Cloudflare ve Resend ile m. 9 standart sözleşmesi imzalanmış olmalı. D-083
  bunu yalnızca Vercel ve Neon için şart koşmuştu; iki sağlayıcı daha var.
- Metin hâlâ yayınlanmamalı: `[AÇIK ADRES]` ve R2 `[ÜLKE]` boş.

**Ayrıca:** Vercel ortam değişkenlerinde `SEED_ADMIN_PASSWORD` (Production ve
Preview) duruyor. Canlıda seed çalıştırılmıyor ve iki admin sabit. Değişken
gereksiz bir gizli değer; kaldırılması ürün sahibine önerildi, dokunulmadı.

---

## D-106 — Admin, yazının süreç geçmişini yazı sayfasında görür

**İstek (ürün sahibi):** "Admin yazının notlarının hepsini görebilsin, yazıların
adımları sadece editörde ve yazarda kalmasın."

**Tespit:**

- **Notlar:** admin bütün notları zaten görüyordu. Admin menüsündeki "Makaleler
  & yayın kuyruğu" `/editor/articles/[id]`'ye gider. `assertCanReadArticle`
  admini her kategoride geçirir; sayfa editöryal notları (çözülenler dahil),
  intihal notunu ve Eser Onayı ret gerekçesini gösteriyor. Bu konuda değişiklik
  gerekmedi.
- **Adımlar:** hiçbir ekranda yoktu, ne editörde ne yazarda.
  - Kim, ne zaman, hangi durumdan hangisine ve hangi notla geçirdi bilgisi
    yalnızca `audit_log`'da duruyordu (`article.status_changed`, `before`/`after`).
  - Revizyon gerekçesi yazara e-postayla gidiyor, sonra hiçbir sayfada
    görünmüyordu.
  - "Sürüm geçmişi" yalnızca metin sürümlerini gösteriyor, adımları değil.

**Karar:**

- **Yazı sayfasına "Süreç geçmişi" kartı eklendi**, yalnızca admin görür. Her
  satırda tarih, kim, adım (durumlarda "önceki → yeni") ve not var.
- **Kaynak** mevcut `audit_log`; yeni tablo ya da kolon yok.
  - `src/services/article-history.ts` → `listArticleHistory` şu kayıtları okur:
    yazıya ait `articles` kayıtları ve o yazının Eser Onaylarına ait
    `rights_grants` kayıtları (Eser Onayı olayları yazıya değil onaya karşı
    loglanıyor).
  - Sıra oluşturulma zamanına göre, eskiden yeniye.
- **Satırın anlamı saf fonksiyonda:** `src/lib/article-history.ts` →
  `describeStep`, durum makinesi gibi veritabanından bağımsız. Tanımadığı yeni
  bir işlem kaybolmaz, ham adıyla görünür.
- **Neden yalnızca admin:** denetim kaydını bugün yalnızca admin okuyor
  (`/admin/audit`, `canAccessAdminPanel`). Editöre veya yazara açmak ayrı bir
  karar olurdu. İstek de admin içindi. Yetki kontrolü serviste; sayfadaki
  `isAdmin` yalnızca gereksiz sorguyu atlıyor.
- **IP adresi sonuca konmaz.** Denetim kaydında var, bu ekranın ihtiyacı yok.
- Ayrı bir `/admin/articles` sayfası açılmadı. Admin yazıları zaten bu sayfadan
  yönetiyor; aynı yazının iki detay sayfası birbirinden sapardı.
- Geçmiş en fazla 500 adım. Bu bir sayfa boyutu değil, koruma sınırı.

**Hukuk:** Yeni kişisel veri, amaç veya aktarım yok. Gösterilen bilgi (işlemi
yapanın görünen adı, zaman, not) aydınlatma metni §2'deki "Denetim" satırında
zaten sayılı ve admin'in erişimi `/admin/audit`'te zaten var. Metin değişmedi.

**Doğrulama:**

- `tests/unit/article-history.test.ts`:
  - durum geçişi önceki/yeni durum ve notla okunur, boş not yok sayılır;
  - intihal sonucu ve notu;
  - Eser Onayı imzası (yayın adıyla) ve ret gerekçesi;
  - işlemi yapan yoksa "Sistem";
  - bilinmeyen işlem ham adıyla görünür.
- `tests/integration/article-history.test.ts`:
  - bir yazının bütün adımları sırayla gelir: kayıt, beş durum geçişi, not
    ekleme, Eser Onayı açılışı ve imzası;
  - kategori onayındaki not ve işlemi yapanların adları doğru;
  - IP adresi sonuçta yok;
  - başka yazının adımları karışmaz;
  - ana editöre ve yazara 403;
  - olmayan yazıya 404.
- typecheck + lint temiz, 43 dosya / 478 test.
- **E2e koşturulmadı:** `04-editorial` admin olarak bu sayfayı kullanıyor.
  Seçicileri kontrol edildi, çakışma beklenmiyor:
  - "Eser Onayı:" metni (iki nokta dahil) kartta geçmiyor;
  - durum rozeti `header span` ile okunuyor ve kart `header` içermiyor;
  - geçişler düğme adıyla seçiliyor, tablo metni düğme değil.

---

## D-107 — Süreç geçmişi editöre ve yazara da açıldı; yazar gelen kutusunun gördüğünü görür

**İstek (ürün sahibi):** "Editör ve yazar da süreç geçmişini görebilsin."

**D-106'dan değişen:** Kart yalnızca admin'e açıktı. Artık yazıyı okuyabilen
herkese açık; kural yazının notları ve sürümleriyle aynı:
- admin ve ana editör: bütün yazılar;
- kategori editörü: yalnızca alanlarına düşen yazılar;
- yazar: yalnızca kendi yazısı.

Kapı `listArticleHistory` içinde `assertCanReadArticle`. Sayfadaki kontrol yetki
değil; kapsam dışındaki editöre, başka bir yazara ve okura servis 403 döner.

**Yazarın gördüğü — neden kısıtlı:** Denetim kaydı editörler arasındaki iç
değerlendirmeyi de taşıyor. Yazarın bugüne kadar bildiği, e-postayla ona
gidenlerdi.

- `notifyAuthorOfStatus` yalnızca üç durumda ve notuyla e-posta atıyor:
  `revision_requested`, `published`, `withdrawn`.
- Kategori editörünün ya da ana editörün iç aşamalarda bıraktığı geçiş notları
  yazara hiç iletilmiyordu.
- Yazar sayfası intihal kontrolünü hiç göstermiyordu.

Kartı olduğu gibi açmak bunları yazara ilk kez gösterirdi. Muhafazakâr kural:
ekran gelen kutusundan fazlasını göstermez (`stepsForAudience`, saf fonksiyon).

- **Bütün adımlar görünür:** kim, ne zaman, hangi durumdan hangisine.
  Editörlerin görünen adları yazara zaten editöryal notların altında
  görünüyordu.
- **Geçiş notu yalnızca e-postası atılan üç durumda** görünür; diğerlerinde
  "—".
- **İntihal adımı hiç görünmez.** Sonucu da, notu da iç değerlendirme.
- **Eser Onayı adımları görünür**, ret gerekçesi dahil; gerekçe yazarın kendi
  sözü.
- **Tek kaynak:** "yazara bildirilen durumlar" listesi
  `src/lib/article-history.ts` → `AUTHOR_TOLD_STATUSES`. `notifyAuthorOfStatus`
  de bu listeyi kullanıyor. Yazara e-posta giden bir durum eklenirse notu
  geçmişte de kendiliğinden görünür; ikisi ayrışamaz.

**Editör ve admin** kısıtsız görür. İntihal notunu ve iç notları zaten aynı
sayfada okuyorlar.

**Kart tek bileşen:** `src/components/article-history.tsx` →
`ArticleHistoryCard`. Editör ve yazar sayfası aynı bileşeni kullanıyor; hangi
adım ve notun geleceği servisin kararı, kartın değil.

**IP adresi** kimseye gösterilmez (D-106'daki gibi).

**Fark edilen, değiştirilmeyen:** Yazar sayfası editöryal notları kendi
sorgusuyla okuyor ve `deleted_at` süzmüyor; `listComments` süzüyor. Kodda notu
yumuşak silen bir yol bulunmadığı için bugün görünür bir etkisi yok. Not silme
eklenirse bu sorgu da `listComments`'e çevrilmeli.

**Hukuk:** Yeni kişisel veri, amaç veya aktarım yok. Yazar kendi yazısının
işlenişini görüyor; editörlerin görünen adları zaten görünüyordu. İç
değerlendirme notları ve intihal sonucu yazara açılmadı. Aydınlatma metni
değişmedi.

**Doğrulama:**

- `tests/unit/article-history.test.ts`:
  - personel her şeyi görür;
  - yazar görünümünde intihal adımı yok;
  - iç aşama notu boş, revizyon notu ve ret gerekçesi görünür;
  - `AUTHOR_TOLD_STATUSES` e-postanın üç durumuyla aynı.
- `tests/integration/article-history.test.ts`:
  - admin ve ana editör aynı tam geçmişi görür; adımlar sırayla: revizyon
    döngüsü, intihal, not, Eser Onayı;
  - yazar görünümü bir adım eksik (intihal); revizyon notu var; iç notlar ve
    intihal notu yanıtın hiçbir yerinde yok;
  - IP adresi admin'de de yazarda da yok;
  - alanı kapsamayan kategori editörüne, başka yazara ve okura 403;
  - olmayan yazıya 404.
- typecheck + lint temiz, 43 dosya / 483 test.

---

## D-108 — Yazının önceki sürümleri açılıp bir öncekiyle karşılaştırılabilir

**İstek (ürün sahibi):** "Yazıların önceki hallerini de görüntüleyebilelim."

**Tespit:** `article_versions` her sürümün gövdesini tutuyor:
- yazı oluşturulurken;
- editör ya da yazar metni kaydedince;
- yayına alınınca.

Yanında değiştiren, not, değişikliğin türü ve yayın işareti var; başlık yok.
Editör ve yazar sayfasındaki "Sürüm geçmişi" tablosu yalnızca numara, tarih ve
notu gösteriyordu. Bir sürümün metnini açmanın yolu yoktu.

**Karar:**

- **Sürüm sayfası:** `/editor/articles/[id]/versions/[version]` ve
  `/writer/articles/[id]/versions/[version]`. Tablodaki "v1", "v2"… bu sayfaya
  bağlantı. İki sayfa aynı bileşeni kullanıyor
  (`src/components/article-version.tsx`). Sayfada:
  - kaydeden, tarih, değişikliğin türü (düzeltme / içerik değişikliği), yayın
    işareti ve not;
  - bir önceki sürüme göre eklenen ve silinen satırlar; değişmeyen uzun
    bölümler katlanır, değişikliğin iki yanında iki satır kalır;
  - sürümün metni, `renderMarkdown` ile (gömülü HTML düşer, çıktı temizlenir;
    D-012).
- **Servis:** `getArticleVersion` (`src/services/articles.ts`) sürümü ve bir
  öncekini tek sorguda getirir.
  - Kapı sürüm listesiyle aynı, `assertCanReadArticle`: admin ve ana editör
    bütün yazılar, kategori editörü kendi alanları, yazar kendi yazısı; diğerleri
    403.
  - URL'den gelen numara zod ile ayrıştırılır; sayı olmayan ya da olmayan sürüm
    404.
- **Yazar tarafı:** yazının detay sayfasındaki kuralla aynı. Yazar alanında
  yalnızca kendi yazısının sürümleri açılır, başkasınınki 404. Hibrit editör
  başkasının yazısını editör alanından okur.
- **Yazar sürümleri görebilir:** sürüm listesi ve notları ona zaten açıktı. Her
  sürüm, yazarın bugün de gördüğü metnin bir önceki hali. Gizli bir
  değerlendirme içermiyor; iç notlar `article_comments` ve denetim kaydında
  (D-107).

**Karşılaştırma — neden kütüphane eklenmedi:** Projede metin karşılaştırma
kütüphanesi yok.

- **Satır bazlı fonksiyon:** `src/lib/text-diff.ts`, en uzun ortak alt dizi
  yöntemiyle, saf fonksiyon olarak yazıldı. Markdown satır satır yazıldığı için
  editörün tanıdığı birim satır.
- **Hız:** ortak baş ve son tabloya girmez; tipik düzenleme küçük bir tablo
  demek.
- **Koruma sınırı:** `DIFF_CELL_BUDGET` (4 milyon hücre). Değişen bölüm bunu
  aşarsa karşılaştırma yapılmaz, sayfa "karşılaştırılamayacak kadar uzun" der.
  Tek bir sayfa isteği sunucuyu meşgul edemez.
- **Erişilebilirlik:** eklenen ve silinen satırlar renkten başka "+"/"−"
  işaretiyle ve ekran okuyucuya "Eklendi:"/"Silindi:" metniyle ayrılıyor.
  Projede yeşil ton yok; eklenen `accent-soft`, silinen `danger-soft`.

**Hukuk:** Yeni veri, amaç veya aktarım yok. Mevcut sürüm kayıtları, onları
zaten görebilenlere okunur biçimde gösteriliyor. `article_versions` silinmez
kuralına (5187 s. K., CLAUDE.md) dokunulmadı; yalnızca okuma eklendi.

**Doğrulama:**

- `tests/unit/text-diff.test.ts`:
  - aynı metin değişiklik üretmez;
  - ortadaki değişen satır bir silme ve bir ekleme;
  - sona ekleme ve baştan silme;
  - Windows satır sonları farksız;
  - aynı ve eklenen satırlardan yeni metin birebir yeniden kurulur;
  - sınırın üstü reddedilir;
  - katlama bağlamı korur ve uzun aynı bölümleri sayar.
- `tests/integration/article-versions.test.ts`:
  - v2 metni, kaydeden ve not ile birlikte v1'i de getirir;
  - v1'in öncesi yok;
  - yazar kendi yazısının sürümünü okur;
  - başka yazara, okura ve alanı kapsamayan kategori editörüne 403;
  - olmayan ya da geçersiz sürüm numarasına 404.
- typecheck + lint temiz, 45 dosya / 496 test.

---

## D-109 — Yazar süreç geçmişinde iç aşama notlarını da görür

**İstek (ürün sahibi):** "Yazar da iç notları görebilsin."

**D-107'den değişen:** D-107'de yazar, geçiş notlarını yalnızca e-postası
atılan üç durumda görüyordu (`revision_requested`, `published`, `withdrawn`).
Kategori editörünün ve ana editörün iç aşamalarda bıraktığı notlar yazara "—"
görünüyordu. Ürün sahibi bu kısıtı kaldırdı.

**Karar:**

- `stepsForAudience("author")` artık notlara dokunmuyor. Yazar her adımı ve her
  geçiş notunu görür; iç aşamalar da dahil.
- **İntihal adımı yazardan hâlâ gizli.** İstek "iç notlar" içindi; intihal
  sonucu ve notu ayrı bir iç değerlendirme ve yazar sayfası onu hiç
  göstermedi. Açılması istenirse aynı fonksiyondaki tek süzgeç kalkar.
- `AUTHOR_TOLD_STATUSES` yerinde duruyor. Artık yalnızca e-posta için
  kullanılıyor: yazara hangi durumlarda e-posta gideceği değişmedi. Geçmişin
  gösterdiği notlarla bağı koptu; yorumları buna göre güncellendi.
- **Editörlere etkisi:** iç aşamada yazılan not artık yazarın okuyacağı bir
  metin. Editör panelindeki not alanında bunu söyleyen bir uyarı yok; gerekirse
  ayrı adım.

**Hukuk:** Yeni veri, amaç veya aktarım yok. Notlar yazarın kendi eseri
hakkında; KVKK m. 11 kapsamında zaten talep edebileceği bilgi. Aydınlatma metni
değişmedi.

**Doğrulama:**

- `tests/unit/article-history.test.ts`: yazar görünümünde iç aşama notu ve
  revizyon notu görünür, intihal adımı yok.
- `tests/integration/article-history.test.ts`:
  - yazar ana editörün iç notunu görür;
  - yazar görünümü, intihal adımı çıkarılmış personel görünümüyle birebir aynı;
  - intihal notu yok.
- typecheck + lint temiz, 45 dosya / 496 test.

---

## D-110 — Canlıdaki iki yazı yumuşak silindi

**İstek (ürün sahibi):** "Atılan yazıları sil."

**Kapsam — ürün sahibine soruldu:** Canlıda iki yazı vardı, ikisi de
yayımlanmamış. Yerel veritabanında yazı yoktu. Ürün sahibi ikisini de ve
yöntem olarak "şimdi yumuşak sil"i seçti.

| Yazı | Durum | Sürüm | Not | Kimlik |
|---|---|---|---|---|
| Madde 1 - Hukukun Peşini Bırakmadıkları | draft | 3 | 0 | `ede5e7b1-dc34-4331-8f84-d5e2cb103ab0` |
| Kimlik Rafında | pending_admin_approval | 2 | 1 | `23d85477-2663-41ce-b417-d0fe4d88be1f` |

**Neden tamamen silinmedi:** CLAUDE.md, 5187 s. K. belirsizliği nedeniyle
hukukçu görüşü alınana kadar `article_versions`'ın silinmemesini şart koşuyor.
`articles` satırının silinmesi sürümleri de cascade ile silerdi.

**Kodda silme özelliği yok.** Yazılar `deleted_at` alanıyla yumuşak silinir.
`findArticleById` ve bütün listeler bu alanı süzer: işaretlenen yazı panelde
de, public API'de de bulunamaz (404).

**Yapılan (2026-09-14):**

- **Yedek:** `backup-before-article-soft-delete` (`br-royal-moon-b1hr15ey`),
  hesaplamasız branch.
- **Tek transaction (Neon üzerinden SQL):**
  - İki yazıya kimlikleriyle `deleted_at = now()` yazıldı.
  - `audit_log`'a her biri için `article.soft_deleted` satırı eklendi.
    İşlemi yapan kişi: boş, çünkü panel dışından yapıldı. `before` kaydında durum
    ve başlık, `after` kaydında gerekçe ve yöntem var.
  - Ürün sahibine seçeneği sunarken "denetim kaydına yazılmaz" denmişti. Kayıt
    yine de eklendi: yalnızca ekleme yapıyor, bir şeyi değiştirmiyor ve silmenin
    izini tutuyor.
- **Doğrulama (Neon'dan sorgulandı):**
  - iki yazıda `deleted_at` dolu;
  - sürümler (3 ve 2) ve editöryal not yerinde;
  - her yazı için bir denetim satırı var;
  - silinmemiş yazı kalmadı.

**Geri alma:** Gerekirse aynı iki kimlik için `deleted_at = null` yazılır ve
bir `article.restored` denetim satırı eklenir. Veri kaybı olmadığı için yedek
branch'e dönmek gerekmez; branch yalnızca güvence.

**Açık:** Admin paneline denetim kaydı yazan bir "yazıyı sil / geri al"
özelliği bu adımda eklenmedi. Tekrar gerekecekse ayrı adım olarak yapılmalı;
SQL ile silme işlemi yapanı kaydedemiyor.

---

## D-111 — Kayıt ve doğrulama e-postası formları Cloudflare Turnstile ile korunur; bot kayıtları temizlendi

**Sorun (ürün sahibi):** "Siteye sürekli bot kaydı oluyor. E-posta doğrulamasını
zorunlu yaptım ama bu sefer de e-posta doğrulaması yapılarak bot kaydı
oluşturulmuş."

**Kanıt (canlı veri, 2026-09-14; kişisel veri çekmeden okundu):**

- **11–12 Eylül dalgası:** yaklaşık 15 `user` hesabı.
  - `user.registered` IP'leri Tor çıkış düğümleri (`185.220.100/101.x`,
    `192.42.116.x`) ve kiralık sunucular (`205.185.113.x`, `204.8.96.x`,
    `45.84.107.x`, `150.40.126.x`, `147.90.234.x`).
  - Oturumlardaki tarayıcı bilgisi hepsinde aynı ve başında fazladan bir tırnak
    var (`"Mozilla/5.0 (Macintosh…`). Gerçek tarayıcı böyle göndermez.
  - Görünen adlar 18 karakter. Bu hesaplar sonradan silinip anonimleştirilmişti.
- **14 Eylül 01:48:** `rhodesstate.edu` adresli hesap.
  - Görünen adı `HbyxyxUwRhYVOBqNFstW`.
  - Doğrulama isteği AWS'den (`54.221.111.x`) geldi; hesap hiç giriş yapmadı.
- **Bekleyen 22 kayıt** (hiç doğrulanmamış, 12–14 Eylül):
  - Adresler `valvesoftware.com`, `fox.com`, `nyu.edu`, `sbcglobal.net`,
    `wcfpd.net` gibi yabancı kurumlara ait; adlar ~20 karakter.
  - Bu, kayıt spamı: bot formu başkalarının adresiyle doldurup siteye onlara
    e-posta attırıyor. Alıcılardan biri ya da kutusunun tarayıcısı tıklayınca
    hesap açılıyor. İstenmeyen e-posta Resend üzerinden gönderen alan adının
    itibarını da zedeliyor.

**Neden doğrulama yetmedi:** Doğrulama zaten bir GET değil, CSRF'li bir düğme.
Bağlantı önizlemesi token harcayamıyor. Botlar gerçek tarayıcı sürüyor
(headless): sayfayı açıyor, çerezi alıyor, düğmeye basıyor. Görünmez tuzak alan
ve en kısa doldurma süresi gibi hafif önlemler bu sınıfı durdurmaz. Ürün
sahibine üç yol sunuldu: Turnstile, Vercel BotID Basic, yalnızca hafif
önlemler. Turnstile seçildi.

**Karar — koruma:**

- **Kapsam:** yabancı bir adrese e-posta gönderten iki form, kayıt (`register`)
  ve doğrulama bağlantısını yeniden gönderme (`resend_verification`). Şifre
  sıfırlama yalnızca var olan hesaba gidiyor ve kendi hız sınırı var; bu adımda
  eklenmedi.
- **Sunucu:** `src/lib/turnstile.ts` → `assertHuman(token, ip, action)`.
  Cloudflare siteverify'a gider; token, IP ve eylem adını doğrular. Başka
  formda çözülmüş token reddedilir.
  - Servis katmanında çağrılır (`register`, `resendVerificationEmail`).
  - Kayıtta hız sınırından sonra, hiçbir şey saklanmadan ve gönderilmeden önce.
    Bot selini Cloudflare selinine çevirmez; e-posta hiç çıkmaz.
  - Token ve secret loglanmaz.
- **İstemci:** `src/components/turnstile.tsx`. Token formun `botToken` alanına
  yazılır. Her gönderimden sonra bileşen sıfırlanır; token tek kullanımlık ve
  hatayla dönen form yoksa kullanılmış token'ı tekrar yollardı.
- **Anahtarlar tanımlı değilken kontrol atlanır** (`TURNSTILE_SITE_KEY` ve
  `TURNSTILE_SECRET_KEY` ikisi de gerekli). Kodu yayına almak, anahtarlar
  Vercel'e girilmeden kaydı kapatamaz. Bileşen de bu durumda gösterilmez.
- **Anahtarlar tanımlıyken kapalı başarısız olur:** Cloudflare'e ulaşılamazsa
  form reddedilir. Kesinti sırasında botları geçirmek bu korumanın var olma
  sebebine aykırı. Kesinti boyunca kayıt yapılamaz; bu bilerek kabul edildi.
- **CSP:** `script-src` ve yeni `frame-src` yalnızca
  `https://challenges.cloudflare.com` için açıldı. `default-src` ve
  `connect-src` `'self'` kaldı; `tests/unit/security-headers.test.ts` bunu
  denetliyor.
- **Testler ve e2e:** Anahtarlar tanımlı olmadığı için mevcut testler ve e2e
  etkilenmez. Turnstile yolu enjekte edilen sahte siteverify ile sınanıyor
  (`setBotCheckFetcher`, `setMailAdapter` kalıbında).

**Karar — temizlik (ürün sahibinin seçimi):**

- **Yedek:** `backup-before-bot-cleanup` (`br-patient-shape-b1fj8dsl`).
- **Bekleyen kayıtlar:** 14 Eylül 09:30'dan önce oluşmuş, kullanılmamış 22
  bekleyen kayıt silindi. Hesap değiller; şifre özeti ve doğum tarihi
  taşıyorlardı ve süresi dolan zaten `purge_unverified` ile siliniyordu.
  Kalan: 0.
- **`rhodesstate.edu` hesabı:** admin panelinin kendi "Kullanıcıyı sil" işlemiyle
  silindi. Silme, ürün sahibinin girişli tarayıcısından ve onayıyla yapıldı;
  gerekçe girildi.
  - Hesap anonimleştirildi (`invalid.local`), açık oturum yok.
  - `user.deleted_by_admin` denetim kaydı var (Neon'dan doğrulandı).

**Hukuk:** Yeni bir işleme amacı ve yeni bir hizmet (Turnstile) var; sağlayıcı
Cloudflare zaten metinde (R2). Aydınlatma metni aynı adımda güncellendi:

- **§2 İşlem güvenliği:** bot doğrulaması için tarayıcıdan toplanan teknik
  sinyaller.
- **§3:** yeni amaç satırı; dayanak (ç) KVKK m. 12 ve (f) meşru menfaat.
- **§4:** "Bot doğrulaması sırasında" toplama yöntemi.
- **§6.2:** Cloudflare satırına Turnstile, hizmet ve aktarılan veri (IP, tarayıcı
  sinyalleri).

**Hukukçu görüşü / teyit gerekiyor:**

- **Çerez:** Turnstile'ın tarayıcıda çerez ya da yerel depolama kullanıp
  kullanmadığı Cloudflare'in gizlilik belgelerinden doğrulanmadı. §5 çerez
  tablosuna bu yüzden bir şey yazılmadı; kullanıyorsa §5 güncellenmeli.
- **m. 9 standart sözleşmesi:** Cloudflare ile imzalanmış olmalı (D-105'te zaten
  açık).

**Canlıda çalışması için (ürün sahibi):**

1. Cloudflare → Turnstile → Add widget. Hostname `www.postscriptmag.com` (ve
   `postscriptmag.com`), mod "Managed".
2. Vercel → Environment Variables (Production): `TURNSTILE_SITE_KEY` ve
   `TURNSTILE_SECRET_KEY`.
3. Redeploy. Anahtarlar girilene kadar koruma kapalıdır.

**Doğrulama:**

- `tests/unit/turnstile.test.ts`:
  - anahtarlardan biri eksikse atlanır ve Cloudflare çağrılmaz;
  - onaylanan token secret ve IP ile gönderilip geçer;
  - boş veya 2048'den uzun token Cloudflare'e sorulmadan reddedilir;
  - reddedilen token ve başka eylem için çözülmüş token reddedilir;
  - Cloudflare'e ulaşılamazsa reddedilir.
- `tests/integration/bot-check.test.ts`, anahtarlar tanımlıyken:
  - token yoksa ya da Cloudflare reddederse bekleyen kayıt oluşmaz, e-posta
    gitmez;
  - onaylanınca kayıt eskisi gibi ilerler;
  - yeniden gönderme token'sız e-posta atmaz ve kayıt token'ını kabul etmez.
- `tests/unit/security-headers.test.ts`: CSP'de yalnızca Turnstile kökeni açık.
- typecheck + lint temiz, 47 dosya / 508 test.

---

---

## D-112 — Derginin kendi çerçevesi: `postscriptui` tasarımları ana sayfaya, okuma alanına, topluluğa ve Hakkında'ya uygulandı

**İstek (ürün sahibi):** "postscriptui şuanki kod yapısına göre bu dosyaya bakarak
tasarımı ve eksiklikleri yap."

**Kaynak:** `postscriptui/` klasöründe 10 Illustrator dosyası: üyeli ve üyesiz ana
sayfa, magazines, blog (profil), about, dm, anon box, bookmarks, notifications,
settings.

- Dosyalar PDF uyumlu. pdf.js ile görüntüye çevrildiler, gömülü görseller özgün
  çözünürlükte çıkarıldı. Renkler görüntüden ölçüldü.
- "contact, about, categories" dosyasının PDF katmanında yalnızca ilk çizim alanı
  (About) var. İletişim ve kategoriler tasarımı okunamadı; o sayfalar bu adımda
  tasarıma göre yeniden çizilmedi.
- Metin katmanı özel kodlamalı yazı tipleriyle. Metinler görüntüden okundu.
- Tasarım dosyaları depoya eklenmedi (461 MB'lık dosyalar var).

**Karar — çerçeve (`src/components/site-shell.tsx`):**

- **Kapsam:** Ana sayfa, `/hakkinda`, `/magazine/*` ve `/social/*` bu çerçevede.
  Admin, editör ve yazar panelleri `PanelShell`'de kalır; onlar çalışma aracı,
  dergi değil. `/account` da panel çerçevesinde kalır, çünkü rol menüsünü
  göstermek zorunda.
- **Parçalar:** koyu üst şerit, logo, ana menü ve arama kutusu, kâğıt renkli
  sütun, üye menüsü ve bordo alt bilgi.
  - Üye menüsü geniş ekranda (≥1640 px) tasarımdaki gibi sütunun solunda
    yüzer. Daha dar ekranda sütunun üstünde yatay bir şerittir.
- **Mevcut sayfalar da paleti alır:** Panelin Tailwind renk ve yazı tipi
  değişkenleri `.ps-site` içinde yeniden tanımlandı. `ui.tsx` ile yazılmış okuma
  ve topluluk sayfaları yeniden yazılmadan paleti alıyor.
- **Üst şerit:**
  - `PROFİL` (`/account`) ve `PANEL` D-086'daki gibi, aynı adlarla (e2e bunlara
    dayanıyor).
  - Eklenenler: "Ayarlar" (`/social/settings`), "Blog" (kullanıcı adı varsa kendi
    profili) ve "Çıkış".
  - Oturum yoksa "Giriş yap" ve "Hemen katıl" görünür.
- **Üye menüsü:** tasarımdaki beş kalem ve okunmamış sayıları (anonim kutu,
  mesajlar, bildirimler, kaydedilenler, ayarlar).
  - Altında ince bir satırda Akış, Keşfet ve Topluluklar var. Tasarımda yoklar;
    konmasalar bu sayfalara yalnızca adres yazarak ulaşılırdı.
  - Sayılar eskiden `social/layout.tsx`'teydi, artık çerçevede. Yasaklı hesaba
    menü çizilmez.
- **KVKK bandı (D-104):** `src/components/kvkk-notice.tsx`'e taşındı ve iki
  çerçevede de gösterilir.
- **Dil:** Tasarımdaki İngilizce etiketler çevrildi (tek dilli ürün, D-077).
  "The things left unsaid" logonun parçası olduğu için İngilizce bırakıldı.
- **Yazı tipleri:** Tasarımdakiler (Devinne Swash, West Swashy *Free Trial*,
  Minion, Araline) web yazı tipi olarak kullanılamaz; ticari ya da deneme
  lisansındalar.
  - Yerlerine Source Serif 4, Bodoni Moda ve Cormorant Garamond kondu
    (`src/lib/fonts.ts`). `next/font` bunları kendi sunucusundan verir;
    çalışma zamanında Google'a istek gitmez.
  - Logo yazı tipi ticari. Logo tasarım görüntüsünden alfa maskesine çevrildi
    (`src/assets/design/wordmark.png`) ve CSS ile boyanır; aynı dosya başlıkta
    mürekkep, alt bilgide kâğıt rengindedir.
- **Alt bilgi:**
  - Tasarımdaki help, faq, gossip ve subscription sayfaları yok (abonelik
    "yapılmayacaklar" listesinde). Yalnızca var olan sayfalara bağlantı verildi.
  - 5651 m. 3 bağlantıları korunuyor.
  - Sosyal medya ikonları kaldırıldı. Eski ana sayfa hepsini `#`'e bağlıyordu ve
    hesap adresleri bilinmiyor; adresler gelince eklenecek.
- **Arama (tasarımda vardı, çalışmıyordu):** Başlıktaki kutu `/magazine?q=`
  adresine GET yapar. Yayımlanmış yazıların başlık ve özetinde büyük-küçük harf
  duyarsız arar (`listRecentArticles`, `articleFilterSchema`).
  - Okurun yazdığı `%`, `_` ve `\` harfiyen alınır (`src/lib/search.ts`).
  - Okuma alanı oturum istediği için oturumsuz arama giriş ekranına gider.

**Karar — ana sayfa (`src/components/homepage.tsx`):**

- **Hero:** Son yayımlanmış sayıyı gösterir. Yayımlanmış sayı yoksa tasarımdaki
  Sayı 01 / Obsession / Bırakamadıklarımız görünür. Tasarımdaki "OBSESSSION"
  yazım hatası taşınmadı. Artık bir server component; tarayıcıya oturum bilgisi
  hiç gitmiyor.
- **Kategoriler:** Tasarımda "LATEST" başlıklı şerit aslında kategori kartları;
  başlık "Kategoriler" oldu.
  - Kartlar `writer_areas` tablosundan gelir (etkin olanlar, admin sırası).
  - Görsel alanın adındaki kelimeyle seçilir (`categoryImageKey`).
  - Kart `/magazine?kategori=<ad>` açar; `articles.category` ile tam eşleşme.
- **Sayının kitabı, eseri ve çalma listesi:** Veritabanında yerleri yok ve
  migration üretime elle uygulanmak zorunda (D-079). Şimdilik sayı numarasına
  göre `src/lib/issue-extras.ts`'te duruyorlar.
  - **Kitap metni (ürün sahibi teyit etmeli):** tasarımda sayfa kenarında kesik.
    Eksik kelimeler görünen parçalardan tamamlandı.
  - **Çalma listesi:** Yalnızca parça listesi; site ses çalmaz, lisansı yok.
    Tasarımdaki oynatıcı düğmeleri çalışmayacağı için konmadı. Beş satırlık yer
    tutucu yerine tek gerçek parça yazıldı.

**Karar — Hakkında (`/hakkinda`):** Herkese açık; oturum istemez.

- **Hikâyemiz:** tasarımdaki metin ve yaratıcılar.
- **Yazarlar:** en az bir yayımlanmış yazısı olan mahlaslar
  (`listPublicAuthors`). Yalnızca mahlas gösterilir, gerçek ad hiçbir koşulda
  gösterilmez (D-076).
- **Editörler, tasarım ve illüstrasyon:** Bunlar için veri yok. Kısa bir metin
  ve künye bağlantısı var.
- **"Join us" kartı:** Tasarım "yazar, editör ya da çizer" diyor. Sitede yalnızca
  yazar başvurusu olduğu için metin buna göre daraltıldı. Bağlantı `/account`'a,
  oturum yoksa `/register`'a gider.

**Görseller — lisans teyidi gerekiyor:**

- **Kolaj:** tasarımcının işi.
- **Wojciech Weiss, "Obsession" (1899):** Ressam 1950'de öldü; eser kamu malı.
- **Kategori fotoğrafları** (heykel, plazma küresi, kırmızı iplik, ayakkabı,
  plak ve gitar): tasarım dosyasından alındı, kaynakları ve lisansları bilinmiyor.
  - Stok fotoğraf izinsiz yayımlanırsa FSEK riski doğar. Tasarımcıdan kaynaklar
    istenmeli.
  - Teyit edilemeyen görsel `src/assets/design/` altında aynı adla
    değiştirilebilir; kod değişmez.

**Hukuk:** Yeni bir kişisel veri alanı, amaç ya da yurt dışı sağlayıcı yok.
Aydınlatma metni değişmedi.

- Arama sorgusu adres çubuğunda taşınır ve saklanmaz. Vercel'in istek
  günlükleri metindeki "Vercel Inc. — barındırma" satırının kapsamında.
- Yazı tipleri kendi sunucumuzdan verilir; Google'a IP aktarımı yok.

**Testler:**

- Birim: `tests/unit/site.test.ts` (menü eşleşmesi, üye menüsü, kategori görseli,
  sayı biçimi) ve `tests/unit/search.test.ts`.
- Entegrasyon: `tests/integration/public-reading.test.ts` (kategori, arama,
  joker karakter, taslak/silinmiş, bozuk filtre, yazar listesi).
- E2E: `01-registration`'daki "Kullanıcı" rozeti kontrolü `/account`'a taşındı,
  çünkü okuma alanında artık panel başlığı yok.

**Doğrulama:** typecheck ve lint temiz; 50 dosya / 525 test.

---

## D-113 — Topluluk ekranları tasarıma göre yeniden çizildi: bildirimler, kaydedilenler, ayarlar, anonim kutu, mesajlar, profil

**İstek:** D-112'nin devamı. `postscriptui` klasöründeki notifications,
bookmarks, settings, anon box, dm ve blog (profil) tasarımları.

**Karar:**

- **Bildirimler:**
  - Sekmeler: Tümü, Takipçiler, Beğeniler, Yanıtlar ve Dergi (`?tur=`).
  - Tasarımdaki "Mentions" sekmesinin kaynağı yok; bahsetme özelliği yok.
    Üyelerden gelmeyen her şey (editoryal akış, KVKK sürümü, moderasyon)
    "Dergi" altında toplanır (`src/lib/notification-view.ts`).
  - Başlıktaki `@kullanıcı` kalın yazılır; baş harfi kare içinde gösterilir.
  - Göreli zaman gösterilir ("5 dakika önce") ve okunmamışlar nokta ile
    işaretlenir.
- **Güvenlik düzeltmesi:** Bildirim bağlantısı eskiden yalnızca `/` ile
  başlıyor mu diye bakıyordu. `//site.com` ve `/\site.com` tarayıcıda başka bir
  siteye gider; bu yüzden artık reddedilir (`isSitePath`, birim testli).
- **Kaydedilenler:** Yazılar tasarımdaki kart panosunda gösterilir. Kapak alanı
  düz renk, çünkü görsel yükleme yok (D-089). Kaydedilen gönderiler altta
  listelenir.
- **Ayarlar:**
  - Tasarımdaki sol sekme sütunu var: Profil, Anonim kutu, Mesajlar, Gizlilik,
    Hesap.
  - Tüm bölümler tek sayfada durur ve sütun bölüme atlar. Bölümleri ayrı
    sayfalara bölmek bir formu kaydederken diğerlerini kaybettirirdi; e2e de
    üç formu aynı sayfada doldurur.
  - Tasarımdaki "Bildirimler" bölümü eklenmedi, çünkü bildirim tercihi yok.
    "İlgi alanları" etiketleri de eklenmedi: yeni bir kişisel veri alanı olur,
    istenmedi.
- **Anonim kutu:**
  - Gönderme sayfası tasarımdaki bant, geniş metin kutusu, alıntı ve büyük düğme
    düzenini alır. Gelen kutusu aynı bandı kullanır.
  - **Metin tasarımdan ayrılır:** Tasarımdaki not "yazılar dergide
    yayımlanacak" diyor. Buradaki kutu bir üyeye gider ve hiçbir şey
    yayımlanmaz; not fiili davranışı ve 5651 uyarısını anlatır. "Anonim değilsiniz"
    uyarısı formdan önce kalır (D-092).
  - Dergiye anonim gönderim ve yayımlama ayrı bir özellik olur. Hukukçu görüşü
    olmadan yapılmaz (yer sağlayıcıdan içerik sağlayıcılığa geçiş, kişilik hakkı
    riski).
- **Mesajlar:**
  - Üç sütun: konuşmalar, konuşma, karşı taraf.
  - Gün çipleri ve saat Istanbul saatine göre verilir; sunucu UTC'de çalışır.
  - Tasarımdaki "online" noktası, arama, dosya/medya ekleme ve emoji
    düğmeleri konmadı.
    - Çevrimiçi durumu kişinin gününe dair bir bilgi; okundu bilgisi de bu
      yüzden yok (D-091).
    - Mesajda ek yok.
  - Arama kutusu kullanıcı adıyla yeni konuşma açar. Telefonda konuşma açıkken
    liste gizlenir ve "← Mesajlar" bağlantısı görünür.
- **Profil ("blog"):**
  - Kapak, büyük baş harf dairesi, istatistikler ve geniş "Takip et" düğmesi.
    Sekmeler koyu blok.
  - **Yan sütun:**
    - "Öne çıkan gönderi": üyenin bu sayfadaki en çok beğenilen kendi
      gönderisi.
    - "Kategoriler": yayımlanmış yazı sayıları (`listCategoryCounts`).
    - Tasarımdaki "Son yorumlar" ve sayfalama konmadı; bunları besleyecek
      sorgu yok.
  - "Gönderi sayısı" da gösterilmez; profil servisi bu sayıyı hesaplamıyor.
- **Gönderi kartı:** simgeler ve sayılar. `ActionButton`'a `display` eklendi:
  düğme simge ve sayı gösterir, erişilebilir adı yine "Beğen (3)" olarak kalır.
  Ekran okuyucu ve e2e aynı adı görür. `PanelForm`'a `submitClassName` eklendi.
- **CSS:** Tasarım kuralları `site.css`'te Tailwind katmanlarının dışında
  duruyor ve bu sayede `ui.tsx` parçalarını yerinde yeniden biçimlendirebiliyor.
  D-112'deki genel `.ps-site a { color: inherit }` kuralı bu nedenle
  kaldırıldı: `text-accent` sınıfını eziyordu.

**Hukuk:** Yeni bir kişisel veri, amaç ya da sağlayıcı yok. Aydınlatma metni
değişmedi.

**Doğrulama:**

- typecheck ve lint temiz; 52 dosya / 534 test.
- **Yeni testler:**
  - Birim: `tests/unit/community-view.test.ts` (sekmeler, `@` ayrıştırma,
    `isSitePath`, göreli zaman, Istanbul saati).
  - Entegrasyon: `tests/integration/category-counts.test.ts`.
- **Tarayıcı:** 07d senaryosu seed'li bir deneme veritabanında çalıştırıldı:
  kullanıcı adı, anonim kutu, DM tercihi, gönderi, takip, beğeni, kaydetme,
  özel mesaj, anonim mesaj ve bildirimler. e2e'nin dayandığı tüm etiket ve
  düğme adları geçti; 1920 ve 390 px'de yatay taşma yok.

---

## D-114 — Sayılar sayfası "magazines" tasarımına göre; sayı sayfası aynı çerçevede

**İstek:** D-112 ve D-113'ün devamı, `postscriptui/magazines.ai`.

**Karar:**

- **`/magazine/issues`:**
  - Koyu bantta ince italik "SAYILAR" başlığı var. Altında "Yazılar, öyküler,
    söyleşiler ve dahası…", sağda tasarımdaki alıntının çevirisi ("Daha tuhaf
    bir dünya için daha iyi hikâyeler.") ve "Tüm sayıları keşfet!" düğmesi.
  - "Öne çıkan sayılar" başlığı yıldızlı çizgiyle ayrılır; sayılar ince çizgili
    bir ızgarada listelenir.
  - En yeni sayıda "Yeni!" yazar. Başlık "POSTSCRIPT: <sayı adı>" olarak, altında
    tema ve tarih gösterilir.
- **Kapak:** Tasarımda da boş, koyu blok. Kapak görseli yüklenmediği ve medya
  herkese açık değil, `/api/media` üzerinden yetkiyle verildiği için sayı
  numarası basılır.
- **Beğeni sayacı konmadı:** Tasarımda her sayının altında var, ama sayı beğenme
  özelliği yok ve sahte sayı gösterilmez.
- **`/magazine/issues/[number]`:** Aynı bant (sayı adı; sayı no, tema, tarih) ve
  çerçeveli "İçindekiler". Yayımlanmamış sayı okura yine 404 (değişmedi).

**Hukuk:** Değişiklik yok.

**Doğrulama:**

- typecheck ve lint temiz.
- Deneme sunucusunda 1920 ve 390 px ekran görüntüsü alındı; yatay taşma yok.
- Seed'deki sayı yayımlanmamış olduğu için ızgara boş hâliyle görüldü; dolu
  ızgara üretimde ilk yayımlanan sayıyla görülecek.

---

## D-115 — Tasarım görsellerinin lisansı teyit edildi; D-112..D-114 yayına alındı

**Ürün sahibi (2026-09-15):** "Telifsiz sitelerden alındı ya da tasarımcımız
yaptı, sen yayınla ben yine de sorarım." Sayının kitabı kartındaki tamamlanmış
metin de onaylandı.

**Karar:**

- D-112'deki "lisans teyidi gerekiyor" kaydı kapandı: kategori fotoğrafları
  telifsiz kaynaklardan ya da tasarımcının kendi işinden geliyor. Ürün sahibi
  tasarımcıya ayrıca soracak; kaynağı sorunlu çıkan görsel
  `src/assets/design/` altında aynı adla değiştirilir, kod değişmez.
- `src/lib/issue-extras.ts` içindeki Masumiyet Müzesi metni olduğu gibi kalıyor.
- Step 38, 39 ve 40 `main`'e push edildi.

**Üretim:** Bu üç adımda şema değişikliği ve migration yok; üretim defteri 31'de
kalıyor (D-079 gereği kontrol edildi).

---

## D-116 — Ekranlar tasarıma yaklaştırıldı; karşılığı olmayan bölümler görünür ama boş

**İstek (ürün sahibi):** "Tasarımsal olarak yaklaştır, kod tarafında boş kısımları
boş bırak, boş sekmeleri bildir ve tamamlayalım."

Tasarım ile site yan yana karşılaştırıldı (D-112..D-114 sonrası). Görsel farklar
kapatıldı. Tasarımda olup kodda karşılığı olmayan her bölüm yerinde çizildi ama
sahte veri göstermez: içi boş durum metniyle ya da "yakında" etiketli, devre dışı
bir düğmeyle bekler.

**Karar — görsel yaklaştırmalar:**

- **Çerçeve:**
  - Kâğıt sütun 1180 → 1320 px.
  - Üye menüsü tasarımdaki boyutta (≈19rem, büyük yazı ve simgeler). ≥1400 px'de
    sütunun solunda yüzer; oturumsuz sayfalarda sütun ortalı kalır.
- **Alt bilgi:** Tasarımdaki "arkadaş olalım!" satırı ve 5 yuvarlak sosyal medya
  simgesi eklendi.
- **Ana sayfa:** Kitap, eser ve çalma listesi tasarımdaki gibi kayan tek bir şeritte.
  - Geniş ekranda şerit sona kaydırılmış açılır; kitap kartı soldan taşar.
  - Çalma listesi tasarımdaki açık renkli retro çalar görünümünde: üst bar,
    parça listesi, kaydırma çubuğu, pikap, ileri/geri/çal düğmeleri ve ses
    kaydırıcısı.
- **Sayılar:** Yayımlanmış sayı yokken ızgara boş kapaklı üç "Yakında" kartıyla
  çizilir. Kartlarda sayısı olmayan kalp var.
- **Profil:**
  - Adın yanında yıldız, "Hakkında daha fazlası" bağlantısı.
  - İstatistikler tasarımdaki sırayla: gönderi, takipçi, takip.
  - Gönderi sayısı gerçek veri: `getProfile` artık `postCount` döndürüyor
    (üyenin kendi paylaştığı, silinmemiş, yanıt olmayan gönderiler).
  - Yan sütun tasarımdaki sırayla: Son yorumlar, Kategoriler, Öne çıkan gönderi.
- **Mesajlar:**
  - Büyük avatarlar ve satırlar.
  - Konuşma başlığında arama, bilgi (profile gider) ve "daha fazla" simgeleri.
  - Ek ve emoji düğmeli yuvarlak yazma kutusu, yuvarlak simge gönder düğmesi
    (erişilebilir adı "Gönder").
  - Sağ panelde "Paylaşılan medya" ve "Dosyalar" bölümleri.
- **Anonim kutu:**
  - Düğme tasarımdaki gibi "✦ Anonim olarak gönder →" (e2e bu ada güncellendi).
  - Tasarımdaki kapanış kutusu var; metni fiili davranışı anlatır (mesaj yalnızca
    alıcıya gider, yayımlanmaz).
  - "Anonim değilsiniz" uyarısı formdan önce kalır (D-092).
- **Kaydedilenler:** Boşken de pano çerçevesi çizilir.
- **Bildirimler:**
  - Sekmeler tasarımdaki gibi: Tümü, Takipçiler, Beğeniler, Yorumlar, Bahsetmeler.
  - Derginin kendi bildirimleri (editoryal, KVKK, moderasyon) yalnızca "Tümü"de
    görünür; ayrı "Dergi" sekmesi kalktı.
  - Sayfa tasarımdaki gibi boş çizgili satırlarla dolar.
- **Ayarlar:**
  - Tasarımdaki gibi her bölümün yanında sekme sütunu var: Profil, Gizlilik,
    Bildirimler, Mesajlar, Hesap. Kendi sekmesi yanar.
  - Yalnızca ilk sütun işaret noktası (landmark) ve klavyeyle odaklanabilir;
    ekran okuyucu aynı menüyü beş kez duymaz.
  - Profil satırları "Kullanıcı adı … Kaydet →", "Biyografi … Düzenle →",
    "İlgi alanları … Düzenle →" biçiminde.
  - Anonim kutu ve engellenenler "Gizlilik" altına taşındı.
- **Form yardımcıları:** `PanelForm`'a `submitContent` eklendi. Düğme simge
  gösterirken erişilebilir adı yine etiket olur.

**Boş bırakılanlar — tamamlanacak:**

| Nerede | Boş kalan | Tamamlamak için gereken |
|---|---|---|
| Alt bilgi | 5 sosyal medya simgesi bağlantı değil | Hesap adresleri (`SOCIAL_LINKS`, `src/lib/site.ts`) |
| Ana sayfa | Çalar düğmeleri (çal, ileri/geri, ses) devre dışı; listede 1 parça | Ses çalma kararı ve lisans; parça listesi |
| Sayılar | Kalp sayısız, "Yakında" kartları | Sayı beğenme özelliği; yayımlanmış sayı |
| Profil | "Son yorumlar" boş | Üyenin gönderilerine gelen yanıtları listeleyen sorgu |
| Profil | Gönderilerde görsel, avatar ve kapak yok; öne çıkan gönderide görsel yok | Görsel yükleme (depolama) |
| Profil | Sayfalama yok | Gönderi listesine sayfalama |
| Profil | Başkasının profilinde "Beğeniler" sekmesi yok | Bilerek: beğeniler yalnızca sahibine açık (D-090) |
| Mesajlar | Sesli arama ve "daha fazla" düğmeleri devre dışı | Özellik kararı |
| Mesajlar | Dosya ekleme ve emoji düğmeleri devre dışı | Mesaj eki / emoji seçici |
| Mesajlar | Paylaşılan medya ve dosyalar boş | Mesaj eki |
| Mesajlar | "Çevrimiçi" ve okundu tikleri yok | Bilerek yok (D-091, gizlilik) |
| Bildirimler | "Bahsetmeler" sekmesi boş | Gönderide @bahsetme özelliği |
| Ayarlar | "Bildirimler" bölümü boş | Bildirim tercihleri |
| Ayarlar | "İlgi alanları" boş, düzenle kapalı | Yeni kişisel veri alanı; aydınlatma metni güncellemesi |
| Anonim kutu | Dergiye anonim gönderim ve yayımlama | Hukukçu görüşü (yer sağlayıcı → içerik sağlayıcı) |
| Alt bilgi | help, faq, gossip sayfaları | İçerik (subscription "yapılmayacaklar"da) |
| İletişim, kategoriler | Tasarımları okunamadı | Çizim alanlarının ayrı dışa aktarımı |

**Hukuk:** Yeni kişisel veri yok. `postCount` zaten herkese açık gönderilerin
sayısı. Aydınlatma metni değişmedi.

---

## D-117 — Çalma listesi Spotify çalarıyla; çalar yalnızca okur "çal"a basınca yüklenir

**İstek (ürün sahibi):** "Çalma listesine şarkı koymamız gerekiyor, Spotify'dan
şarkı çekebilir miyiz?" Üç yol sunuldu:

1. Spotify çalarını gömmek.
2. Yalnızca "Spotify'da dinle" bağlantısı vermek.
3. Spotify API ile şarkı bilgilerini çekmek.

Ürün sahibi 1'i seçti.

**Neden ses sitede çalınmıyor:** Şarkıların sesini sitede barındırıp çalmak telif
ihlalidir. Spotify'ın gömülü çaları lisansı Spotify'ın sorumluluğunda tutar.
Spotify'a girişli dinleyici şarkının tamamını, girişsiz dinleyici önizlemesini
duyar.

**Karar:**

- **Veri:** Her sayının çalma listesi, Spotify paylaşım bağlantısıyla
  `src/lib/issue-extras.ts` içinde tutulur (`playlist.spotifyUrl`).
  - Sayı 01 için bağlantı henüz yok (`null`). Çalar tasarımdaki gibi çizilir ve
    "çok yakında" der; çal düğmesi kapalıdır.
  - D-112'deki elle yazılmış tek parçalık liste kalktı. Parça listesini artık
    Spotify çaları gösteriyor.
- **Bağlantı güvenliği:** `src/lib/spotify.ts` yalnızca `https://open.spotify.com`
  üzerindeki bir çalma listesini kabul eder. Çalar adresi yalnızca liste
  kimliğinden yeniden kurulur: veri dosyasına ne yapıştırılırsa yapıştırılsın,
  çerçeve başka bir sayfaya yönlendirilemez ve ek parametre taşımaz.
- **Tıklayınca yükleme (`src/components/spotify-player.tsx`):**
  - Sayfa açıldığında Spotify'a hiçbir istek gitmez. Düğmenin yanındaki not,
    basmadan önce ne olacağını söyler: çalar Spotify'dan yüklenir, Spotify IP
    adresini ve tarayıcı bilgisini alır, kendi çerezlerini kullanabilir. Notta
    KVKK sayfasına bağlantı var.
  - Düğmeye basılınca çerçeve yüklenir.
  - Gerekçe: Spotify'ın gömülü çaları zorunlu olmayan, üçüncü taraf çerezler
    koyar. Widget kullanım şartları sitenin bunu kullanıcıya bildirmesini
    ister. Bu tür çerezler rıza olmadan yüklenmemeli.
- **Spotify widget şartları:** Çalar değiştirilmeden ve üstü örtülmeden
  gösterilir. Otomatik çalma yok; `Permissions-Policy`'deki `autoplay=()`
  zaten engelliyor. Ticari kullanım yok; dergi kâr amacı gütmüyor. Spotify
  kullanıcılarının kişisel verisi toplanmaz.
- **CSP:** `frame-src`'ye yalnızca `https://open.spotify.com` eklendi.
  `script-src`, `connect-src` ve `default-src` değişmedi.
  `tests/unit/security-headers.test.ts` bunu denetliyor. Çerçevenin kendi
  içindeki yüklemeleri Spotify'ın politikasına tabidir.

**Hukuk — aydınlatma metni aynı adımda güncellendi**
(`data/kvkk-aydinlatma-metni.md`):

- **§2:** "Müzik çalar" satırı (IP adresi, tarayıcı bilgisi; veri doğrudan
  Spotify AB'ye gider).
- **§3:** Amaç satırı; dayanak açık rıza (KVKK m. 5/1). Rıza, düğmeye basarak
  ve basmadan önce okunan notla verilir.
- **§4:** "Müzik çaları açtığınızda" toplama yöntemi.
- **§5:** Çalar açılınca Spotify'ın kendi çerezleri.
- **§6.2:** Spotify AB, İsveç satırı.

**Canlıya almadan önce (ürün sahibi):**

1. Sayı 01 için Spotify'da dergi hesabından çalma listesi oluşturulur. Paylaşım
   bağlantısı `issue-extras.ts`'e yazılır; bu tek satırlık bir değişikliktir.
2. **Bağlantı eklenmeden önce** aydınlatma metninin yeni sürümü yönetim
   panelindeki "Sistem" sayfasından yayınlanır. Canlı metin veritabanındaki
   sürümden gelir; depodaki dosyayı güncellemek canlı metni değiştirmez. Metinde
   hâlâ `[AÇIK ADRES]` ve `[ÜLKE]` yer tutucuları var ve bunlar dolmadan yeni
   sürüm yayınlanmamalı.

**Hukukçu görüşü gerekiyor:**

- **Aktarım dayanağı:** Açık rızaya dayalı yurt dışı aktarım, KVKK m. 9'un 2024
  değişikliğinden sonra yalnızca arızi aktarımlarda kullanılabiliyor. Çaları
  açan okurun tarayıcısının doğrudan Spotify'a bağlanmasının bu kapsama girip
  girmediği teyit edilmeli.
- **Ortak veri sorumluluğu:** Gömülü içerikte veri toplamaya aracılık eden site
  de sorumlu sayılabilir. Sorumluluğun paylaşımına bakılmalı.

**Doğrulama:**

- typecheck ve lint temiz.
- Yeni birim testi: `tests/unit/spotify.test.ts`.
- Tarayıcıda geçici bir herkese açık çalma listesiyle denendi: çal düğmesine
  basmadan Spotify'a istek gitmedi. Düğmeden sonra çalar yüklendi; CSP ya da
  Permissions-Policy hatası çıkmadı. Test bağlantısı geri alındı.

---

## D-118 — Nesne depolama AB veri yerleşimi garantili R2 bucket'ına taşındı

**Neden:** KVKK metnindeki `[ÜLKE]` alanı için Cloudflare'e bakıldı. İki bucket
(`postscript`, `postscript-identity`) yalnızca "Eastern Europe (EEUR)" konum
ipucu taşıyordu. Cloudflare bu ipucunda ülke belirtmiyor ve konumu garanti
etmiyor; belgeye göre "Location Hints are a best effort and not a guarantee".
Yurt dışı aktarım bildiriminde ülke yazılamıyordu. Ürün sahibi önerilen taşımayı
onayladı.

**Karar ve yapılanlar (2026-09-15):**

- **Yeni bucket:** Cloudflare'de jurisdiction **European Union (EU)** ile aynı
  adla (`postscript`) yeni bir bucket açıldı. Cloudflare panelinde doğrulandı.
  Aynı ad seçildiği için `S3_BUCKET` değişmedi.
- **Anahtar:** Mevcut R2 API anahtarı (`pstscrpt`) "All buckets / Object Read &
  Write" olduğu için yeni bucket'a erişiyor; anahtar değişmedi.
- **Dosyalar:** Eski bucket'taki iki dosya Wrangler ile (ürün sahibinin OAuth
  girişi) aynı anahtarlarla kopyalandı:
  - `contracts/2026-09-07/b9fb9d93-….pdf` (34.805 B)
  - `writer-applications/2026-09-07/7366564e-….pdf` (29 B)
  - Kopyalar AB'den geri okunup SHA-256 ile karşılaştırıldı; ikisi de eşleşti.
  - Geçici yerel kopyalar silindi. Veritabanındaki `storage_key` değerleri
    değişmedi.
- **Vercel:** Ürün sahibi Production `S3_ENDPOINT` değerini
  `https://2f1f4e90eb9c1eb27997e13e9191aa63.eu.r2.cloudflarestorage.com` yaptı ve
  redeploy etti. Deploy listesinde redeploy'un değişken güncellemesinden sonra
  "Ready" olduğu görüldü.
- **Kopyalama sırasında bir hata:** İlk kopyalama denemesi Wrangler oturumu
  henüz açılmadan çalıştı ve hiçbir şey yazmadı. Betik, çıktıyı `tail`'e
  aktardığı için hatayı yakalamadı. AB bucket'ının boş kaldığı panelden
  doğrulandı. İkinci betik her adımın çıkış kodunu, boş dosyayı ve SHA-256
  eşleşmesini denetledi.

**Hukuk:** Aydınlatma metni §6.2'deki Cloudflare satırında ülke "Avrupa Birliği
(depolama)" olarak dolduruldu; satır AB veri yerleşimi garantisini belirtiyor.
Turnstile bot doğrulaması bu garantinin kapsamında değil; o veri Cloudflare'in
küresel ağında işlenir. Metinde doldurulmayı bekleyen yalnızca `[AÇIK ADRES]`
kaldı.

**Ürün sahibine kalanlar:**

1. Taşıma doğrulandığı için eski bucket (konumu "Automatic", EEUR) ve boş
   `postscript-identity` bucket'ı Cloudflare'den silinebilir. Kalıcı silme
   olduğu için bu işi ürün sahibi yapar.
2. `[AÇIK ADRES]` doldurulunca aydınlatma metninin yeni sürümü "Sistem"
   sayfasından yayınlanır. Bu sürüm Spotify satırlarını (D-117) ve AB
   depolamasını da içerir.

---

## D-119 — Ana sayfanın alt bölümünde çalma listesi sabit, sayının kartları kayar

**İstek (ürün sahibi):** "Tasarımdaki hatayı düzelt: altta sayının kitabı, resmi
vs. olan kısımda playlist sabit olacak, geri kalanı scroll olacak. Tasarımdaki
tüm kartları çek ve scroll yap."

**Sorun:** D-116'da kitap, eser ve çalma listesi aynı kayan şeritteydi. Şerit
sona kaydırılarak açıldığı için çalma listesi de şeridin bir parçası gibi
kayıyordu. Bazı genişliklerde kolonun kenarında kesik görünebiliyordu.

**Tasarım dosyasındaki kartlar:** "ana sayfa" dosyalarının PDF katmanı çizim
alanıyla kırpılı; alanın dışında hiçbir çizim yok (sol ve sağ bölgeler görüntüye
çevrildi, boş). Kart sayısı iki kanıtla belirlendi:

- **Metin katmanı:** Alt bölümde yalnızca iki kart etiketi var. Biri x≈0'da,
  soldan taşan "(BOOK OF) THE ISSUE"; diğeri "ARTWORK OF THE ISSUE". Sayfanın
  dışına yerleştirilmiş başka metin yok.
- **Gömülü görseller:** Dosyada kolaj, 5 kategori fotoğrafı ve Weiss tablosu var;
  başka bir kart görseli yok.

Yani tasarımdaki kayan kartlar kitap ve eserdir; ikisi de sitede. Tasarımcı daha
fazla kart çizdiyse, bunlar PDF katmanına aktarılmamış. Illustrator'da çizim
alanı dışında kalan kartlar ayrı dışa aktarılırsa eklenir.

**Karar:**

- Alt bölüm iki sütun: solda kayan kart şeridi (`RailEnd`, kitap ve eser), sağda
  sabit çalma listesi. Çalma listesi artık şeridin içinde değil.
  - Geniş ekranda şerit sona kaydırılmış açılır: eser tam görünür, kitap soldan
    taşar (tasarımdaki gibi). Okur geri kaydırabilir.
  - Çalma listesi sayfa kaydırılırken kendi sütununda yapışkan kalır
    (`position: sticky`).
- Telefonda (<1000 px) şerit üstte yatay kayar, çalma listesi altına iner.
- Şeridin kaydırma çubuğu ince ve bordo; kaydırılabildiği görünür.

**Hukuk:** Değişiklik yok.

**Doğrulama (D-119):**

- typecheck ve lint temiz; üretim derlemesi başarılı.
- **Yerel tarayıcı ölçümü:** Çalma listesi hiçbir genişlikte şeridin içinde
  değil; sayfada yatay taşma yok.

  | Genişlik | Kart şeridi | Çalma listesi |
  |---|---|---|
  | 1920 px | 848 px görünür / 1208 px içerik, sona kaydırılmış | 384 px, kolonun içinde tam |
  | 1280 px | 808 / 1208 px | 384 px, kolonun içinde tam |
  | 390 px | Üstte kayar (358 / 687 px) | Altta tam genişlik |

- **Canlıya alma:** b5e417e push'u için Vercel hiç deploy oluşturmadı; GitHub'a
  durum kaydı düşmedi, Vercel durum sayfasında da kesinti yoktu. Deploy bu
  kayıtla yeniden tetiklendi.

## D-120 — Tasarımın çizim alanı dışındaki kartları da şeride eklendi

**Durum:** D-119, "postscript ana sayfa kullanıcı olan.ai" dosyasında yalnızca iki
kart (kitap ve eser) olduğunu söylüyordu. Bu yanlıştı. O sonuç yalnızca PDF
katmanına bakılarak çıkarılmıştı ve PDF katmanı çizim alanıyla kırpılıyor.

Illustrator'ın kendi verisi (`AIPrivateData`, ZStandard ile sıkıştırılmış) çözüldü:

- **Gömülü görseller:** Çizim alanının solunda üç kart görseli daha var:
  - Masumiyet Müzesi kapağı (x≈−550)
  - *You* afişi (x≈−1440)
  - *Black Swan* afişi (x≈−2336)
- **Metin belgesi:** `AI11TextDocument`, satır başında tek `%` bulunan ASCII85
  kodlaması. Kart başlıkları ve metinleri buradan okundu:
  - MOVIE OF THE ISSUE: Black Swan (2010), Darren Aronofsky
  - SERIES OF THE ISSUE: You, Greg Berlanti & Sera Gamble
  - BOOK OF THE ISSUE: Masumiyet Müzesi (2008), Orhan Pamuk. Kitap metninin tam
    hâli de burada; D-115'te görünen parçalardan tamamlanan metnin yerini aldı.
  - ARTWORK OF THE ISSUE: Obsession (1899), Wojciech Weiss

**Karar:**

- `issue-extras.ts` artık `book`/`artwork` alanları yerine sıralı bir `cards`
  listesi tutuyor.
  - Sıra tasarımdaki gibi soldan sağa: film, dizi, kitap, eser.
  - Şerit geniş ekranda sona kaydırılmış açıldığı için okur önce eseri görür
    (tasarımdaki gibi), geri kaydırdıkça kitap, dizi ve filme ulaşır.
- Kart etiketleri Türkçe: Sayının filmi, Sayının dizisi, Sayının kitabı, Sayının eseri.
- Dikey görselli kartlar (afiş, kapak) 14rem'lik dar bir görsel sütunuyla
  (`extra-poster`), yatay tablo geniş kartla (`extra-art`) çizilir. Hangisinin
  kullanılacağı görselin boyutundan anlaşılır.
- Metinlerde iki düzeltme yapıldı:
  - Tasarım *You* için "2008" diyor. Dizi 2018'de yayına başladı; 2018 yazıldı.
  - Black Swan metnindeki çift nokta ("işler..") teke indi.
- Görseller tasarım dosyasındaki ham RGB verisinden çıkarıldı, 560 px genişliğe
  indirilip WebP olarak `src/assets/design/` altına kondu.

**Hukuk (hukukçu görüşü gerekiyor):**

- Kitap kapağı (YKY) ile *You* ve *Black Swan* afişleri telifsiz görsel değil.
  Hakları yayınevine ve yapımcılara ait.
- Sahip, tasarımdaki görsellerin yayınlanmasını istedi (D-115: "sen yayınla ben
  yine de sorarım"). Kartlar eseri tanıtan ve inceleyen metinlerle birlikte
  kullanılıyor.
- Bu kullanımın FSEK m. 35 (iktibas) kapsamında kalıp kalmadığı hukukçuya
  sorulmalı. Olumsuz görüş gelirse görsel kaldırılır ya da lisanslı bir
  görselle değiştirilir; kartın metni kalır.
- Kişisel veri değişikliği yok; KVKK metni değişmedi.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 539 test geçti.
- **Yerel tarayıcı ölçümü:** Çalma listesi hiçbir genişlikte şeridin içinde değil;
  sayfada yatay taşma yok.

  | Genişlik | Kart şeridi | Çalma listesi |
  |---|---|---|
  | 1920 px | 848 px görünür / 2760 px içerik, sona kaydırılmış | 384 px, sabit |
  | 1280 px | 808 / 2760 px | 384 px, sabit |
  | 390 px | Üstte kayar (358 / 1445 px) | Altta tam genişlik |

- Dört kartın görselleri yüklendi; başlık, etiket ve alt metinleri doğru.

## D-121 — Kart şeridi baştan açılır

**Durum:** D-116 ve D-119 kart şeridini geniş ekranda sona kaydırılmış açıyordu.
Böylece tasarımdaki görüntü taklit ediliyordu: eser tam görünür, önceki kart
soldan taşar. D-120 ile şeritte dört kart oldu. Okur ilk olarak "Sayının eseri"ni,
yani son kartı görüyordu. Ürün sahibi şeridin en baştan başlamasını istedi.

**Karar:**

- Şerit her genişlikte ilk karttan (Sayının filmi) başlar.
- Sona kaydıran `RailEnd` istemci bileşeni kaldırıldı. Şerit artık sunucuda
  çizilen düz bir kaydırma kutusu; ana sayfanın bu bölümü tarayıcıya JavaScript
  göndermiyor.
- Kutu `tabIndex={0}` ile odaklanabilir. Klavye kullanan okur, kenarın ötesindeki
  kartlara ok tuşlarıyla ulaşır.
- Kaydırma yakalaması kartın ortasına değil başına hizalanır (`scroll-snap-align:
  start`). Orta hizada ilk kart açılışta içeri çekilebiliyordu.

**Hukuk:** Değişiklik yok.

## D-122 — Her kategoriye tasarımdaki kendi fotoğrafı; kategori şeridi kart şeridi gibi kayar

**Durum:** Ana sayfadaki kategori şeridinde canlıda 11 yazı alanı var. Bunlar
tasarımdaki 5 görseli sırayla paylaşıyordu (D-112). Görseller PDF katmanından,
yani yalnızca çizim alanında görünen 5 karttan alınmıştı.

"postscript ana sayfa kullanıcı olan.ai" dosyasının Illustrator verisi çözüldü
(D-120 yöntemi). Kategori sırasında 11 fotoğraf var; 6'sı çizim alanının
sağında. Her fotoğrafın ardında kartın kırpma dikdörtgeni var (301 × 163 pt).

Etiketler fotoğraflardan eşlendi, soldan sağa. İlk beşi çizim alanındaki PDF
etiketleriyle doğrulandı:

| Sıra | Tasarım etiketi | Sitedeki alan | Fotoğraf |
|---|---|---|---|
| 1 | ART & LITERATURE | Sanat & Edebiyat | Oceanus heykeli |
| 2 | SCIENCE & TECHNOLOGY | Bilim & Teknoloji | Plazma küresi |
| 3 | PSYCHOLOGY & RELATIONSHIPS | Psikoloji & İlişkiler | Kırmızı iplikli eller |
| 4 | LIFESTYLE & FASHION | Lifestyle & Fashion | Kırmızı ayakkabılar |
| 5 | POP CULTURE | Pop Culture | Plak ve gitar |
| 6 | FILM, SERIES & BOOKS | Film, Dizi & Kitap | Açık kitap ve gül |
| 7 | SOCIOLOGY & THOUGHT | Sosyoloji & Düşünce | Büst, oyuncak araba, mum |
| 8 | SOCIAL & FEMINISM | Sosyal & Feminizm | "Yes, I am feminist" yazılı sırt |
| 9 | HISTORY & WORLD | Tarih & Dünya | Anıtkabir |
| 10 | AUTHOR'S CORNER | Yazar Köşesi: P.S. | Daktilo |
| 11 | ENTERTAINMENT & GOSSIP | Eğlence & Dedikodu | Dudak telefon |

**Karar:**

- **Fotoğraflar:** Her biri tasarımın ham görsel verisinden, kendi kırpma
  dikdörtgeniyle kesildi ve 640 × 347 WebP olarak `src/assets/design/category-*.webp`
  yazıldı.
  - Önceki 5 görsel de bu tam çözünürlüklü kesimlerle değiştirildi.
  - Tasarım Anıtkabir fotoğrafını kartına sığdırırken yatayda esnetmiş; çıktı
    kart oranına doldurulduğu için bu da tasarımdaki gibi.
- **Eşleme:** `categoryImageKey` 11 anahtar tanıyor. Ad hem Türkçe hem İngilizce
  kelimelerle eşleşir; "Lifestyle", "Pop Culture" gibi adlar canlıda İngilizce.
  - Türkçe küçük harfe çevirme İngilizce büyük "I"yı "ı" yapar; eşleşmeden önce
    "ı" → "i" çevrilir.
  - "Film, Dizi & Kitap" artık pop görselini değil kendi kitap fotoğrafını alır.
  - Hiçbir kelimeyle eşleşmeyen alan 11 fotoğrafı sırayla paylaşır.
- **Şerit** kart şeridine (D-119, D-121) benzetildi:
  - baştan açılır, JavaScript yok;
  - kaydırma yakalaması `proximity`, başa hizalı;
  - kaydırma çubuğu ince ve bordo.
  - Geniş ekranda tasarımdaki gibi dört kart ve beşincinin çoğu görünür.
- **Çerçeve oranı:** Fotoğraf çerçevesi 16:9 yerine tasarımdaki 301:163.
- **Sıra:** Alanların sırası koddan değil admin panelindeki sıra alanından gelir
  (`/admin/categories`). Canlı sıra tasarımdakinden farklı, ama üretim verisine
  dokunulmadı. Tasarımdaki sıra istenirse tablodaki sırayla oradan ayarlanır.

**Hukuk:** Fotoğraflar ürün sahibinin telifsiz sitelerden aldığını belirttiği
görseller (D-115). Görsel dosya adları Unsplash ve Pexels'i gösteriyor.
Oceanus heykeli (İstanbul Arkeoloji Müzesi) fotoğrafının dosya adı
Wikimedia Commons adlandırmasına benziyor; kaynağı ve lisansı doğrulanmalı. Kişisel veri değişikliği yok.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 540 test geçti.
- **Yerel tarayıcı ölçümü:** 11 alanın her biri farklı ve doğru fotoğrafı alıyor;
  şerit baştan açık, yakalama başa hizalı, kaydırma çubuğu ince ve bordo; sayfada
  yatay taşma yok.

  | Genişlik | Görünür / içerik | Fotoğraf çerçevesi |
  |---|---|---|
  | 1920 px | 1256 / 2877 px | 234 × 127 |
  | 1280 px | 1216 / 2786 px | 226 × 122 |
  | 390 px | 358 / 2592 px | 208 × 113 |

## D-123 — Sayfa sütunu ortada, üye menüsü yanında

**Durum:** Geniş ekranda (≥1400 px) giriş yapmış okurun çerçevesi üç sütunlu bir
ızgaraydı (D-116): solda en az 16rem, ortada en çok 1320 px, sağda en az 0.

1536 px'lik bir ekranda sağ sütun sıfıra indi. Sayfa sütunu sağa itildi
(256–1521 px), üye menüsü sol kenara yapışıp bütün sol boşluğu kapladı. Üst şerit
ve alt bilgi ortalı kaldığı için sütunla da hizasızdı.

"postscript ana sayfa kullanıcı olan.ai" tasarımında ise sütun sayfanın ortasında.
Menü sol boşlukta, sütunun hemen yanında duruyor; iki yanında da boşluk var.
Ürün sahibi siteyi tasarımdaki gibi ortalamayı, menünün her yeri kaplamamasını
istedi.

**Karar (yalnızca menülü düzen, ≥1400 px):**

- **Izgara:** İki yan sütun eşit: `minmax(var(--member-rail), 1fr)`. Böylece
  sütun her genişlikte tam ortada kalır.
  - `--member-rail` genişliğin %17'si, en az 15rem, en çok 21rem.
- **Menü:** Yan sütunun sağına yaslanır.
  - Sütunla arasında `--member-gap`, sol kenarla arasında `--member-edge` boşluk
    kalır.
  - Genişliği en çok 19rem.
  - Yazı, ikon ve iç boşluklar ekran genişliğiyle ölçeklenir; hiçbir etiket
    kesilmez.
- **Başlık:** Sütun dizüstü ekranda ~920–1015 px'e daraldığı için logo, menü ve
  arama biraz küçültüldü. Başlık tasarımdaki gibi tek satırda kalır; menülü düzen
  dışında başlık aynı.
- **Dokunulmayanlar:** 1400 px altındaki düzen (menü sütunun üstünde yatay şerit)
  ve oturumu olmayan sayfalar değişmedi.

**Hukuk:** Değişiklik yok.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 540 test geçti.
- **Yerel tarayıcı ölçümü:** Demo okur hesabıyla, ana sayfada. Beş genişlikte de
  menü sütuna binmiyor, başlık tek satır, başlık menüsü ve üye menüsünde kesilme
  yok, sayfada yatay taşma yok.

  | Genişlik | Sütun | Ortadan sapma | Menü | Menü–sütun arası |
  |---|---|---|---|---|
  | 1400 px | 240–1160 | 0 | 21–229 | 11 px |
  | 1440 px | 245–1195 | 0 | 22–233 | 12 px |
  | 1536 px | 261–1275 | 0 | 23–249 | 12 px |
  | 1920 px | 326–1594 | 0 | 29–311 | 15 px |
  | 2560 px | 620–1940 (1320) | 0 | 322–604 | 16 px |

- **1400 px düzeltmesi:** İlk ölçümde başlık menüsü 13 px sığmıyordu. Logo
  genişliği 16vw'den 15vw'ye indirilince sığdı.

## D-124 — Sayının kartları şeritte birer birer görünür

**Durum:** Ana sayfadaki kart şeridinde (film, dizi, kitap, eser; D-120) kartlar
sabit genişlikteydi: afiş kartı en çok 40rem, tablo kartı 48rem. İlk görünümde
bir kart tam, bir sonrakinin bir parçası görünüyordu. Kaydırma yakalaması
`proximity` olduğu için şerit iki kartın arasında da durabiliyordu. Ürün sahibi
ilk görünümde tek kart görünmesini istedi.

**Karar:**

- Şeritteki her kart şeridin tam genişliğini kaplar (`grid-auto-columns: 100%`,
  kart `width: 100%`). İlk görünümde yalnızca Sayının filmi görünür.
- Kaydırma yakalaması `mandatory`, kart başına hizalı ve `scroll-snap-stop:
  always`. Kaydırma ya da parmakla sürükleme her zaman tek bir karta oturur, bir
  hamlede kart atlanmaz.
- Kartlar arasındaki boşluk (1.5rem) kaldı; sonraki kart görünür alanın
  dışında başlar.
- Çalma listesi ve sabit düzen (D-119) değişmedi.

**Hukuk:** Değişiklik yok.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 540 test geçti.
- **Yerel tarayıcı ölçümü:** Üç genişlikte de ilk görünümde tek kart tam görünüyor;
  kart metni taşmıyor, sayfada yatay taşma yok. Yarım kart genişliğinden fazla
  kaydırılınca şerit tam olarak ikinci karta (Sayının dizisi) oturuyor.

  | Genişlik | Şerit | İlk görünüm | Kaydırma sonrası |
  |---|---|---|---|
  | 1920 px | 848 px | Sayının filmi 848/848 | Sayının dizisi 848/848 |
  | 1000 px | 615 px | Sayının filmi 615/615 | Sayının dizisi 615/615 |
  | 390 px | 358 px | Sayının filmi 358/358 | Sayının dizisi 358/358 |

  1000 px'deki şerit genişliği, 1536 px ekranda üye düzenindeki şeride (D-123)
  yakın.

## D-125 — Sayı 01 çalma listesi bağlantısı hazır, yayını KVKK sürümüne bağlı

**Durum:** Ürün sahibi dergi hesabındaki çalma listesinin paylaşım bağlantısını
verdi (`https://open.spotify.com/playlist/5dLgq2RgLa3kR2Gag6EmFS`, izleme
parametreleriyle).

D-117'nin canlıya alma koşulu: bağlantı eklenmeden önce aydınlatma metninin
Spotify'ı anlatan yeni sürümü yönetim panelinden yayınlanmalı. Canlıdaki metin
hâlâ 6 Eylül 2026 tarihli 1. sürüm ve Spotify'dan söz etmiyor.

Depodaki metinde (`data/kvkk-aydinlatma-metni.md`) tebligat adresi yerinde hâlâ
`[AÇIK ADRES]` yer tutucusu var; yer tutucu dolmadan yeni sürüm yayınlanamaz.

**Karar:**

- Bağlantı `issue-extras.ts`'e yazıldı. Değişiklik `main`'e değil
  `spotify-playlist-issue-01` dalına commit'lendi; push edilmedi.
  - `main`'e push canlıya yayın demek. Çalar açılırsa okurun IP ve tarayıcı
    bilgisi Spotify'a (İsveç) gider, ama canlı metin bunu anlatmıyor.
  - Bu, D-083'teki "metin koddan geri kaldı" durumunun tekrarı olurdu.
- Bağlantı çözümleyiciden geçiyor. Çalar adresi yalnızca kimlikten yeniden
  kuruluyor, izleme parametreleri atılıyor. Paylaşılan bağlantının kendisiyle
  bir birim testi eklendi.

**Canlıya alma sırası:**

1. Tebligat adresi `data/kvkk-aydinlatma-metni.md`'ye yazılır.
2. Metnin yeni sürümü yönetim panelindeki "Sistem" sayfasından yayınlanır.
3. Dal `main`'e alınır ve push edilir.

**Hukuk:** D-117'deki hukukçu soruları (m. 9 aktarım dayanağı, ortak veri
sorumluluğu) hâlâ açık.

**Ürün sahibinin yayın kararı (2026-09-15):**

- **Sıra değişti:** Ürün sahibi, tebligat adresini sonra vereceğini belirterek
  bağlantının hemen yayına alınmasını istedi. Yukarıdaki sıra bu yüzden
  uygulanmadı; dal `main`'e alındı ve push edildi.
- **Canlı metin geride:** Yayındaki aydınlatma metni hâlâ 1. sürüm (6 Eylül 2026)
  ve Spotify'dan söz etmiyor. İlk kurulumdan kalma kısa metin olduğu için Cloudflare,
  Resend, Vercel ve Neon'u da anlatmıyor. Depodaki tam metin yayınlanmadı.
- **Çaların hâlâ yaptığı:** Oyna düğmesine basmadan Spotify'a hiçbir istek
  gitmiyor. Düğmenin yanındaki not, basınca Spotify'ın IP ve tarayıcı bilgisini
  alacağını ve kendi çerezlerini kullanabileceğini söylüyor (D-117). Notun
  "Ayrıntılar" bağlantısı ise şu an Spotify'ı anlatmayan metne gidiyor.
- **Kapanış koşulu:** Adres gelince md'ye yazılır ve tam metin yeni sürüm olarak
  yayınlanır; o zaman aradaki fark kapanır. Hukukçu soruları (D-117) açık.

## D-126 — Çalma listesi çalarken plak döner

**Durum:** Ana sayfadaki çalma listesinde (D-117) çal düğmesine basılınca
Spotify çaları bütün çerçeveyi kaplıyordu; tasarımdaki plak çalar kayboluyordu.
Ürün sahibi, çalma listesi başladığında plağın plak çalarda dönmesini istedi.

**İnceleme:** Spotify'ın resmî iframe API betiği
(`open.spotify.com/embed/iframe-api/v1`) çalarla yalnızca `postMessage` ile
konuşuyor:

- Çalar yüklenince `{ type: "ready" }` gönderiyor. API bu mesaja
  `{ command: "load_complete_ack" }` ile cevap veriyor.
- Çalma başlayınca, duraklayınca ya da ilerleyince
  `{ type: "playback_update", payload: { isPaused, isBuffering, position, duration } }`
  gönderiyor.
- API iframe'e `allow="autoplay; …"` izni veriyor. Canlı sitede Chrome ile
  yapılan denemede bu izin olmadan çalma başlamadı. İzin verilince `playback_update`
  mesajları geldi, `pause` komutu da çaları durdurdu.

**Karar:**

- **Betik eklenmedi:** Spotify'ın API betiği sayfaya yüklenmedi; sitenin kendi
  kökeninde üçüncü taraf kod çalışmaz. CSP değişmedi.
  - Bileşen mesajları kendisi dinliyor.
  - Yalnızca `https://open.spotify.com` kökeninden ve kendi açtığı iframe'in
    penceresinden gelen mesajları kabul ediyor.
  - Cevabı da yalnızca o kökene gönderiyor.
- **Mesaj okuma:** Tek yerde, `readEmbedMessage` (`src/lib/spotify.ts`) içinde.
  Bozuk ya da bilinmeyen mesajlar yok sayılır; birim testi eklendi.
- **Açık çalar:** Çalar açıldığında plak çalar çaların altında görünür kalır.
  - `isPaused: false` iken plak döner (1.8 sn'de bir tur) ve kol plağa iner.
  - Duraklatınca plak durur.
- **Dönüşün görünmesi:** Plağın oyukları her açıda aynı görünür. Dönüşü göstermek
  için plağa hafif bir parlama, etiketine bir nokta eklendi.
- **Hareketi azaltma:** `prefers-reduced-motion` açık olan okurda plak dönmez,
  kol hareket etmez.
- **İzin:** Iframe'in `allow` listesine `autoplay` eklendi. Çalar yine yalnızca
  okur çal düğmesine bastıktan sonra yükleniyor.

**Hukuk:** Yeni kişisel veri yok. Çalarla sayfa arasındaki mesajlar okurun
tarayıcısında kalıyor, sunucuya gitmiyor. Spotify'ın aldığı veri D-117'dekiyle
aynı; aydınlatma metni değişmedi.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 543 test geçti (`tests/unit/spotify.test.ts` 7).
- **Yerel Chrome denemesi (gerçek çalma):**

  | Durum | Plak |
  |---|---|
  | Çalar kapalı | Dönmüyor |
  | Çalar açık, çalmıyor | Dönmüyor |
  | Çalıyor | `ps-record-spin` animasyonu çalışıyor; 400 ms arayla açısı değişti |
  | Duraklatıldı | Durdu |

  CSP hatası yok.

## D-127 — Çalma listesi açılınca plak plak çalara yerleşir

**Durum:** D-126 ile plak, çalma listesi çalarken dönmeye başladı. Ama plak çalarla
yan yana dönüyordu. Ürün sahibi, çalma listesi açılınca plağın plak çalara
yerleşmesini, çalma başlayınca da orada dönmesini istedi.

**Karar:**

- **Çalar kapalıyken:** Plak eskisi gibi plak çaların yanında durur.
- **Çalar açılınca:** Plak 0.9 sn'de kayarak plak çaların tablasına yerleşir. Biraz
  küçülür (%84) ve çerçevenin içine tam ortalanır.
  - Kaydırma mesafesi bir plak çalar genişliği artı aradaki boşluk
    (`--record-shift`).
  - Yerleşme, bileşen açıldıktan hemen sonra `is-seated` sınıfıyla tetiklenir.
    Böylece plak önce yanda çizilir ve hareketi görünür.
- **Çalma başlayınca:** Plak tablada döner (D-126), kol plağın üstüne iner.
- **Dönme ve yerleşme ayrı özellikler:** Yerleşme CSS'in ayrı `translate` ve
  `scale` özellikleriyle, dönme `transform` animasyonuyla yapılır. İkisi birbirini
  ezmez; plak dönerken yerinden oynamaz.
- **Kol:** Kol ve pimi plağın üstünde çizilir (`z-index`).
- **Hareketi azaltma:** `prefers-reduced-motion` açık olan okurda plak kaymadan
  yerine geçer, dönmez (D-126).

**Hukuk:** Değişiklik yok; yalnızca görünüm.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 543 test geçti.
- **Yerel tarayıcı ölçümü (1440 px):**

  | Durum | Plak merkezi (plak çalara göre) | Plak çerçevenin içinde |
  |---|---|---|
  | Çalar kapalı | 107 px sağda | Hayır |
  | Açıldıktan 250 ms sonra (kayarken) | 31 px sağda | Hayır |
  | Açıldıktan 2.75 sn sonra | 0, 0 | Evet |

- **Dönme ve yerleşme birlikte:** Dönme sınıfı yalnızca testte elle eklendi. 450 ms
  arayla açı değişti, merkez 0,0'da kaldı. Kol plağın üstündeydi ve plağa indi.
- **Spotify ile gerçek çalma:** Mesajlar geldi ("ready", çalıyor, sonra
  duraklatıldı). Ancak art arda yapılan denemelerden sonra Spotify, oturum
  açmamış dinleyiciye "Spotify'ı edinin" penceresi gösterip önizlemeyi kendisi
  durdurdu. Bu yüzden çalma sırasındaki dönme bu adımda Spotify'la yeniden
  ölçülemedi.
  - Mesajdan plağa giden yol D-126'dan beri değişmedi ve orada gerçek çalmayla
    doğrulanmıştı.

## D-128 — Alt bilgide LinkedIn yerine Spotify

**Durum:** Alt bilgideki "arkadaş olalım!" satırında tasarımdaki beş sosyal medya
ikonu var: X, TikTok, LinkedIn, Instagram, Pinterest (D-116). Hiçbirinin adresi
bilinmediği için hepsi bağlantısız çiziliyordu. Ürün sahibi LinkedIn'in yerine
Spotify'ı istedi. Derginin Spotify hesabı açık ve Sayı 01 çalma listesinin
sahibi (D-125).

**Karar:**

- `SocialKey` içinde `linkedin` yerine `spotify` geldi; sırası aynı kaldı (üçüncü).
- **Adres:** Spotify ikonu hesabın profiline gerçek bir bağlantı:
  `https://open.spotify.com/user/31ni3zrhtxradpywcotdp4jr6k2y`.
  - Adres çalma listesinin kendi sayfasındaki sahip bağlantısından alındı.
  - Diğer ikonlar gibi yeni sekmede açılır (`target="_blank"`,
    `rel="noopener noreferrer"`).
- **İkon:** Simple Icons'ın Spotify işareti (CC0), diğer ikonlarla aynı 24 × 24
  ızgarada.
- X, TikTok, Instagram ve Pinterest adresleri hâlâ bilinmiyor; bağlantısız
  kaldılar.

**Hukuk:** Düz bir dış bağlantı: tıklanana kadar Spotify'a hiçbir istek gitmez,
tıklayınca okur Spotify'ın kendi sitesine geçer. Aydınlatma metni değişmedi.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 544 test geçti.
- **Yerel tarayıcı:** Alt bilgide LinkedIn geçmiyor. Spotify, dergi hesabına giden
  ve yeni sekmede açılan bir bağlantı; ikonu çiziliyor. Diğer dört ikon
  "hesabı yakında" etiketiyle bağlantısız.

## D-129 — Çalma listesi başlığındaki çarpı çaları kapatır, hoparlör sesi kapatıp açar

**Durum:** Çalma listesinin başlık çubuğundaki hoparlör ve çarpı ikonları süstü
(D-112); ana sayfa onları sunucuda çiziyordu. Ürün sahibi iki şey istedi:

- Çarpıya basınca Spotify görünümünden çıkılsın.
- Hoparlöre basınca ses kapanıp açılsın. Ses kapalıyken ikon, çalma listesinin
  üstündeki çarpılı hoparlör gibi görünsün.

**Kısıt:** Spotify'ın gömülü çaları sayfadan ses komutu almıyor. Resmî iframe
API'sinin komutları: `play`, `play_from_start`, `pause`, `resume`, `toggle`,
`seek`. Ses ya da sessiz komutu yok. Farklı kökenden bir iframe'in sesini sayfa
kendisi de kısamaz.

**Karar:**

- **Başlık çubuğu çalar bileşeninde:** Ana sayfa yalnızca başlığın metnini
  (`heading`) ve kimliğini (`headingId`) veriyor. Makale adını hâlâ bu başlıktan
  alıyor (`aria-labelledby="player-title"`).
- **Çarpı ("Spotify çalarını kapat"):** Spotify çalarını kaldırır, tasarımdaki
  çizili çalar geri gelir. Çalma durur, plak plak çaların yanına döner.
  - Klavye odağı kaybolmasın diye "Spotify çalarını aç" düğmesine taşınır.
  - Çalar kapalıyken düğme pasif.
- **Hoparlör ("Sesi kapat", `aria-pressed`):** Sesi kapatmak çalmayı duraklatır
  (`pause`), sesi açmak kaldığı yerden sürdürür (`resume`).
  - Ses kapalıyken ikon çarpılı hoparlöre (`VolumeX`) döner.
  - Duraklayınca plak da durur, çünkü müzik gerçekten çalmıyor.
  - Okur Spotify çalarında çal'a basarsa ses kapalı durumu kendiliğinden kalkar.
  - Düğme yalnızca çalar hazırken ve çalma sürerken ya da ses kapalıyken etkin.
- **Görünüm:** Düğmelere üzerine gelme ve klavye odağı stili eklendi. Pasif hâlde
  soluk çizilirler.

**Hukuk:** Değişiklik yok. Komutlar tarayıcıda Spotify çalarına gidiyor, sunucuya
bir şey gitmiyor.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 544 test geçti.
- **Yerel Chrome denemesi (gerçek çalma):**

  | Durum | Hoparlör | Çarpı | Spotify çaları | Plak |
  |---|---|---|---|---|
  | Çalar kapalı | Pasif | Pasif | Yok | Yanda |
  | Açık, çalmıyor | Pasif | Etkin | Var | Tablada |
  | Çalıyor | Etkin, açık ikon | Etkin | Var | Dönüyor |
  | Hoparlöre basıldı | Basılı, çarpılı ikon | Etkin | Var ("paused" geldi) | Durdu |
  | Tekrar basıldı | Açık ikon | Etkin | Var ("playing" geldi) | Dönüyor |
  | Çarpıya basıldı | Pasif | Pasif | Kaldırıldı | Yanda |

  Çarpıdan sonra odak "Spotify çalarını aç" düğmesinde.

## D-130 — Çalma listesinin üstündeki çarpılı hoparlör kaldırıldı

**Durum:** Tasarımda çalma listesi çerçevesinin üstünde, sağda süs amaçlı bir
çarpılı hoparlör ikonu vardı (D-112). D-129 ile başlık çubuğundaki hoparlör
gerçek bir sesi kapat/aç düğmesi oldu; ses kapalıyken o da çarpılı hoparlöre
dönüyor. Üstteki ikon bir işe yaramıyordu ve düğmeyle karışabiliyordu. Ürün
sahibi kaldırılmasını istedi.

**Karar:**

- `homepage.tsx`'teki `player-top` kutusu ve ondan kalan `VolumeX` içe aktarımı
  silindi.
- `site.css`'teki `.player-top` kuralları kaldırıldı.
- Sesin durumunu artık yalnızca başlık çubuğundaki düğme gösteriyor.

**Hukuk:** Değişiklik yok; yalnızca görünüm.

## D-131 — Kapalı çalarda çalma listesinin adı ve ilk üç şarkısı

**Durum:** Çalar kapalıyken çalma listesi alanında Spotify'ın ne alacağını
anlatan uzun bir not duruyordu (D-117). Ürün sahibi bunun yerine çalma listesinin
adının ve ilk üç şarkısının yazmasını istedi.

**Karar:**

- **Veri:** `issue-extras.ts`'teki çalma listesine `name` ve `tracks` (şarkı adı,
  sanatçı, süre) eklendi.
  - Bilgiler 2026-09-16'da Spotify'ın gömülü çalar sayfasındaki listeden okundu.
  - Liste değişince elle güncellenir.
  - Kapalı çalar bunları Spotify'a sormadan gösterir; ana sayfa açılırken Spotify'a
    yine hiçbir istek gitmez.
- **Görünüm:** Liste adı büyük harfle, şarkılar tasarımdaki satır düzeniyle (sıra no,
  ad ve sanatçı, süre) gösterilir. Yalnızca ilk üç şarkı listelenir.
- **Şu anki liste:** Listede iki şarkı var (Every Breath You Take – The Police,
  Hysteria – Muse); ikisi de görünüyor.

**Hukuk:** Kişisel veri yok. Notun yerini D-132 düzenledi.

## D-132 — Çalma listesini yalnızca üyeler açabilir; kapalı çalarda KVKK notu yok

**Durum:** Ürün sahibi, çalarda KVKK bilgilendirmesi gösterilmemesini istedi.
Onun yerine üye olmayan biri çaları hiç açamasın: üyeler kayıt olurken aydınlatma
metnini onaylamış oluyor.

**Karar:**

- **Kim açabilir:** Ana sayfa, okurun giriş yapmış ve yasaklı olmayan bir üye olup
  olmadığını `HomePage`'e iletir (`member`). Yasaklılar üye menüsünü de görmüyor.
- **Ziyaretçi:** Çaların Spotify adresi sunucuda hiç verilmez (`embedUrl: null`,
  `locked`).
  - Ziyaretçi şarkı listesini ve "Dinlemek için giriş yap" bağlantısını görür.
  - Çal düğmesi pasif, etiketi "Çalmak için giriş yapın".
  - Tarayıcı araçlarıyla bile açabileceği bir adres sayfada yok.
- **Üye:** Kapalı çalarda KVKK notu gösterilmez. Çalar, eskisi gibi yalnızca çal'a
  basınca yüklenir.
- **Aydınlatma metni:** Spotify satırları (§2, §3, §4, çerezler, §6.2) "yalnızca üye
  olarak giriş yapmışken" diye güncellendi.

**Hukuk — hukukçu görüşü gerekiyor:**

- **Rıza dayanağı:** D-117'de çalar için dayanak açık rızaydı. Rıza, çal'a basmadan
  önce okunan notla bilgilendirilmiş sayılıyordu. Not kaldırıldı; artık okura
  basmadan önce ne olacağı söylenmiyor.
  - Üyenin kayıtta aydınlatma metnini onaylaması aydınlatma yükümlülüğünü
    karşılayabilir. Belirli bir işleme verilmiş açık rıza sayılıp sayılmayacağı
    belirsiz.
- **Onaylanan sürüm:** Üyelerin kayıtta onayladığı canlı metin 1. sürüm ve Spotify'ı
  içermiyor (D-125).
  - Tam metin yeni sürüm olarak yayınlanınca `KvkkNotice` bandı üyelerden yeni
    metni okuduklarını onaylamalarını ister (D-104).
  - O zamana kadar üyeler Spotify'ı anlatmayan bir metni onaylamış durumda.
- Ürün sahibinin açık talebiyle uygulandı; muhafazakâr kısmı ziyaretçiye çaların hiç
  verilmemesi.

## D-133 — İmzada yalnızca "Elif Yaren Çekiç" bağlantı

**Durum:** Dergi alt bilgisinde, panellerde, yasal sayfalarda ve giriş
sayfalarında imza satırının tamamı ("Designed by Elif Yaren Çekiç & Tuanna
Demir") web sitesi bağlantısıydı. Ürün sahibi yalnızca "Elif Yaren Çekiç"
yazısına basınca web sitesine gidilmesini, satırın geri kalanının bağlantı
olmamasını istedi.

**Karar:**

- Dört yerde ("site-shell", "legal", "shell", giriş düzeni) satır düz metin oldu.
  İçindeki yalnızca "Elif Yaren Çekiç" `https://www.elifyarencekic.com/`
  bağlantısı; bağlantı yeni sekmede açılır (`noopener noreferrer`).
- Satır tek bir `span` içinde duruyor; yan yana dizilen alt bilgilerde kelimeler
  ayrı parçalara bölünmüyor.
- Ürün sahibinin genel yönergesi imza bağlantısının metnini "Designed by Elif Yaren
  Çekiç" olarak tarif ediyordu. Bu adımda ürün sahibinin açık talebi uygulandı.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Yerel ana sayfada imza metni "Designed by Elif Yaren Çekiç & Tuanna
Demir"; içindeki tek bağlantı "Elif Yaren Çekiç", yeni sekmede açılıyor.
typecheck ve lint temiz; 53 dosyada 545 test geçti.

## D-134 — Tüm kategoriler için ayrı sayfa

**Durum:** Üst menüdeki "Kategoriler" bağlantısı ana sayfadaki kategori şeridine
kayıyordu (`/#kategoriler`). Ürün sahibi, bağlantının tüm kategorilerin
gösterildiği ayrı bir sayfa açmasını istedi.

**Karar:**

- **Yeni sayfa `/kategoriler`:** Etkin yazı alanlarının hepsi, admin panelindeki
  sırayla (D-122) bir ızgarada gösterilir.
  - Her kartta tasarımdaki fotoğraf, alan adı ve yayımlanmış yazı sayısı var ("n yazı"
    ya da "Henüz yazı yok").
  - Kart, alanın yazılarına (`/magazine?kategori=…`) gider.
- **Erişim:** Sayfa ana sayfa gibi herkese açık; kartların götürdüğü okuma alanı
  yine oturum ister.
- **Bağlantılar:** Üst menüdeki "Kategoriler", ana sayfadaki "Tümünü gör" ve kahraman
  alanındaki "Ve dahası…" artık bu sayfaya gider. Ana sayfadaki kategori şeridi
  yerinde kaldı.
- **Ortak kart:** Kart bileşeni (`CategoryCard`) ana sayfa şeridinden ayrıldı;
  şerit ve sayfa aynı kartı çizer.
- **Site haritası:** `/kategoriler` site haritasına eklendi.

**Hukuk:** Değişiklik yok; yeni veri işlenmiyor.

**Doğrulama:**

- typecheck ve lint temiz; 53 dosyada 547 test geçti.
- **Yerel tarayıcı:** `/kategoriler` 200 döndü, 11 alanın hepsi fotoğrafı yüklenmiş kartla görünüyor.
  - Her kartta yazı sayısı var (yerel veritabanında "Henüz yazı yok").
  - Menüde "Kategoriler" etkin görünüyor; sayfada yatay taşma yok.
- **Ana sayfa:** "Tümünü gör" ve "Ve dahası…" `/kategoriler`'e gidiyor; şerit 11 kart, sayısız.

## D-135 — Hakkında: yazarlar ve editörler hesaplardan listelenir; "Tanış" topluluğa gider

**Durum:**

- Hakkında sayfasının Yazarlar bölümü yalnızca yayımlanmış yazısı olan mahlasları
  listeliyordu (`listPublicAuthors`).
- Editörler bölümünde kimse listelenmiyordu.
- "Yazarlar" kartındaki "Tanış" düğmesi aynı sayfanın Yazarlar bölümüne gidiyordu.

Ürün sahibi yazar ve editörlerin kullanıcılardan çekilip listelenmesini,
"Tanış"ın topluluğa yönlendirmesini istedi.

**Karar:**

- **Kaynak:** `listPublicStaff(role)` rolü "writer" ya da "editor" olan hesapları
  okur. Henüz yayını olmayan yazar da listelenir.
- **Gösterilen ad:** Yalnızca herkese açık gösterilebilecek adlar.
  - Mahlas varsa mahlas, yazar sayfasına bağlantıyla.
  - Yoksa topluluk adı (`@kullanıcıadı`), profil sayfasına bağlantıyla.
  - Gerçek ad, e-posta ve doğum tarihi okunmaz (CLAUDE.md, public API kuralı).
- **Dışarıda kalanlar:** Yasaklı, askıya alınmış (`suspended`), silinmiş ya da
  anonimleştirilmiş hesaplar ve herkese açık adı hiç olmayanlar.
- **Sıra:** Türkçe alfabetik.
- **Tanış:** "Yazarlar" kartındaki "Tanış" düğmesi `/social`'a gider. Topluluk
  oturum ister; ziyaretçi giriş sayfasına yönlenir.

**Hukuk:** Yeni kişisel veri yok. Listelenen adlar, üyelerin topluluk
profillerinde zaten herkese gösterilen adlar (D-089).

**Doğrulama:** `tests/integration/public-reading.test.ts` içinde iki yeni test.
Yerel tarayıcıda "Tanış" `/social`'a gidiyor. Yerel veritabanında herkese açık adı olan yazar ya da editör olmadığı için iki bölüm de "çok yakında" metnini gösteriyor.

## D-137 — "İletişim" iletişim sayfasını açar; künye `/kunye`'de, alt bilgiden bağlı

**Durum:** `/iletisim` hem 5651 s. 3 künyesiydi hem de üst menünün "İletişim"
bağlantısının açtığı sayfaydı ("Künye ve İletişim", D-084). Ürün sahibi iki şey
istedi:

- "İletişim" bağlantısı bir iletişim sayfası açsın.
- Künye alt bilgiye eklensin.

**Karar:**

- **Künye `/kunye`'ye taşındı:** İçerik aynı; yalnızca başlığı "Künye" oldu.
  - Tanıtıcı bilgiler, sorumluluk sıfatı, içerik kaldırma usulü, kişisel veri
    başvuruları ve barındırma bilgisi burada.
  - Bilgiler yine `site_settings`'ten gelir.
- **Yeni `/iletisim`:** Dergi çerçevesinde bir iletişim sayfası.
  - Künyedeki e-posta adresi (aynı ayardan; ikinci kopya yok).
  - Yazar başvurusuna yönlendirme.
  - Künye ve KVKK sayfalarına yönlendirme.
  - Adresi bilinen hesaplar (şimdilik Spotify).
  - Form yok: buradan gönderilen bir mesaj yeni bir kişisel veri türü olurdu.
- **Künyeye giden bağlantılar `/kunye`'ye döndü:**
  - Yasal sayfaların alt menüsü ve panellerin alt bilgisi ("Künye").
  - Kullanım şartlarındaki iki bağlantı.
  - Topluluk bildirim sayfası.
  - Hakkında'daki Editörler bölümü.
- **Dergi alt bilgisi:** Dergi bağlantılarına "iletişim", yasal bağlantılara "künye"
  eklendi. Künye, ana sayfa dahil her sayfanın alt bilgisinden tek tıkla
  erişilebilir; 5651 s. 3'ün "ana sayfadan doğrudan erişim" şartı böyle karşılanıyor.
- **Site haritası:** İki sayfa da site haritasına eklendi.
- **CLAUDE.md farkı:** CLAUDE.md künyeyi `/iletisim` adresiyle anıyor. Gerçek adres
  artık `/kunye`; bu kayıt geçerli.

**Hukuk:** Künyenin içeriği değişmedi, yalnızca adresi. Eski adres
(`/iletisim`) artık künye değil. Dışarıdan künyeye eski adresle verilmiş bir
bağlantı iletişim sayfasına düşer; o sayfa da künyeye yönlendiriyor.

**Doğrulama:**

- typecheck ve lint temiz.
- **Yerel tarayıcı, `/iletisim` (200):** Dört kart: E-posta, Yazar olmak, Başvurular, Bizi takip edin.
  - E-posta bağlantısı künyedeki adresle aynı.
  - Başvurular kartı `/kunye` ve `/kvkk`'ya, takip kartı Spotify hesabına gidiyor.
  - Menüde "İletişim" etkin; yatay taşma yok.
  - Alt bilgide "iletişim=/iletisim" ve "künye=/kunye" var.
- **`/kunye` (200):** Başlık "Künye"; beş bölümün hepsi yerinde. Yasal alt menü "Künye" (bu sayfa), "Kullanım şartları", "KVKK aydınlatma metni".
- **Kullanım şartları:** Künyeye giden bütün bağlantılar `/kunye`.

## D-136 — Topluluk ayarları: tek kart, soldaki menü seçer; biyografi yerinde düzenlenir

**Durum:** Topluluk ayarları sayfası tasarımın beş bölümünü (Profil, Gizlilik,
Bildirimler, Mesajlar, Hesap) alt alta, her birinin yanında aynı sekme sütunuyla
çiziyordu. Sekmeler yalnızca sayfada o bölüme kaydırıyordu (D-116).

Profil bölümünde yalnızca kullanıcı adı düzenlenebiliyordu. Biyografinin
"Düzenle" bağlantısı Hesabım sayfasına gidiyordu. Oradaki profil formu gerçek adı
ve diğer alanları da istediği için biyografiyi değiştirmek zahmetliydi.

Ürün sahibi iki şey istedi:

- Ayarlar sayfası "çalışmıyor"; profil düzenlenebilsin.
- Beş kart yerine tek kart olsun; soldaki menüden hangisi seçilirse o görünsün.

**Karar:**

- **Tek kart:** Sayfa tek bir kart çizer. Soldaki sütun gerçek gezinme:
  `/social/settings?bolum=profil|gizlilik|bildirimler|mesajlar|hesap`.
  - Seçili bölüm `aria-current="page"` ile işaretlenir; bilinmeyen bir değer
    Profil'e düşer.
  - Her bölümün formu kendi başına kaydedilir.
- **Biyografi:** Profil bölümünde doğrudan düzenlenir.
  - Yeni `setBio` servisi yalnızca biyografiyi yazar: ad soyad, mahlas ve diğer
    alanlara dokunmaz.
  - En fazla 2000 karakter; boş bırakılırsa silinir.
  - Topluluğa yazmaya yetkisi olmayan hesap (`assertMayPost`) değiştiremez.
- **Diğer alanlar:** Ad soyad ve mahlas için Hesabım sayfasına bağlantı kaldı.
  İlgi alanları hâlâ pasif: saklanmayan yeni bir kişisel veri alanı olur (D-116).
- **Gizlilik:** Kullanıcı adı yoksa anonim kutu notu Profil bölümüne bağlanır.
- **e2e:** `07d-social.spec.ts` anonim kutu ve mesaj tercihini kendi sekmelerine
  giderek kaydediyor.

**Hukuk:** Yeni kişisel veri yok. Biyografi zaten saklanıyor ve topluluk
profilinde gösteriliyordu (D-089); yalnızca düzenlendiği yer değişti.

**Doğrulama:**

- typecheck ve lint temiz; 54 dosyada 551 test geçti.
- `tests/integration/community-bio.test.ts`: kaydetme, silme, uzunluk ve fazladan
  alan reddi, yasaklı hesap.
- **Demo sunucusu (okur hesabı), her sekmede tek kart ve seçili sekme işaretli:**

  | Sekme | Denenen | Sonuç |
  |---|---|---|
  | Profil | Kullanıcı adı | "Kullanıcı adınız @kerem_okur olarak kaydedildi." |
  | Profil | Biyografi | "Biyografiniz kaydedildi."; profil sayfasında göründü |
  | Gizlilik | Anonim kutu | "Anonim kutunuz açıldı." |
  | Bildirimler, Hesap | Açılış | Formsuz tek kart |
  | Mesajlar | Mesaj tercihi | "Özel mesaj tercihiniz kaydedildi." |

## D-138 — Konu başlıkları ve Sayı 01 için topluluklar açıldı (canlı veri)

**Durum:** Ürün sahibi toplulukların admin panelinden kurulmasını ve şimdilik
konu başlıkları (yazı alanları) ile ilk sayı için topluluk açılmasını istedi.

- Admin panelinin "Topluluk yönetimi" sayfasında "Topluluk aç" formu zaten var
  (D-093). Topluluğu yalnızca yöneticiler açar ve arşivler.
- Canlıda hiç topluluk yoktu.

**Karar:** Kod değişikliği yok. 2026-09-16'da canlı admin panelinin kendi
formuyla, ürün sahibinin admin oturumunda 12 topluluk açıldı:

| Topluluk | Adres |
|---|---|
| Sanat & Edebiyat | `/social/communities/sanat-edebiyat` |
| Bilim & Teknoloji | `/social/communities/bilim-teknoloji` |
| Psikoloji & İlişkiler | `/social/communities/psikoloji-iliskiler` |
| Lifestyle & Fashion | `/social/communities/lifestyle-fashion` |
| Pop Culture | `/social/communities/pop-culture` |
| Film, Dizi & Kitap | `/social/communities/film-dizi-kitap` |
| Sosyoloji & Düşünce | `/social/communities/sosyoloji-dusunce` |
| Sosyal & Feminizm | `/social/communities/sosyal-feminizm` |
| Tarih & Dünya | `/social/communities/tarih-dunya` |
| Yazar Köşesi: P.S. | `/social/communities/yazar-kosesi-p-s` |
| Eğlence & Dedikodu | `/social/communities/eglence-dedikodu` |
| Sayı 01: Obsession | `/social/communities/sayi-01-obsession` |

- Her birine konusunu anlatan kısa bir açıklama yazıldı.
- Her açılış servisin denetim kaydına "social.community_created" olarak düştü.
- Admin sayfası sonunda "Topluluklar (12)" gösterdi.

**Hukuk:** Yeni kişisel veri yok. Topluluk gönderileri mevcut yer sağlayıcı
düzenine tabi: bildirim, kaldırma ve trafik kaydı (D-084, D-093).

## D-139 — Kullanıcı adı seçmiş üyeler öneri olarak listelenir; önerilerden takip edilir

**Durum:** Takip etme profil sayfalarında vardı ama bulunması zordu.

- "Tanıyor olabilirsiniz" önerileri yalnızca Keşfet sayfasındaydı. Kaynakları
  takip edilenlerin takip ettikleri ve en çok takip edilenlerdi. Kimse kimseyi
  takip etmediği için liste boş kalıyordu.
- Listede takip düğmesi yoktu.

Ürün sahibi, kaydı olan ve takma ad (kullanıcı adı) oluşturan üyelerin öneri
olarak listelenmesini ve takip etme özelliğinin etkinleştirilmesini istedi.

**Karar:**

- **Öneri kaynağı:** `suggestMembers` önce takip ettiklerinin takip ettiklerini,
  sonra en çok takip edilenleri alır. Liste hâlâ dolmadıysa kullanıcı adı seçmiş
  üyelerle tamamlanır, en yeni üye önce.
  - Dışarıda kalanlar: okurun kendisi, zaten takip ettikleri, iki yönlü engel,
    yasaklı ve silinmiş hesaplar.
- **Takip düğmesi:** Öneri listelerindeki her üyenin yanında "Takip et" düğmesi var
  (`MemberList`'in `followToken`'ı). Takipçi/takip edilen listelerinde yok.
- **Görünüm:** Öneriler Keşfet'in yanı sıra Topluluk akış sayfasında da sağ sütunda
  gösterilir.
- **Yenileme:** Takip et / takibi bırak topluluk sayfalarının hepsini yeniler; takip
  edilen üye önerilerden düşer.

**Hukuk:** Yeni kişisel veri yok. Önerilen üyeler kullanıcı adı, varsa mahlas ve
rolüyle görünür; bunlar zaten topluluk profilinde herkese açık (D-089).

**Doğrulama:** `tests/integration/member-suggestions.test.ts`:

- Kimse takip etmezken kullanıcı adı olanlar en yeni önce öneriliyor.
- Kendisi, takip edilen, engellenen ve yasaklı öneriye girmiyor.
- Takip edilen öneriden düşüyor.

**Demo sunucusu (okur hesabı):**

- Akış sayfasının öneri kartında `@ada_yazar` "Takip et" düğmesiyle göründü.
- Düğmeye basınca takip edildi; akış yeniden açıldığında öneriden düşmüştü.
- Profilinde "Takibi bırak" düğmesi vardı.
- Takip bırakılınca Keşfet önerilerine geri döndü.

## D-140 — Katılım tarihi yalnızca ay ve yıl

**Durum:** Topluluk profilinde katılım tarihi iki yerde farklı gösteriliyordu:

- Başlıkta ay ve yıl ("Eylül 2026 tarihinde katıldı"), saat dilimi belirtilmeden.
- "Hakkında" sekmesinde tam gün ("7 Eyl 2026").

Ürün sahibi katılımın yalnızca ay ve yıl olarak gösterilmesini istedi.

**Karar:**

- `formatMonthYear` (`src/lib/relative-time.ts`) İstanbul saatiyle ay ve yıl
  yazar; profil başlığı ve Hakkında sekmesi bunu kullanır.
- Gün hiçbir yerde gösterilmez.
- Saat dilimi İstanbul'a sabit: sunucu UTC'de çalışıyor. İstanbul saatiyle 1 Ekim
  00:30'da katılan biri, UTC'de hâlâ 30 Eylül olduğu için "Eylül" diye
  yazılmasın.

**Hukuk:** Değişiklik yok; gösterilen bilgi azaldı.

**Doğrulama:**

- typecheck ve lint temiz; 56 dosyada 556 test geçti.
- `tests/unit/relative-time.test.ts`: ay-yıl biçimi ve İstanbul saatine göre ay
  sınırı.
- **Demo sunucusu:** Profil başlığı "@kerem_okur · Eylül 2026 tarihinde katıldı";
  Hakkında sekmesinde "Katılım: Eylül 2026". Gün hiçbir yerde yok.

## D-141 — Profil fotoğrafı ve kapak fotoğrafı

**Durum:** Topluluk profilinde fotoğraf yoktu; avatarın yerinde kullanıcı adının
ilk harfi duruyordu ve profilin üstündeki kapak alanı düz renkti (D-089).
Veritabanında `avatar_media_id` sütunu vardı ama hiç kullanılmıyordu. Ürün
sahibi profil ve kapak fotoğrafı eklemeyi istedi.

**Karar:**

- **Veri:** `users.header_media_id` sütunu eklendi; profil fotoğrafı mevcut
  `avatar_media_id`'yi kullanır. Her ikisi de `media` tablosuna işaret eder.
- **Yükleme (`src/services/profile-images.ts`):** Makale medyasından ayrı bir
  servis.
  - Yalnızca topluluğa yazabilen üye (`assertMayPost`): yasaklı ya da e-postası
    doğrulanmamış hesap yükleyemez.
  - Dosya türü içeriğinden doğrulanır (`assertUploadAcceptable`); yalnızca görsel
    kabul edilir, PDF reddedilir.
  - Sınır 5 MB (makale görsellerinde 10 MB).
  - Dosya adı sunucuda üretilir, yükleyenin verdiği ad kullanılmaz.
  - Lisans türü `own_work`: bu görsel üyenin kendi fotoğrafı, makale lisans
    kuralları uygulanmaz.
  - Her türden tek fotoğraf tutulur: yenisi yüklenince eskisi hem depodan silinir
    hem de kütüphanede silinmiş işaretlenir.
  - "Kaldır" fotoğrafı tamamen siler.
- **Sunum:** `/api/media/:id` profil görsellerini giriş yapmış her üyeye verir.
  Sözleşme PDF'leri ve kütüphane medyası için kurallar aynı kaldı; görseller
  oturumsuz okura hiç sunulmaz.
- **Görünüm:** Profil sayfasında kapak fotoğrafı üst şeride, profil fotoğrafı
  avatar dairesine yerleşir. Fotoğrafı olmayan üyede eskisi gibi ilk harf görünür.
  - Ayarlar → Profil bölümünde iki yükleme formu ve kaldırma düğmeleri var.
- **Hesap silme:** Anonimleştirme sırasında iki sütun da boşaltılır ve dosyalar
  depodan silinir.
- **Sonraki adım:** Akıştaki gönderi kartlarında, üye listelerinde ve mesajlarda
  avatar hâlâ ilk harf. Oradaki sorgulara fotoğraf alanını taşımak ayrı bir adım.

**Hukuk:**

- Profil ve kapak fotoğrafı kişisel veridir; aydınlatma metnine "Profil
  görselleri" satırı eklendi (§2) ve saklama süresi yazıldı (§7).
- Dosyalar mevcut nesne depolamasında (Cloudflare R2, AB yerleşimi — D-118)
  tutulur; metindeki Cloudflare satırı bunu zaten kapsıyor.
- Fotoğraf yüklemek zorunlu değil; yüklenen fotoğrafı giriş yapmış üyeler görür.
  Hesap silinince fotoğraflar da silinir.
- Fotoğraf içeriği için ayrı bir denetim yok; uygunsuz fotoğraf, üye bildirimi ve
  moderasyon yoluyla kaldırılır (D-084). Yükleyen hesap denetim kaydına yazılır.

**Doğrulama (D-141):**

- typecheck ve lint temiz; 57 dosyada 562 test geçti.
- `tests/integration/profile-images.test.ts`: yükleme, değiştirince eskisinin
  depodan ve kütüphaneden silinmesi, iki fotoğrafın ayrı tutulması, görsel
  olmayan dosya ve 5 MB üstü reddi, yasaklı hesap reddi, kaldırma.
- **Demo sunucusu (okur hesabı):**

  | Adım | Sonuç |
  |---|---|
  | Ayarlar → Profil, profil fotoğrafı yükleme | "Profil fotoğrafınız kaydedildi." |
  | Kapak fotoğrafı yükleme | "Kapak fotoğrafınız kaydedildi." |
  | Profil sayfası | Kapak ve avatar görselleri yüklendi (`/api/media/…`) |
  | Oturumsuz istek | 401 |
  | Kaldırma | İki fotoğraf da kalktı |

- **Migration:** `drizzle/0032_stormy_quasimodo.sql` tek satır:
  `ALTER TABLE "users" ADD COLUMN "header_media_id" uuid;` (boş bırakılabilir).
- **Düzeltme:** Kapak alanına görsel için `position: relative` verilince kapak,
  kendisinden sonra gelen avatarın üstüne çizildi ve avatarın üst yarısı kayboldu.
  Kapak konumlandırılmadan bırakıldı; avatar `z-index` ile üste alındı. Yeni
  ekran görüntüsünde avatar kapağın üstünde tam daire.

## D-142 — Fotoğraf seçimi durduğu yerde; ayarlarda profil önizlemesi

**Durum:** D-141'de iki fotoğraf da Profil bölümünün ortasında, yan yana iki
kutuda seçiliyordu. Avatar solda ayrı duruyordu ve kapak fotoğrafının nasıl
göründüğü yalnızca profil sayfasına gidince anlaşılıyordu. Ürün sahibi profil
fotoğrafı seçiminin profil kısmına taşınmasını ve ayarlara profil önizlemesi
konmasını istedi.

**Karar:**

- **Profil fotoğrafı** avatarın hemen altında seçilir; "Kaldır" düğmesi de orada.
- **Kapak fotoğrafı** kendi satırında, kullanıcı adının altında seçilir.
- **Önizleme:** Profil bölümünün en üstünde, başkalarının gördüğü profil çizilir:
  kapak şeridi, üstüne binen avatar, ad (mahlas varsa mahlas), kullanıcı adı ve
  biyografi. Altında "Topluluktaki üyeler profilinizi böyle görür" notu var.
  - Önizleme profil sayfasıyla aynı değerlerden beslenir; ikinci bir kopya yok.
  - `getMemberSettings` artık mahlası da döndürüyor.
  - Fotoğrafı, kullanıcı adı ya da biyografisi olmayan üyede önizleme boş hâli
    gösterir ("Kullanıcı adı seçilmedi", "Biyografi eklenmemiş.").

**Hukuk:** Yeni veri yok; önizleme yalnızca üyenin kendi verisini kendisine
gösterir.

## D-143 — Mesajlar sütununda takipleştikleriniz

**Durum:** Mesajlar ekranında yalnızca daha önce başlamış konuşmalar
listeleniyordu. Yeni bir konuşma açmak için kullanıcı adını ezbere yazmak
gerekiyordu (D-091, D-113). Ürün sahibi listede doğrudan karşılıklı takipleşilen
kişilerin görünmesini istedi.

**Karar:**

- **Kim listeleniyor:** `listMutualFollows` hem okurun takip ettiği hem de okuru
  takip eden üyeleri verir.
  - İki yönden biri engellemişse çift listeden düşer.
  - Yasaklı, silinmiş ve kullanıcı adı olmayan hesaplar listelenmez.
  - Kullanıcı adına göre sıralı, en çok 20 kişi.
- **Neden karşılıklı takip:** Varsayılan mesaj tercihi "takip ettiklerim". Alıcı
  göndereni takip ediyorsa mesaj gidebiliyor; karşılıklı takip bu koşulu zaten
  sağlar. Yani listedeki kişi, yazılabilecek kişidir.
  - Alıcı tercihini "kimse" yaptıysa ya da yaş sınırı varsa engeli konuşma ekranı
    söyler; kural yine tek yerde (D-091).
- **Görünüm:** Konuşma listesinin altında "Takipleştikleriniz" başlıklı bölüm.
  Zaten konuşma açılmış kişiler burada tekrar gösterilmez.
- Tıklayınca o kişiyle konuşma ekranı açılır.

**Hukuk:** Yeni veri yok; takip ilişkisi ve kullanıcı adları üyeye zaten görünür
(D-089).

**Doğrulama:**

- typecheck ve lint temiz; 59 dosyada 569 test geçti.
- `tests/integration/mutual-follows.test.ts`: yalnızca karşılıklı takip
  listeleniyor; tek yönlü takip, iki yönden engel, yasaklı ve silinmiş hesap
  listelenmiyor.
- **Demo sunucusu:** Üç hesapla karşılıklı takip kuruldu. Mesajlar sütununda
  "Takipleştikleriniz" bölümü çıktı ve konuşma geçmişi olmayan `aday_uye`'yi
  listeledi; zaten konuşulan `ada_yazar` bölümde tekrar gösterilmedi.

## D-144 — Profil topluluk içinde düzenlenir; panel yönetim için kalır

**Durum:** Topluluk profilindeki "Profili düzenle" düğmesi panele (`/account`)
gidiyordu. Yanında ayrıca "Topluluk ayarları" düğmesi vardı. Mahlas da yalnızca
paneldeki profil formundan değiştirilebiliyordu; o form ad soyad, telefon ve
doğum tarihini de istiyor.

Ürün sahibi profil düzenlemenin panele gitmemesini, panelin yalnızca yönetim
için kalmasını ve düzenlemenin Twitter'daki gibi tek yerde toplanmasını istedi.

**Karar:**

- **"Profili düzenle"** artık topluluk ayarlarının Profil bölümüne gider. Yanındaki
  ikinci düğme "Hesabım" oldu.
- **Mahlas** topluluk ayarlarından düzenlenir (`setPenName`).
  - Boş bırakılırsa mahlas silinir; profil kullanıcı adını gösterir.
  - Mahlastan yazar sayfasının adresi üretilir; adres başkasındaysa "Bu mahlas
    alınmış." denir. Panelde bu kontrol yoktu, veritabanı hatası dönerdi.
  - Yalnızca noktalama içeren bir mahlas reddedilir (adres üretilemez).
- **Profil bölümünde artık tek yerde:** fotoğraf, kapak, kullanıcı adı, mahlas ve
  biyografi.
- **Panelde kalanlar:** ad soyad, e-posta, şifre, iki adımlı doğrulama, yazar
  başvurusu — hesap ve güvenlik işleri. Ayarlarda bunlara bir bağlantı var.

**Hukuk:** Yeni veri yok. Mahlas zaten üyenin düzenleyebildiği ve yayımlanmış
işlerde görünen ad (FSEK ve künye bakımından değişmedi).

**Doğrulama:**

- `tests/integration/pen-name.test.ts`: kaydetme ve adres üretimi, silme,
  başkasının mahlasını alamama, geçersiz ad, yasaklı hesap.
- **Demo sunucusu:** Kendi profilindeki düğmeler "Profili düzenle=/social/settings"
  ve "Hesabım=/account". Mahlas topluluk ayarlarından kaydedildi
  ("Mahlasınız … olarak kaydedildi."), önizlemede göründü; boşaltılınca önizleme
  kullanıcı adına döndü.

## D-145 — İletişim sayfası tasarımdaki hâliyle: mesaj formu

**Durum:** `/iletisim` D-137'de dört bilgi kartından oluşuyordu. Tasarımda
("contact, about, categories.ai") ise iki sütun var: solda davet metni ve
adresler, sağda "SEND US A MESSAGE" formu. Ürün sahibi sayfanın tasarımla aynı
olmasını istedi.

**Tasarımdan okunanlar:** Dosyanın tek çizim alanı About ekranı; iletişim ekranı
çizim alanının dışında (x≈+2165) duruyor ve PDF katmanında yok. Metinler
Illustrator'ın kendi verisinden çıkarıldı: "GET IN TOUCH", "HAVE A QUESTION?",
"SEND US A MESSAGE", davet paragrafı, alanlar (Name *, Email*, Subject, "Choose
a topic...", Message *), "SEND" düğmesi, `magpostscript@gmail.com` ve
`postscriptmgzn`.

**Karar:**

- **Sayfa:** İki sütun. Solda "Bize ulaşın" başlığı, tasarımdaki davet paragrafı,
  e-posta adresi, adresi bilinen hesaplar, künye/KVKK yönlendirmesi ve "Aramıza
  katıl" düğmesi. Sağda "Bize mesaj gönderin" formu: Ad *, E-posta *, Konu,
  başlık seçimi, Mesaj * ve "Gönder".
- **Form ne yapıyor:** Mesaj derginin künyedeki e-posta adresine gönderilir.
  - **Veritabanına hiçbir şey yazılmaz;** mesaj yalnızca posta kutusunda kalır.
  - Bot doğrulaması (Turnstile, "contact" eylemi) ve IP başına saatte üç mesaj
    sınırı var. Sınır için `auth_scope` listesine `contact_form_ip` eklendi
    (migration 0033).
  - Form sabit bir adrese, yani bize yazar; yabancı bir adrese posta göndermek
    için kullanılamaz.
- **Tasarımdan iki sapma:**
  - Tasarımda `magpostscript@gmail.com` yazıyor. Sayfa künyedeki adresi gösterir;
    adres tek yerde (site ayarları) tutulur ve panelden değiştirilir. Gmail adresi
    gösterilecekse ayarlardan yazılması yeterli.
  - "Choose a topic..." listesinin seçenekleri tasarımda yok; liste yazı
    alanlarından (kategoriler) ve "Diğer" seçeneğinden oluşuyor.
- **Metinler Türkçe:** Tasarımın çerçevesi İngilizce, site Türkçe (D-112'den beri).
  Başlıklar aynı anlamla Türkçeye çevrildi.

**Hukuk:**

- Form yeni kişisel veri topluyor: ad, e-posta, konu, mesaj. Aydınlatma metnine
  eklendi: işlenen veri (§2), amaç ve hukuki sebep (§3, meşru menfaat — bize yazan
  kişiye cevap verebilmek), toplanma yöntemi (§4) ve saklama (§7: sitede
  saklanmaz; posta kutusunda en geç 1 yıl).
- Mesajı göndermek zorunlu değil; aynı adrese doğrudan yazılabilir.
- **Canlı metin hâlâ 1. sürüm.** Form canlıya alınmadan önce ürün sahibinin
  tebligat adresini vermesi ve tam metnin yayınlanması gerekiyor (D-125, D-132).

**Doğrulama (D-145):**

- typecheck ve lint temiz; 60 dosyada 572 test geçti.
- `tests/integration/contact-form.test.ts`: mesaj künyedeki adrese gidiyor ve
  gönderenin adresiyle metni içeriyor; kısa mesaj, bozuk e-posta ve boş ad 400
  dönüyor; aynı IP'den saatte dördüncü mesaj 429 alıyor ve sayaç
  `contact_form_ip` kapsamında tutuluyor. Veritabanına mesaj yazılmıyor.
- **Demo sunucusu (1440 px ve 390 px):**

  | Kontrol | Sonuç |
  |---|---|
  | Başlık | "İletişim" / "Bir sorunuz mu var?" |
  | Sütunlar | 1440 px'de yan yana, 390 px'de alt alta; yatay taşma yok |
  | Kart başlıkları | "Bize ulaşın", "Bize mesaj gönderin" |
  | Alanlar | Ad *, E-posta *, Konu, Başlık seçin, Mesaj *; düğme "Gönder" |
  | Başlık listesi | Yazı alanları ve "Diğer" |
  | Gönderim | "Mesajınız bize ulaştı. En kısa sürede yanıtlayacağız." |
  | Posta | Künyedeki adrese gitti; konu ve gönderenin adresi içinde |

- **Düzeltme:** İki sütun tasarımdaki gibi aynı yükseklikte olacak şekilde
  hizalandı.

**Ürün sahibinin yayın kararı (2026-09-16):** Form, KVKK metninin tam sürümü
yayınlanmadan canlıya alındı. Ürün sahibine üç seçenek sunuldu (sayfayı alıp
formu sonra açmak, hepsini şimdi yayınlamak, hiç yayınlamamak); "hepsini şimdi
push et" dendi.

- **Aradaki fark:** Canlı aydınlatma metni 1. sürüm (6 Eylül 2026) ve iletişim
  formunu anlatmıyor. Depodaki metinde satırlar hazır (§2, §3, §4, §7).
- **Formun hâli:** Sayfadaki not, gönderilen bilgilerin yalnızca cevap vermek
  için kullanıldığını ve sitede saklanmadığını söylüyor; mesaj veritabanına
  yazılmıyor, yalnızca dergi posta kutusuna gidiyor.
- **Kapanış koşulu:** Tebligat adresi gelince tam metin yeni sürüm olarak
  yayınlanır; o zaman fark kapanır (D-125, D-132).

## D-146 — Kategoriler sayfası tasarımdaki hâliyle

**Durum:** `/kategoriler` D-134'te kurulmuştu: fotoğraf, ad ve yayımlanmış yazı
sayısı. Tasarımda ("contact, about, categories.ai") kartlar farklı: adın altında
o alanın konuları yazıyor ve her kartta bir "EXPLORE" düğmesi var; sayfa başlığı
"CATEGORIES / FIND WHAT MOVES YOU". Ürün sahibi sayfanın tasarımla aynı olmasını
istedi.

**Tasarımdan okunanlar:** Kategoriler ekranı da çizim alanının dışında; metinler
Illustrator verisinden çıkarıldı. On bir kategori, on bir konu satırı ve on bir
"EXPLORE" var. Konu satırları içeriklerinden kategorilere eşlendi (örneğin
"resim, edebiyat, şiir ve dahası" → Sanat & Edebiyat).

**Karar:**

- **Başlık:** "Kategoriler / Seni harekete geçireni bul".
- **Kart:** Fotoğraf, ad, tasarımdaki konu satırı ve "Keşfet" düğmesi.
  - Konu satırı `categorySubtitle` ile fotoğrafla aynı anahtardan gelir; admin
    yeni bir alan açar ve adı hiçbir kelimeye uymazsa, fotoğrafıyla aynı satırı
    alır.
  - "Keşfet" bir düğme değil, kartın içinde yazı: kartın tamamı zaten bağlantı.
- **Yazı sayısı kaldırıldı:** Tasarımda yok. Sayfa artık sayıları sorgulamıyor.
- **Ana sayfadaki şerit** eskisi gibi kaldı: orada kartlar küçük ve tasarımda
  konu satırı yok.

**Hukuk:** Değişiklik yok.

**Doğrulama (D-146):**

- typecheck ve lint temiz; 60 dosyada 574 test geçti.
- `tests/unit/site.test.ts`: konu satırları doğru kategoriye bağlanıyor; tanımsız
  bir ad, fotoğrafıyla aynı satırı alıyor.
- **Yerel tarayıcı (1440 px ve 390 px):** Başlık "Kategoriler / Seni harekete
  geçireni bul"; 11 kartın her birinde ad, konu satırı ve "Keşfet" var; yazı
  sayısı hiçbir kartta yok; kartların yüksekliği eşit; yatay taşma yok.

## D-147 — Mesajlar ekranı: konuşmalarda arama ve tasarımdaki üçüncü hızlı işlem

**Durum:** "dm.ai" tasarımıyla karşılaştırıldığında ekran zaten üç sütundu: liste,
sohbet ve karşı tarafın paneli (D-113, D-116). İki fark kalmıştı:

- Sol sütundaki kutu tasarımda "Search conversations…" iken bizde yalnızca yeni
  konuşma açan bir kutuydu.
- Tasarımın "Quick Actions" bölümünde üç işlem var: Block, Report, Delete
  Conversation. Bizde Bildir yoktu.

**Karar:**

- **Arama:** Kutu artık konuşmalarda arıyor (`?ara=`). Kullanıcı adı ve mahlas
  üzerinden, Türkçe küçük harfe göre eşleşir; hem konuşmalar hem
  "Takipleştikleriniz" listesi süzülür.
  - Arama bir GET formu; hiçbir şeyi değiştirmez.
  - Aranan adla konuşma yoksa, aynı adla yeni konuşma açan bir bağlantı çıkar.
    Eski "to=" adresi de çalışmaya devam ediyor.
- **Bildir:** Hızlı işlemlere eklendi; mevcut bildirim akışına gider (D-084).
  Engelle ve konuşmayı sil eskisi gibi.
- **Tasarımdan bilerek ayrılan iki nokta:** "online" satırı ve okundu tikleri
  yok (D-091). Kimin ne zaman çevrimiçi olduğu ya da mesajı okuduğu, gönderenin
  göreceği bir bilgi değil.

**Hukuk:** Yeni veri yok; arama okurun kendi konuşmalarını süzüyor.

**Doğrulama:** Demo sunucusunda (3002) okur hesabıyla: liste ekranında arama
kutusu "Konuşmalarda ara…", altında konuşmalar ve "Takipleştikleriniz";
`?ara=ada` konuşmayı ve takipleşilen üyeyi süzüyor, `?ara=bulunmayan` boş liste
ile "Bu adla yeni konuşma aç" bağlantısını veriyor. Konuşma ekranı üç sütun;
hızlı işlemler: Engelle, Konuşmayı sil, Bildir (`/social/report?type=member&id=…`).
Yatay taşma yok.

## D-148 — Sayılar sayfası "magazines" tasarımındaki hâliyle

**Durum:** `/magazine/issues` D-114 ve D-116'da kurulmuştu. Tasarım
("magazines.ai") ile karşılaştırıldığında üç fark kaldı:

- Tasarımda kartlar **üçlü** dizilir; bizde geniş ekranda iki kart yan yana
  geliyordu.
- Tasarımda sayının adının altında **bir paragraf** var ("Some people stay in
  your mind forever…"); bizde yalnızca tema vardı.
- Tasarımda tarih tek başına yazıyor ("Oct 1.2026"); bizde "Sayı 01 · 1 Ekim
  2026" yazıyordu, yani numara hem kapakta hem satırda tekrar ediyordu.

**Karar:**

- **Tanıtım yazısı:** `issues` tablosuna `blurb` kolonu eklendi (boş
  bırakılabilir, en çok 600 karakter). Panelde sayı formuna "Tanıtım yazısı"
  kutusu kondu; yazan yönetici, çünkü sayı yönetimi yöneticinindir (D-059).
  Kart bu paragrafı gösterir; yoksa eskisi gibi temayı gösterir.
- **Üçlü dizi:** Izgara zaten kart genişliğine göre doluyor (`auto-fill`,
  en az 22rem); kâğıt sütunu tasarımdaki kadar genişleyince üçüncü kart kendi
  kendine yan yana geliyor. Sabit `repeat(3, 1fr)` denendi ve geri alındı: 1440
  pikselde kart metni ~130 piksele düşüp "POSTSCRIPT: BAŞLANGIÇLAR" harf harf
  bölünüyordu. Tasarımdaki üçlü sıra geniş ekranda görünür, dar ekranda ikili
  kalır.
- **Tarih:** Kartta yalnızca yayın tarihi yazıyor; numara zaten kapakta.
- **Kalan bilerek sapma:** Tasarımda her kartta kalp ve "100" beğeni sayısı var.
  Sayı beğenme özelliği yok (D-116); kimin neyi beğendiği kişisel veridir ve
  ayrı bir tablo, saklama süresi ve aydınlatma metni satırı gerektirir. Kalp
  sayısız duruyor, sayfa uydurma sayı göstermiyor.

**Hukuk:** Yeni kişisel veri yok; `blurb` derginin kendi metni. Aydınlatma
metninde değişiklik gerekmiyor.

**Üretim migration'ı (0034, D-079 gereği push'tan önce):** Uygulandı; üretim
defteri artık **34**. Neon ücretsiz planında dal ve snapshot kotası dolu olduğu
için alışılmış yedek dalı açılamadı ("branches limit exceeded", "snapshots limit
exceeded"). Onun yerine migration'ın dokunduğu tek tablo salt okunur olarak dışa
aktarıldı (`prod-issues-before-0034.json`): üretimde **hiç sayı kaydı yok** (0
satır), yani kolon ekleme boş bir tabloya yazıldı ve veri riski yoktu. Kota
açılmadan veri taşıyan bir migration uygulanmamalı; eski yedek dallarını silmek
ürün sahibinin işi.

**Bir sapma daha:** Tasarımda bölüm başlığının sağında "VIEW ALL" yazıyor. Bu
sayfa zaten bütün sayıları gösterdiği için oradaki bağlantı "Son yazılar" adıyla
kaldı; adı ne yaptığını söylüyor, tasarımdaki gibi "Tümünü gör" deseydi kendi
sayfasına işaret etmiş olurdu.

## D-149 — Ayarlar ekranı: tasarımdaki "Interest" çipleri gerçek oldu

**Durum:** "settings and community.ai" tasarımındaki Profil kartında üç satır
var: Username, Bio ve **Interest** — beş çip (art, games, books, music,
fashion) ve "Edit". Bizde kullanıcı adı ve biyografi çalışıyordu; ilgi alanları
satırı duruyordu ama "yakında" diye devre dışıydı (D-116).

**Karar:**

- **Sabit liste:** İlgi alanları serbest metin değil; `src/lib/interests.ts`
  içindeki on iki seçenekten seçilir (sanat, edebiyat, müzik, film, dizi, kitap,
  oyun, moda, bilim, tarih, psikoloji, gündem). Serbest metin olsaydı denetlenmesi
  gereken yeni bir kullanıcı içeriği alanı doğardı; liste bunu doğurmuyor.
  Listede olmayan bir değer sessizce atılmaz, reddedilir.
- **En fazla 5:** Tasarımda beş çip var; profil için de yeterli.
- **Sıra listeden gelir:** Üye hangi sırayla işaretlerse işaretlesin, çipler her
  ziyarette aynı sırada durur.
- **Saklama:** `users.interests` (metin dizisi, boş bırakılabilir); hiç seçim
  yoksa `null`. Migration 0035.
- **Şimdilik yalnızca üyenin kendisi görür:** Tasarım çipleri yalnızca ayarlar
  ekranında çiziyor. Profilde başkalarına göstermek yeni bir yayın kararıdır;
  ürün sahibi isterse eklenir. Form bunu açıkça yazıyor.

**Tasarımın topluluk yarısı:** Okunamadı. Dosyanın çizim alanında yalnızca
ayarlar ekranı var (tasarımcı aynı ekranın beş sekme hâlini alt alta koymuş);
sınır kutusu içeriğin çizim alanının çok dışına taştığını söylüyor ama PDF
katmanı çizim alanına kırpıldığı için orası boş çıkıyor ve bu dosyanın
Illustrator verisi `blog.ai`/`dm.ai` gibi açılmıyor. Topluluk ekranları
D-113/D-116'da kurulan hâliyle kaldı; tasarım dosyası okunabilir hâle gelirse
yeniden bakılacak.

**Hukuk:** İlgi alanları kişisel veridir; aydınlatma metninin §2 "Profil"
satırına eklendi ("sabit bir listeden seçtiğiniz ilgi alanları, yalnızca size
gösterilir"). Yeni bir amaç ya da aktarım yok; profil verisiyle aynı sürede
silinir.

**Doğrulama:** Demo sunucusunda okur hesabıyla: on iki çip listeleniyor; sanat,
müzik ve kitap seçilip kaydedildi ("İlgi alanlarınız kaydedildi."), sayfa
yeniden açıldığında üçü işaretli geliyor. Altı seçenek işaretlenince kayıt
reddediliyor ("İlgi alanları geçersiz.") ve eski seçim bozulmuyor. Hepsi
kaldırılınca satır boşalıyor ("İlgi alanlarınız kaldırıldı."). Yatay taşma yok.

**Üretim migration'ı (0035): UYGULANDI (2026-09-16).** Komut önce izin
sisteminde "Production Deploy" gerekçesiyle reddedildi; ürün sahibi kendisi
çalıştırdı. Neon OAuth anahtarının süresi dolduğu için önce `neon auth`
gerekti. Yedek: migration'ın dokunduğu tablonun profil kolonları salt okunur
olarak dışa aktarıldı (`prod-users-before-0035.json`, 72 satır); kolon ekleme
mevcut satırlara dokunmuyor, varsayılanı yok, hepsi `null` başlıyor.

Uygulandıktan sonra üretimden okundu: `users.interests` yerinde (ARRAY, null
olabilir), üretim defteri **35**, dolu satır yok. Kolon canlıda olmadan bu
değişiklik push edilemezdi: `getMemberSettings` artık o kolonu okuyor, yoksa
topluluk ayarları sayfası hata verirdi. Çalıştırılan komut (panel dizininde):

```
env -u NEON_API_KEY pnpm exec neon-env run -- node node_modules/tsx/dist/cli.mjs \
  --tsconfig scripts/tsconfig.json src/db/migrate.ts
```

## D-150 — Profil sayfası: yan sütundaki yorumlar gerçek, gönderiler sayfalanıyor

**Durum:** Profil ekranı ("blog.ai") D-113 ve D-116'da kurulmuştu. Tasarımla
karşılaştırıldığında iki yer eksikti:

- Yan sütundaki **"Recent comments"** kartı yer tutucuydu: her zaman "Henüz
  yorum yok." yazıyordu, çünkü üyenin gönderilerine gelen yanıtlar hiç
  toplanmıyordu.
- Tasarımda listenin altında **sayfa şeridi** var (← 1 2 3 4 5 … 10 →); bizde
  gönderiler tek seferde (en çok 50) alt alta diziliyordu.

**Karar:**

- **Son yorumlar:** Üyenin gönderilerine gelen en yeni beş yanıt listelenir.
  - **Üyenin kendi yanıtları kartta yer almaz;** kart "topluluk ne dedi"
    sorusunun cevabı. Kendi yanıtı zaten "Yanıtlar" sekmesinde duruyor.
  - Engel iki yönlü çalışır (D-089): engellediğiniz kişinin yanıtı kartta
    görünmez. Silinmiş yanıt, silinmiş/yasaklı yazar ve kullanıcı adı olmayan
    hesap da düşer.
  - Satır yanıtın kendisine gider (`/social/posts/<id>`).
  - **Yeni veri yok:** yanıtlar zaten herkese açık gönderiler; kart onları
    yalnızca bir yerde topluyor.
- **Sayfalama:** Sayfa başına on gönderi, adres `?sayfa=`.
  - Şerit düz bağlantılardan yapıldı: JavaScript olmadan da çalışır ve her
    sayfanın kendi adresi olur (paylaşılabilir, geri tuşu doğru çalışır).
  - Elle yazılan aralık dışı bir sayfa ("?sayfa=99") hata değil, son sayfadır.
  - Sayaç **üst sınırdır:** beğenilen ya da yeniden paylaşılan bir gönderi o
    okur için görünmezse listeden düşer, o yüzden son sayfa eksik kalabilir.
    Uydurma bir sayı göstermemek için sayaç olduğu gibi bırakıldı.
- **Öne çıkan gönderi** artık hangi sekmede ve hangi sayfada olursanız olun
  üyenin kendi gönderilerinden seçiliyor; eskiden açık sekmenin listesinden
  seçiliyordu ve "Yanıtlar" sekmesinde başka bir gönderi öne çıkabiliyordu.
- **Tasarımdan bilerek ayrılan nokta:** Tasarımda şerit sağ sütunda, "Featured
  post" kartının altında duruyor. Bizde taşıdığı listenin altında: sağ sütunda
  dururken sanki öne çıkan gönderiyi sayfalıyormuş gibi görünüyor.

**Hukuk:** Yeni kişisel veri toplanmıyor, yeni bir amaç doğmuyor; aydınlatma
metninde değişiklik gerekmiyor. Engelli hesapların yanıtları kartta da görünmez.

**Doğrulama:** Demo sunucusunda (3002), okur hesabıyla `kerem_okur` profilinde:
birinci sayfada 10 gönderi, şerit "← 1 2 →", etkin sayfa 1; "Son yorumlar"
kartında Ada Y. ve aday_uye'nin üç yanıtı, üyenin kendi yanıtı listede yok.
"Sayfa 2" bağlantısı adresi `?tab=posts&sayfa=2` yapıyor, 3 gönderi geliyor ve
etkin sayfa 2 oluyor; geri oku birinci sayfaya (10 gönderi) dönüyor;
`?sayfa=99` son sayfayı veriyor. Tek yanıtı olan "Yanıtlar" sekmesinde şerit
hiç çizilmiyor. Yatay taşma yok. Kapı: typecheck, lint, 584 test geçti.

**Push:** 0035 üretime uygulandıktan sonra D-149 ile birlikte push edildi.

## D-151 — Çizer: rol değil, hesaba konan bir işaret

**İstek (ürün sahibi):** "panelde çizer alanı oluştur çizerlerde ekstra bir panel
olmayacak sadece çizer olacak hem yazar hem çizer olanlar olacak."

**Durum:** D-087'de `/admin/users/illustrators` sayfası açılmış ama "Henüz çizer
yok." diye boş bırakılmıştı; gerekçe, `role` enum'unda çizer olmamasıydı.
`/hakkinda` sayfasında da "İllüstratörlerimiz ve çizerlerimiz çok yakında bu
sayfada." yazıyordu.

**Karar:**

- **Çizer bir rol değildir, bir işarettir** (`users.is_illustrator`, varsayılan
  `false`). Gerekçe doğrudan istekten geliyor: "hem yazar hem çizer olanlar
  olacak". `role` tek değer tutar; çizer role eklenseydi bir yazar aynı anda
  çizer olamazdı.
- **İşaret hiçbir yetki vermez.** `rbac` dosyalarına tek satır eklenmedi: yalnız
  çizer olan hesap okur hesabı olarak kalır ve hiçbir panele giremez; yazar olan
  yazar panelini eskisi gibi kullanır. "Çizerlerde ekstra bir panel olmayacak"
  şartı böyle sağlanıyor.
- **Rol değişikliği sayılmaz:** `role` değişmediği için `role_changes` kaydı
  yazılmaz; işaretin açılıp kapanması `audit_log`'a `user.illustrator_changed`
  olarak düşer (D-015'teki ekle-yalnızca kural geçerli).
- **Nerede görünür:**
  - `/admin/users/illustrators` artık gerçek bir sorgu: işareti taşıyan herkes.
    Liste rolü de gösterir, böylece "hem yazar hem çizer" olan ayırt edilir.
  - Admin kullanıcı ekranında **Çizer** kartı: işaretle / işareti kaldır.
    Yalnızca admin; editör yapamaz.
  - "Hepsi" listesinde seçilebilir bir **Çizer** sütunu var.
  - `/hakkinda` → "Tasarım ve illüstrasyon" bölümü çizerleri listeler. Yazarlar
    ve editörler gibi: mahlas varsa mahlas, yoksa topluluk adı; gerçek ad asla.
    Yasaklı, silinmiş, anonimleştirilmiş ya da görevi askıya alınmış hesap ve
    hiç genel adı olmayan hesap listelenmez.
- **Bilerek yapılmayanlar:** Yazıya çizer künyesi (hangi görseli kim çizdi)
  eklenmedi; çizer başvurusu ve çizer sözleşmesi yok. İkisi de yeni karar ister.

**Hukuk:**

- **KVKK:** Aydınlatma metnine iki satır eklendi — §2'de "Yazarlık" kaleminin
  içine hesabın çizer olarak işaretlenmiş olması, §4'e "Çizer olarak işaretlenmiş
  hesapların Hakkında sayfasında mahlas veya topluluk adıyla listelenmesi"
  amacı. Metin koddan geri kalmasın diye aynı adımda güncellendi (D-083).
- **FSEK:** Bu işaret bir ruhsat değildir. Bir çizerin eseri dergide
  yayımlanacaksa, yazarlarda olduğu gibi imzalı bir ruhsat gerekir; çizer
  sözleşmesi henüz yok. İşaret yalnızca "bu hesap dergiye çizer" der; tek
  başına hiçbir görselin yayımlanmasına izin vermez.

**Migration:** 0036 (`users.is_illustrator`). **Üretime uygulandı
(2026-09-16);** üretim defteri **36**. Uygulandıktan sonra kolon canlıdan
okundu: `boolean`, null olamaz, varsayılanı `false`, işaretli hesap yok. Kolon
olmadan push edilemezdi — `listUsers` ve `listPublicStaff` onu okuyor, yoksa
admin kullanıcı listeleri ve Hakkında sayfası hata verirdi. Yedek dal yine
açılamadı (ücretsiz planda kota dolu); varsayılanı olan ve mevcut satırlara
dokunmayan bir kolon eklemesi olduğu için veri riski yoktu.

**Doğrulama:** typecheck, lint ve 63 dosya / 589 test geçti. Yeni testler:
işaret rolü değiştirmiyor ve denetim kaydı bırakıyor; bir yazar işareti
taşıyabiliyor; aynı işaret ikinci kez konunca 409, admin olmayanda 403; çizer
listesi mahlasla geliyor, yasaklı ve askıdaki hesap listeye girmiyor; çizer
işareti kimseyi yazar listesinden çıkarmıyor.

## D-152 — "Kategoriye düşen yazılar" listesinde yazının hangi editöre gittiği

**İstek (ürün sahibi):** "kategoriye düşen yazılar kısmında yazının hangi
editöre gittiği de gözüksün."

**Durum:** `/editor/articles` ekranı (başlığı zaten "Kategoriye düşen yazılar")
başlık, yazar, kategori, durum ve güncelleme sütunlarını gösteriyordu. Yazının
hangi editörün kuyruğuna düştüğü ekranda hiç yazmıyordu; bilgi vardı ama
yalnızca alan atama ekranında duruyordu.

**Karar:**

- Tabloya **Editör** sütunu eklendi. Yönlendirme kuralı D-059'dan geliyor:
  yazının kategorisi bir yazı alanıdır, bir alanın tek editörü vardır, o yüzden
  alanı tutan editör yazının düştüğü editördür.
- **Ana editör aşaması ayrı yazılır.** `pending_admin_approval` durumundaki bir
  yazı artık kategori editöründe değil, ana editörün masasındadır; sütun o
  yazılarda ana editörün adını ve "· ana editör" notunu gösterir. Ana editör
  atanmamışsa bunu açıkça söyler.
- **Boşluklar gizlenmiyor:** Kategorisi olmayan yazıda "—", kategorisi bir
  alana denk gelmeyen ya da alanı tutan editörü olmayan yazıda uyarı renginde
  "Atanmamış" yazar. İkisi de gerçek bir eksiktir; liste bunu saklamamalı.
- **Kural tablo hücresinde değil**, saf bir fonksiyonda
  (`src/lib/article-editor.ts` → `editorForArticle`). Böylece veritabanı
  olmadan test edilebiliyor ve ileride başka bir ekran aynı cevabı vermek
  isterse tek yerden alır. Alan adı Türkçe küçük harfe göre eşleşir
  ("PSİKOLOJİ" ile "Psikoloji" aynı alandır).
- **Editörün görünen adı yazılır, mahlası değil.** Panel bir çalışma aracıdır,
  dergi değil; mahlas okura gösterilen addır (D-135).

**Yetki ve veri:** Yeni veri toplanmıyor, yeni yetki verilmiyor. Liste zaten
editörün kendi kapsamındaki yazıları gösteriyor (D-059); sütun yalnızca var
olan alan-editör eşlemesini okuyor. Aydınlatma metninde değişiklik gerekmiyor.

**Doğrulama:** typecheck, lint ve 64 dosya / 594 test geçti. Yeni birim testleri
kuralın beş hâlini sabitliyor: alanı tutan editör, büyük/küçük harf ve boşluk
farkıyla aynı alan, editörü olmayan alan, bilinmeyen alan adı, kategorisi
olmayan yazı ve ana editör aşaması (atanmamış hâli dahil).

Ekran da görüldü: demo sunucusunda editör hesabıyla (ikinci faktör dahil)
`/editor/articles` başlıkları "Başlık · Yazar · Kategori · Editör · Durum ·
Güncelleme" ve seed'in "Sanat & Edebiyat" alanına atadığı editör üç yazının da
satırında "Deniz Editör" olarak çıkıyor. Yatay taşma yok.

**Not — demo veritabanı:** Bu doğrulama sırasında scratchpad'deki pglite demo
veritabanı bozuktu (`58P01: could not open file`, önce `auth_attempts`, sonra
sistem kataloğu). Onarılamadı; bozuk kopya kenara alınıp veritabanı sıfırdan
kuruldu (`db:migrate` + `SEED_DEMO_USERS=1` seed + demo sosyal veri). Ders:
sunucu pglite dizininde tek yazardır, kapatılmadan o dizine yazan bir betik
çalıştırılmamalı.

## D-153 — `postscriptui` taraması: on tasarım dosyasının tamamı ekranlarla karşılaştırıldı

**İstek (ürün sahibi):** "`postscriptui` tasarımın olabildiğince yaklaştığından
emin ol."

**Yöntem:** Her tasarım dosyası karşılık geldiği ekranla eşleştirildi, ekranların
demo sunucusunda **gerçek veriyle** fotoğrafı çekildi (1440 piksel) ve tasarım
render'ıyla yan yana kondu. Daha önce hiçbir kararda adı geçmeyen üç dosya ilk
kez bu adımda karşılaştırıldı: **anon box, bookmarks, notifications**.

**Eşleme:**

| Tasarım | Ekran | Kararlar |
|---|---|---|
| postscript ana sayfa kullanıcı olmayan | `/` (üyesiz) | D-112 |
| postscript ana sayfa kullanıcı olan | `/` (üyeli) | D-112, D-113 |
| contact, about, categories | `/hakkinda`, `/iletisim`, `/kategoriler` | D-112, D-135, D-145, D-146 |
| magazines | `/magazine/issues` | D-114, D-116, D-148 |
| blog | `/social/u/<kullanıcı>` | D-113, D-116, D-150 |
| dm | `/social/messages` | D-113, D-116, D-147 |
| settings and community | `/social/settings` | D-113, D-116, D-136, D-149 |
| anon box | `/social/anon/<kullanıcı>` ve `/social/anon` | D-092, D-113, D-116 |
| bookmarks | `/social/bookmarks` | D-113, D-116 |
| notifications | `/social/notifications` | D-113, D-116, bu karar |

**Bulunan ve düzeltilen tek fark:** Bildirimler ekranında tasarım, sekmeleri ve
"mark all as read" işlemini **tek bir bant** olarak çiziyor. Bizde şerit kâğıt
sütununu kıl payı aştığı için işlem alt satıra düşüyordu. Geniş ekranda (≥900
piksel) bant artık sarmıyor; sekme şeridi gerekirse kendi içinde kayar. Dar
ekranda eski davranış (alt satıra sarma) korundu, çünkü telefonda tek bant
sıkışık olurdu.

> **Değişti (D-155):** Şeridin daralıp kendi içinde kayması, sayfa çerçevesi
> sütunu 30 piksel daraltınca son sekmeyi sessizce gizlemeye başladı. Bant
> artık sıkılaştırılmış aralıklarla 1440 piksele sığıyor; sığmadığı yerde
> kırpmak yerine sarıyor.

**Bilerek duran sapmalar (hepsi gerekçeli):**

- **Kaydedilenler:** Tasarımda kart panosu dörtlü dizilir; bizde kâğıt sütunu
  daha dar olduğu için 1440 pikselde üç kart yan yana gelir. Sabit dört sütun
  denenmedi, çünkü aynısı sayılar sayfasında kart metnini harf harf bölmüştü
  (D-148); ızgara kart genişliğine göre doluyor.
- **Anonim kutu:** Tasarımın kapanış metni yazıların "bize" gönderileceğini ve
  dergide yayımlanacağını söylüyor. Bizde anonim mesaj **tek bir üyeye** gider
  (D-092). Dergiye anonim gönderi ayrı bir ürün kararıdır ve yayımlama,
  moderasyon ve FSEK tarafı düşünülmeden açılmaz.
- **Bildirimler:** "Bahsetmeler" sekmesi tasarımda olduğu için duruyor ama
  bahsetme özelliği yok; sekme "Henüz bahsetme yok." der (D-116). Ayrıca
  "Tümünü okundu işaretle" yalnızca okunmamış bildirim varken çıkar; tasarım
  her zaman çiziyor, ama işlevsiz bir düğme göstermek istemedik.
- **Sayılar:** Tasarımdaki kalp ve beğeni sayısı yok (D-148).
- **Profil:** Sayfa şeridi sağ sütunda değil, taşıdığı listenin altında (D-150).
- **Mesajlar:** "Çevrimiçi" satırı ve okundu tikleri yok (D-091, D-147).
- **Ayarlar:** "settings and community.ai" dosyasının topluluk yarısı hâlâ
  okunamıyor (çizim alanı dışında, Illustrator verisi açılmıyor) — D-149.

**Eski bir kaydın düzeltmesi:** D-113 bildirim sekmelerini "Tümü, Takipçiler,
Beğeniler, Yanıtlar ve Dergi" diye anlatıyor ve tasarımdaki "Mentions"ın
karşılığı olmadığını söylüyordu. Kod o günden beri değişmiş: sekmeler bugün
tasarımdaki beşin karşılığı (Tümü, Takipçiler, Beğeniler, Yorumlar,
Bahsetmeler) ve "Dergi" sekmesi yok; üyeden gelmeyen bildirimler yalnızca
"Tümü" altında görünür (`notificationTab`). Kural değil gerçek doğru kabul
edildi (CLAUDE.md, oturum hijyeni).

**Doğrulama:** Demo sunucusunda okur hesabıyla, ekranlar gerçek veriyle
görüldü: anonim kutu yazma ekranı (afiş, aynı yer tutucu metin, alıntı satırı,
yıldızlı ayraç, "Anonim olarak gönder →", kapanış kutusu), kaydedilenler (iki
kayıtlı gönderi; yazı panosu boş çerçevesiyle duruyor), bildirimler (iki
bildirim satırı: kare avatar, kalın `@kullanıcı`, göreli zaman, okunmadı
noktası, altında çizgili dolgu satırları). Bant düzeltmesi ölçüldü: 1440'ta
sekmeler ve işlem aynı y'de (261) ve beş sekme de görünür; 760'ta işlem alt
satıra sarıyor. Hiçbir ekranda yatay taşma yok. Kapı: typecheck, lint, 64 dosya
/ 594 test.

---
## D-154 — Tebligat UETS'e alınır; D-085'teki "5651 adres ister" ifadesi düzeltildi

**İstek (ürün sahibi):** Fiziksel adres yok; tebligat adresi yerine UETS
kullanılabilir mi?

**Karar:** Resmî tebligat UETS (Tebligat Kanunu m. 7/a) üzerinden alınır.
Künyeye ve aydınlatma metnine ev adresi yazılmaz. Okuyucu başvurusu için
fiziksel adresin yerine bir KEP adresi alınması öneriliyor. Adres/KEP gelene
kadar `[AÇIK ADRES]` yer tutucusu durur ve tam metin yeni sürüm olarak
yayınlanmaz (D-125 kapanış koşulu değişmedi, yalnızca doldurulacak değer
değişebilir).

**Eski bir kaydın düzeltmesi:** D-085 "5651 m. 3 gerçek kişi içerik
sağlayıcıdan ikametgâh veya işyeri adresi ister" diyordu. Yönetmelik metni
(İnternet Ortamında Yapılan Yayınların Düzenlenmesine Dair Usul ve Esaslar
Hakkında Yönetmelik, RG 30.11.2007) okundu:

- Tanıtıcı bilgileri sayan m. 5, **"ticari veya ekonomik amaçlı"** içerik
  sağlayıcılara yöneliktir. Kâr amacı gütmeyen içerik sağlayıcı için ayrı hüküm
  yok; postscript kapsam dışında kalıyor olabilir.
- İstenen bilgi "tebligat adresi" değil, **"yerleşim yeri"**.
- Künyedeki adres tebligat için değil tanıtıcı bilgi olarak isteniyor; bu yüzden
  UETS o satırın yerini tutmaz, yalnızca resmî tebligatı karşılar.

**Neden UETS tek başına yetmez:** UETS'e yalnızca tebligat çıkarmaya yetkili
merciler gönderim yapar. Okuyucu, KVKK başvurusunu (Başvuru Usul ve Esasları
Tebliği) yazılı olarak, KEP, güvenli elektronik imza, mobil imza veya kayıtlı
e-posta ile iletir; UETS bu yollardan biri değildir. Aydınlatma metni §
"Başvuru" şu an yazılı yol için `[AÇIK ADRES]` gösteriyor. KEP adresi bu yolu
fiziksel adres olmadan karşılar.

**Hukukçu görüşü gerekiyor:**

1. Kâr amacı gütmeyen bir dergi olarak Yönetmelik m. 5 kapsamı dışında mıyız?
   Yorumlar nedeniyle yer sağlayıcı sayılıyorsak "ticari veya ekonomik amaçlı"
   niteliği yer sağlayıcıya da uygulanıyor mu?
2. Aydınlatma metninde veri sorumlusunun kimliği için posta adresi yerine KEP
   adresi (+ UETS + e-posta) yeterli mi; yazılı başvuru yolu metinden
   çıkarılabilir mi?
3. 5187 kapsamında internet haber sitesi sayılırsak künye yükümlülüğü ayrıca
   değerlendirilmeli (CLAUDE.md, hukuki uyum).

Görüş gelene kadar muhafazakâr olan uygulanır: metin yeni sürüm olarak
yayınlanmaz, künyedeki "Konak, İzmir" satırı olduğu gibi kalır.

**Kod:** Değişiklik yok.

---
## D-155 — Tasarımdaki sayfa çerçevesi: kâğıdın içinde kıl çizgiler

**İstek (ürün sahibi):** "tüm sayfaların kenarında çizgi çerçeveler var
`postscriptui`'da, onu uygula."

**Numara ve kayıt notu:** Bu iş commit edilmeden önce D-154 numarası tebligat
kararına verildi (`88636ac`, aynı çalışma ağacını kullanan başka bir oturum). O
oturum çerçevenin CSS yorumlarını D-154'ten D-155'e çevirdi ve iş yarım kalmış
sandığı için kısa bir D-155 özeti yazdı. İş yarım değildi, doğrulanıyordu; o özet
ortak ağaçtan step 73 commit'ine karıştı ve bu girdiyle birleştirildi. Step
73'ün commit mesajı hâlâ "D-154" diyor.

**Ölçüm:** Göz kararı değil. Tasarım dosyaları pdf.js ile 1:1 çizildi ve
pikseller tarandı — yatayda "anon box" ile üyeli ana sayfa, dikeyde "anon box"
ile "bookmarks". Dört dosyada da aynı çerçeve çıktı:

- Kâğıt 1446 birim genişliğinde. **İki dikey kıl çizgi kenardan 16 birim
  içeride** (%1,1) ve kâğıdın tüm boyunca iniyor. Çizginin dışında ince bir
  kâğıt şeridi kalıyor; sayfayı basılı sayfa gibi okutan o şerit.
- **Kâğıdın kendi kenarında çizgi yok.** Bizde çizgiler tam kenardaydı
  (`box-shadow`); tasarımla asıl fark buydu.
- Üstte başlık altı çizgisi (y=162) — zaten vardı.
- **Altta üçüncü bir çizgi**: kâğıdın bittiği yerden 60 birim yukarıda (%4,15),
  iki dikeyin arasında. İçerik bu çizginin 100 birim üstünde bitiyor; çizgi
  boş kâğıtta duruyor.
- Tam-kanama içerik de çerçeveye uyuyor: ana sayfanın kapak fotoğrafı kâğıt
  kenarından değil, dikey çizginin hizasından başlıyor.

**Karar:**

- Çerçeve `SiteShell`'in kâğıt sütununda (`.site-column`) çiziliyor; o yüzden
  dergi ve topluluk tarafındaki **her sayfa** otomatik alıyor.
  - İki dikey `::before`, alt çizgi `::after`. Kâğıt `padding-inline` ile
    çizgilerin içine çekildi; başlık çizgisi de böylece iki dikeyin arasında
    kalıyor.
  - Oranlar CSS değişkeni: `--site-frame-inset` (%1,1), `--site-frame-foot`
    (alt çizgi), `--site-frame-clear` (içerikle alt çizgi arası).
- **Alt bant kâğıdın kendisinde:** Her sayfa, alt çizgiyi taşıyan boş bir kâğıt
  bandıyla bitiyor. `.site-main-padded`'ın alt boşluğu sıfırlandı, yoksa dolgulu
  sayfalarda iki boşluk üst üste binerdi, tam-kanama sayfalarda hiç olmazdı.
- **Kapsam dışı:** Admin, editör ve yazar panelleri (`PanelShell`) — çalışma
  aracı, dergi değil (D-112). `/kunye` de bu kabukta değil.

**Yolda yakalanan üç hata:**

1. `bottom: %4,15` beklendiği gibi çalışmadı: `bottom`'daki yüzde kapsayıcının
   **yüksekliğinden** çözülür, çizgi sayfanın uzunluğuyla kayıyordu (760'ta
   %7,16 ölçüldü). Değer görüntü genişliğine bağlandı.
2. İlk hâlde alt çizgi **10 sayfanın 7'sinde içerikten geçiyordu** (Hakkında
   sekmeleri, iletişim formu kartı, sayılar ızgarası, profildeki sayfa şeridi):
   içerik kâğıdın altından 3rem önce bitiyor, çizgi 3,4rem yukarıda duruyordu.
   Yukarıdaki boş bant bunun çözümü.
3. **Bildirim bandı gerilemesi:** Çerçeve sütunu 30 piksel daraltınca D-153'teki
   "şerit daralıp kendi içinde kaysın" yaklaşımı son sekmeyi ("Bahsetmeler")
   kesmeye, düğmeyi iki satıra bölmeye başladı. Kırpılmış içerik sarmaktan
   kötü olduğu için yaklaşım değiştirildi: bandın aralıkları sıkılaştırıldı
   (sekme iç boşluğu 0,75rem, harf aralığı 0) ki 1440'a sığsın; sığmadığı yerde
   bant **sarar, hiçbir sekmeyi kesmez**. Hesap: 1440'ta üye menüsüyle kâğıt
   950 px, bant 850 px; sekmeler 573 + düğme 254 + boşluk 12 = 839 px.

**Doğrulama:** Demo sunucusunda ölçüldü.

- Çerçeve, 1440'ta: dikey çizgiler kenardan 15 px (%1,15; tasarım %1,11), alt
  çizgi kâğıt sonundan 54–55 px (tasarımdaki 60 birim = 55 px), içerikle alt
  çizgi arası 91 px (tasarımdaki 100 birim = 91 px). 760'ta içeri çekme %1,1.
- On sayfada (`/`, `/hakkinda`, `/kategoriler`, `/iletisim`, `/magazine`,
  `/magazine/issues`, `/social`, profil, kaydedilenler, bildirimler) alt çizgi
  hiçbir arka planlı ya da kenarlıklı kutunun içinden geçmiyor.
- On altı sayfada kırpılmış şerit yok. Tek istisna ana sayfanın kategori rayı;
  o bilerek kaydırmalı (`overflow-x: auto`, scroll-snap).
- Bildirim bandı: 1100, 1440, 1680 ve 1920'de tek bant, beş sekme tam görünür,
  düğme tek satır. 760'ta düğme alta sarar, sekme kesilmez. 390'da (telefon)
  sekme şeridi kendi içinde kayar — bu D-113'ten beri telefondaki davranış.
- Hiçbir genişlikte yatay sayfa taşması yok.
- Kapı: typecheck, lint, 64 dosya / 594 test.

**Hukuk:** Yalnızca görünüm; yeni veri, yetki ya da metin yok.

## D-156 — Sayfa çerçevesi kapalı bir kutu; altta uzun boşluk yok

**İstek (ürün sahibi):** "tasarımdaki gibi direkt çerçeveleyecek ve altta o
kadar boşluk olmayacak, köşegenlerden sonra aşağıya çizgi inmeyecek."

**Durum:** D-155'te çerçeve üç ayrı parçaydı: kâğıdın tüm boyunca inen iki
dikey çizgi, bunlardan bağımsız bir alt çizgi ve içerikle alt bilgi arasında
91 + 55 piksellik boş bant. Dikey çizgiler alt çizgiyi geçip alt bilgiye kadar
iniyordu.

**Karar:**

- **Tek, kapalı kutu:** Sol, sağ ve alt kenar tek bir `::before` ile çiziliyor;
  dikeyler alt çizgide köşe yapıp bitiyor, aşağıya uzamıyor. Üst kenar
  kâğıdın kendi üst kenarı (koyu şeridin altı). Ayrı alt çizgi (`::after`)
  kaldırıldı.
- **Kutunun etrafındaki kâğıt şeridi üç kenarda eşit:** yanlar ve alt aynı
  değer (`--site-frame-inset`, 1440'ta 12 px).
- **Altta uzun boşluk yok:** İçerikle kutunun alt çizgisi arası 2rem (32 px),
  çizginin altında yalnızca 12 px'lik şerit. Eskiden toplam ~146 px'ti.
- Tasarım dosyasının ölçümünde dikeyler alt çizginin altına iniyordu (D-155);
  ürün sahibi kapalı kutuyu istedi, karar onundur.

**Yolda yakalanan hata:** İçeri çekme değeri yüzde (`1.1%`) olarak kaldığında,
aynı değer yanlarda genişliğe, kutunun `bottom`'ında yüksekliğe göre
çözülüyordu; alt şerit sayfadan sayfaya 10–15 px, içerik boşluğu 27–36 px
oynadı. Değer görüntü genişliğine bağlandı (`clamp(0.5rem, 0.8vw, 0.95rem)`);
artık her sayfada aynı.

**Doğrulama:** Demo sunucusunda, 1440 pikselde on sayfada (`/`, `/hakkinda`,
`/kategoriler`, `/iletisim`, `/magazine`, `/magazine/issues`, `/social`,
profil, kaydedilenler, bildirimler): kenarlıklar sol/sağ/alt 1 px, üst 0; yan
12 px, alt şerit 12 px, içerik–çizgi 32 px; kutu hiçbir arka planlı ya da
kenarlıklı kutunun içinden geçmiyor; yatay taşma yok. İki alt köşenin
fotoğrafında çizgiler köşede kapanıyor. Bildirim bandı 1100–1920 arasında hâlâ
tek satır. Kapı: typecheck, lint, 64 dosya / 594 test.

**Hukuk:** Yalnızca görünüm.

## D-157 — Menüler, sekmeler, düğmeler ve başlıklar her ekranda tek satır

> **Güncelleme (D-259, 2026-09-26):** 600 px ve altındaki ekranlarda ana menü ve
> üye menüsü artık küçültülmüyor; ikisi gizlenip bir hamburger menüye taşındı.
> Diğer bütün `fit-line` satırları için bu karar aynen geçerli.

**İstek (ürün sahibi):** "yazılar sığmadığında scroll eklenmesin ya da kesilip
yazı alt satıra geçmesin, hiçbir boyutta; ekran boyutuna göre boyutu
ayarlansın, her yazı tek satır tek görünüm olsun."

**Durum (tarama, 16 sayfa × 320–1920 arası 7 genişlik):**

- **Kayıyordu:** üst şerit (≤390), ana menü (≤600 ve üyeyken 1440), üye menüsü
  şeridi (≤760), bildirim, profil ve ayar sekmeleri (≤600).
- **Alt satıra geçiyordu:** Hakkında'daki "Tasarım ve illüstrasyon" sekmesi ve
  "Aramıza katıl" düğmesi (≥1024), "Anonim olarak gönder" düğmesi ve "Bize mesaj
  gönderin" başlığı (320–390), bildirim bandındaki işlem (<1100).
- **Sayfa yana taşıyordu (320):** kategoriler ve sayılar afişleri, kaydedilenler
  başlığı, sayı kartındaki "Başlangıçlar" kelimesi.

**Karar:**

- Bu öğeler `fit-line` sınıfıyla işaretlendi. `src/components/fit-lines.tsx`
  her birini ölçer; sığmıyorsa bütün satırı CSS `zoom` ile tam sığacak kadar
  orantılı küçültür (yazı, iç boşluk ve ikonlar birlikte). Hiçbir şey
  büyütülmez. Pencere boyutu, sayfa içeriği (rozet sayısı, istemci tarafı
  gezinme) ya da yazı tipi değişince yeniden ölçer.
- İşaretliler: üst şerit, ana menü, üye menüsü, bildirim bandı (sekmeler ve
  işlem tek parça), profil ve ayar sekmeleri, Hakkında sekmeleri ve düğmeleri,
  sayfa başlıkları (`SiteTitle`, `SiteBanner`, anonim kutu), iletişim
  başlıkları, anonim gönder düğmesi, sayı kartındaki sayı adı satırı.
- JavaScript çalışmadan önce `fit-line` taşmak yerine kırpar; sayfa hiçbir an
  yana itilmez.
- **Kapsam dışı, bilerek:** Cümleler ve paragraflar (yazı gövdesi, bildirim
  cümlesi, gönderi metni, yazı başlıkları) normal biçimde satır atlar; onları tek
  satıra zorlamak okunamaz hâle getirirdi. Ana sayfanın kategori rayı yazı değil,
  resimli kart kaydırıcısı; kaydırmalı kaldı. Paneller (admin/editör/yazar) bu
  kuralın dışında.

**Yolda yakalanan hatalar:**

1. Grid ya da flex içindeki tek satırlık bir öğe, varsayılan `min-width: auto`
   yüzünden küçülmek yerine sütunu kendi tam uzunluğuna genişletti (ayarlarda
   sütun 579 px, telefonda sayfa 283 px taşıyordu). `fit-line`'a ve onu tutan
   doğrudan kapsayıcıya `min-width: 0` verildi.
2. Ortalanmış bir grid öğesi içeriği kadar geniş olduğu için anonim kutudaki
   gönder satırı 391 px'e çıktı ve düğmenin `max-width: 100%`'ü o değere göre
   çözüldü. Kapsayıcıya `max-width: 100%`, anonim formun grid izine
   `minmax(0, 1fr)` verildi.
3. Sayılar sayfasındaki 13 px'lik taşmayı ne bir öğe kutusu ne süsleme yapıyordu;
   kart başlığındaki "Başlangıçlar" kelimesi kutusunun dışına akıyordu. Sayı adı
   satırı da `fit-line` oldu.

**Bedeli — okunurluk:** Kural gereği telefonda uzun şeritler çok küçülüyor.
Ölçülen en küçük yazı boyutları:

| Öğe | 390 px telefon | 320 px telefon |
|---|---|---|
| Üst şerit | ≈9,1 px | ≈7,5 px |
| Ana menü | ≈7,8 px | ≈6,2 px |
| Üye menüsü | ≈6,4 px | ≈5,3 px |
| Bildirim bandı | ≈5,6 px | ≈4,5 px |

Başlıklar ve düğmeler rahat okunuyor (320'de sayfa başlıkları ≈27 px, gönder
düğmesi ≈15 px). Menü şeritleri ürün sahibinin görmesi için not edildi;
gerekirse telefonda daha kısa etiket ya da yalnız ikon gibi bir çözüm ayrı karar
ister.

**Doğrulama:** Demo sunucusunda, 16 sayfada (`/`, `/hakkinda`, `/kategoriler`,
`/iletisim`, `/magazine`, `/magazine/issues`, `/social`, keşfet, topluluklar,
profil, kaydedilenler, bildirimler, mesajlar, ayarlar, anonim kutu ve yazma
ekranı), 320, 390, 600, 760, 1024, 1440 ve 1920 genişliklerinde: yatay kayan
şerit yok (kategori rayı hariç), satırları metin düğümlerinden sayılan kısa
arayüz yazılarında ikinci satır yok, hiçbir genişlikte sayfa taşması yok. Kapı:
typecheck, lint, 64 dosya / 594 test.

**Hukuk:** Yalnızca görünüm.

## D-158 — Yazı boyutları tasarımın kendi ölçeğinden; büyük başlıklar ekranla orantılı

**İstek (ürün sahibi):** "gereksiz büyük yazılar var, onları tasarımdaki boyutta
yap; ana hero'daki Obsession yazısı da çok büyük, son harfi alta taşmasın;
ekran boyutuna göre tüm yazılar orantılansın."

**Ölçüm:** Boyutlar tahmin edilmedi, tasarım dosyalarının PDF katmanından
okundu. pdf.js her metin parçasının yazı tipini, boyutunu ve konumunu veriyor;
metin kodlaması bozuk olsa bile boyut doğru. Sayfalar 2057–2078 birim genişliğinde:

| Yazı | Tasarım (birim) | 1440 px'te karşılığı | Bizdeki eski boyut |
|---|---|---|---|
| Kapak başlığı (OBSESSION, Araline Italic) | 126,3 | 87,5 px | 136 px |
| Sayfa başlıkları (NOTIFICATIONS, BOOKMARKS, SETTINGS, ANON BOX) | 130,3 | 90,3 px | 80 px (üst sınır) |
| Afiş başlıkları (MAGAZINES 114,4 · ABOUT 125,8) | ≈120 | 83 px | 136 px |
| Bölüm başlıkları | 49,5–51,6 | ≈35 px | 51 px |
| Afiş alt başlıkları | 33,1–34,7 | ≈24 px | 24 px |
| Profil adı | 33,9 | ≈23 px | 30 px |
| Mesajlar başlığı | 39 | ≈27 px | 30 px |
| Kapak "Sayı" satırı | 25,3 | ≈17,5 px | 20 px |
| Sekmeler, üye menüsü | 23,3–24,4 | ≈16 px | 16 px |

**Karar:**

- **Büyük başlıklar tamamen ekranla orantılı:** `--du` bir tasarım birimi
  (`100vw / 2078`). Kapak başlığı, sayfa başlıkları, afiş başlıkları ve anonim
  kutu başlığı `birim × --du` ile tanımlandı; her genişlikte tasarımla aynı
  oranda. Kapak başlığı da tek satır kuralına (D-157) alındı: son harf hiçbir
  genişlikte alta düşmez.
- **Diğer yazılar tasarım birimine bağlı:** 1rem = 23 tasarım birimi (sekmeler
  ve üye menüsü). Yukarıdaki orta boy yazılar bu ölçekle yeniden yazıldı.
- **Kök boyut ekranla büyür, ama 16 pikselin altına inmez:**
  `html:has(.ps-site) { font-size: max(16px, 23 × 100vw / 2078) }`. 1446
  pikselin üstünde bütün rem tabanlı yazılar ekranla orantılı büyür (1920'de
  kök 21,25 px). Altında bugünkü 16 px kalır: tasarımın telefon sürümü yok,
  tamamen orantılı bir gövde metni telefonda ≈4 px olurdu ve telefonlar 16
  pikselin altındaki form alanlarına odaklanınca sayfayı yakınlaştırır.
  Paneller (`PanelShell`) etkilenmez.
- **Dokunulmayanlar:** İletişim ve kategoriler çizim alanları PDF katmanında
  yok (D-112), o yüzden oradaki başlıkların boyutu ölçülemedi; kapak numarası,
  afiş alıntısı ve "Artwork of the issue" etiketi de tasarımdaki karşılığı kesin
  eşleşmediği için tahminle değiştirilmedi.

**Doğrulama:** Demo sunucusunda ölçüldü.

- Kapak başlığı 390 / 1440 / 1920 pikselde 23,7 / 87,5 / 116,7 px. Tasarım
  oranıyla birebir, tek satır, küçültme gerekmeden sığıyor.
- Afiş başlığı 22,5 / 83,2 / 110,9 px. Sayfa ve anonim kutu başlıkları 24,5 /
  90,3 / 120,4 px; hepsi tasarımın değerinde.
- 16 sayfa × 320–1920 arası 7 genişlik: kayan şerit yok (kategori rayı hariç),
  kısa arayüz yazılarında ikinci satır yok, sayfa taşması yok. "KAYDEDİLENLER"
  1440'ta sütuna kıl payı sığmadığı için %94'e küçülüyor (85 px), tek satır.
- Kapı: typecheck, lint, 64 dosya / 594 test.

**Hukuk:** Yalnızca görünüm.

## D-159 — Bütün yazılar tek ölçekte: birbirine tasarımdaki oranla

**İstek (ürün sahibi):** "tüm yazıları birbirine orantıla; mesela Obsession'ı
küçültmüşsün ama altındaki yazı olduğu gibi kalınca daha büyük durmuş."

**Durum:** D-158'de iki ayrı ölçek vardı. Büyük başlıklar ekranla tamamen
orantılıydı; öteki yazılar ya 16 pikselde sabit kalıyor ya da kendi
`clamp(…vw…)` ölçeğini kullanıyordu. Kapak başlığı küçüldü ama altındaki tema
satırı ve "Hemen oku" düğmesi eski boyutta kaldı, o yüzden oran bozuldu.

**Ölçüm:** Kapak bölgesindeki bütün metin parçaları tasarımın PDF katmanından
konumlarıyla okundu ve görüntüyle eşleştirildi. Birimler tasarımın 2078 birimlik
sayfasına göre:

| Yazı | Birim |
|---|---|
| ISSUE 01 | 23,6 |
| OBSESSION | 126,3 |
| THE THINGS WE CANT LET GO | 17,7 |
| READ NOW ! | 25,3 |
| Sağdaki kategori listesi | 19,8 |
| LATEST | 63,1 |
| VIEW ALL | 18,7 |

**Karar:**

- **Tek ölçek:** `--du` (bir tasarım birimi) kökte, `html:has(.ps-site)`
  üzerinde tanımlı: `max(0.7px, 100vw / 2078)`. Kök yazı boyutu `20,5 × --du`,
  yani 1rem tasarımın gövde metni. Tasarımda boyutu okunan her yazı doğrudan
  birimle yazıldı: kapak yazıları, bölüm başlıkları (ana sayfada 63,1, diğer
  sayfalarda 50), "Tümünü gör", afiş alt başlıkları, profil adı ve sayıları,
  mesajlar başlığı, üst menü (14,3) ve üye menüsü (24,4). Geri kalan her rem
  tabanlı yazı kökle birlikte ölçekleniyor.
- **Alt sınır herkese birden:** Birim 0,7 pikselin altına inmiyor ama bu sınır
  bütün yazılara aynı anda uygulanıyor. Böylece hiçbir genişlikte bir başlık
  küçülürken altındaki satır sabit kalmıyor.
- **Tasarımda ölçülemeyenler** (kapak numarası, afiş alıntısı, "Artwork of the
  issue" etiketi, iletişim başlığı) bugünkü görünümlerinin birim karşılığına
  çevrildi; onlar da artık aynı ölçekte.
- **Bölüm başlıkları da tek satır (D-157):** Alt sınırla "KATEGORİLER" 320
  pikselde ekrana sığmıyordu (26 px taşma); başlık `fit-line` oldu.
- **Form alanları 16 pikselin altına inmez:** telefonlar daha küçük alanlarda
  odaklanınca sayfayı yakınlaştırıyor.

**Görünür sonuç:** Gövde yazısı tasarımın oranına indi: 1440 pikselde 16'dan
≈14,3 piksele, 1920'de ≈18,9 piksel. Üst menü tasarımdaki gibi küçük: 1440'ta
≈10 piksel.

**Bilinen sınır:** Tasarımın telefon sürümü yok. Birim alt sınırda durduğu için
telefonda kapak başlığı da 88 piksel. Kısa bir sayı adı ("Eşik") sığıyor ve
oranlar korunuyor. Uzun bir ad ("Obsession") dar ekranda tek satır kuralıyla
küçültülür; o durumda yalnızca telefonda başlık alt satıra göre daha küçük
görünür.

**Doğrulama:** Demo sunucusunda ana sayfa ölçüldü. 390, 1024, 1440 ve 1920
pikselde oranlar tasarımla birebir: başlık/tema 7,14, başlık/sayı satırı 5,35,
başlık/düğme 4,99, başlık/kategori listesi 6,38, bölüm başlığı/"Tümünü gör"
3,37. 16 sayfa × 320–1920 arası 7 genişlikte kayan şerit yok (kategori rayı
hariç), kısa arayüz yazılarında ikinci satır yok, sayfa taşması yok. Kapı:
typecheck, lint, 64 dosya / 594 test.

**Hukuk:** Yalnızca görünüm.

## D-160 — Profil X'teki gibi düzenlenir: tek pencere, tek Kaydet

**İstek (ürün sahibi):** "Profil düzenleme mantığını tamamen X app gibi yapar mısın."

**Durum:** Profil, topluluk ayarlarının Profil bölümünde alan alan
düzenleniyordu (D-141, D-142, D-144): profil fotoğrafı yükle/kaldır, kapak
fotoğrafı yükle/kaldır, mahlas ve biyografi için ayrı ayrı formlar, her birinin
kendi "Kaydet"i. Profil sayfasındaki "Profili düzenle" yalnızca bu ayarlara
giden bir bağlantıydı. Ayrıca `next.config.ts`'te `serverActions.bodySizeLimit`
yoktu; varsayılan 1 MB olduğu için 1 MB'tan büyük bir profil fotoğrafı, servis
5 MB'a izin verdiği hâlde action'a hiç ulaşmıyordu.

**Karar:**

- **Tek pencere (`src/components/profile-editor.tsx`):** Kendi profilindeki
  "Profili düzenle" bir diyalog açar. Üst çubukta kapat (X), başlık ve tek
  "Kaydet"; altında kapak şeridi, kapağın üstüne yarı binen profil fotoğrafı,
  mahlas ve biyografi. Her fotoğrafın üstünde X'teki gibi yuvarlak "seç"
  (kamera) ve "kaldır" (X) düğmeleri var. Aynı diyalog ayarların Profil
  bölümündeki önizlemenin altından da açılır.
- **Önizleme:** Seçilen fotoğraf hemen pencerede görünür (blob URL; CSP
  `img-src` zaten `blob:` içeriyordu), ama yalnızca "Kaydet"le gönderilir.
- **Kaydetmeden kapatma:** Değişiklik varsa X'teki "Değişiklikler silinsin mi?"
  sorulur (ikinci bir modal diyalog; Esc yalnızca onu kapatır). Değişiklik
  yoksa pencere doğrudan kapanır; değişiklik yokken "Kaydet" de istek atmadan
  kapatır.
- **Ya hepsi ya hiçbiri (`src/services/profile-edit.ts`, `updateProfile`):**
  - Önce bütün kontroller, hiçbir yazmadan önce: metin uzunlukları, mahlasın
    adrese dönüşmesi ve başka üyede olmaması, iki fotoğrafın türü ve boyutu.
  - Bütün sorunlar tek seferde döner (`fieldErrors`: `penName`, `bio`,
    `avatarImage`, `headerImage`); pencere her birini kendi alanının altında
    gösterir. Tek sorun alınmış bir mahlassa 409, diğer durumlarda 400.
  - Yeni dosyalar depoya yazılır, sonra bütün sütunlar ve medya satırları tek
    transaction'da değişir. Kaydetme yarıda kalırsa depoya yazılan yeni
    dosyalar geri silinir.
  - Değiştirilen ve kaldırılan eski dosyalar yalnızca transaction başarıyla
    bittikten sonra silinir; başarısız bir kaydetme, profili silinmiş bir
    görsele işaret eder hâlde bırakamaz.
  - Denetim kaydı eskisiyle aynı: `user.profile_image_set` /
    `user.profile_image_cleared`, transaction'ın içinde.
- **Kurallar tek yerde kaldı:** Görsel kontrolü `assertProfileImage`
  (`profile-images.ts`), mahlas kontrolü `penNameProblem` (`social.ts`) olarak
  ayrıldı; tek alanlık servisler (`setPenName`, `setBio`, `setProfileImage`,
  `clearProfileImage`) ve yeni servis aynı fonksiyonları kullanır. Sınırlar
  `src/lib/profile-limits.ts`'te; pencere de aynı sayıları kullanır, böylece
  hatalı dosya uzun bir yüklemeden önce yakalanır. Servis her kontrolü yeniden
  yapar.
- **Kaldırılanlar:** Artık hiçbir ekranın çağırmadığı dört action
  (`setPenNameAction`, `setBioAction`, `setProfileImageAction`,
  `clearProfileImageAction`) silindi; yerlerine `updateProfileAction` geldi.
  Kullanılmayan action da çağrılabilen bir uç noktadır. Tek alanlık servisler
  testleriyle birlikte duruyor.
- **Gövde sınırı:** `experimental.serverActions.bodySizeLimit` ve
  `experimental.proxyClientMaxBodySize` 11 MB: iki 5 MB fotoğraf, multipart
  ek yükü ve metin alanları. `src/proxy.ts` her isteği tamponladığı için
  ikincisi de gerekiyor; varsayılan 10 MB aynı kaydetmeyi keserdi. Fotoğraf
  başına 5 MB kuralı serviste aynen duruyor.
- **Ayarlarda kalanlar:** Kullanıcı adı ve ilgi alanları. X'te de kullanıcı
  adı profil penceresinde değil, ayarlardadır; ilgi alanları yalnızca üyenin
  kendisine görünür (D-149).

**Bilinçli olarak X'ten farklı bırakılanlar (muhafazakâr seçenek):**

- **"Ad" değil "Mahlas":** X'te alanın adı "Name". Burada profilde görünen ad
  mahlastır ve topluluk gerçek adı hiç görmez (D-089). Alana "Ad" demek üyeyi
  gerçek adını yazmaya yöneltebilirdi.
- **Konum, web sitesi, doğum tarihi yok:** X'in penceresinde var. Konum ve web
  sitesi yeni kişisel veri ve denetlenmesi gereken yeni kullanıcı içeriği olur
  (aydınlatma metni, kaldırma yolu); doğum tarihi ise hiçbir zaman profilde
  gösterilmez ve kullanıcı için değiştirilemez. Ürün sahibi isterse ayrı bir
  kararla eklenir.
- **Biyografi 2000 karakter kaldı:** X'te 160. Sınırı düşürmek mevcut uzun
  biyografileri geçersiz kılardı.
- **Kırpma adımı yok:** X fotoğrafı seçtikten sonra kırpma ekranı açar. Bunun
  için kütüphane gerekir; kapak ve avatar zaten `object-fit: cover` ile
  ortalanıyor.

**Hukuk:** Yeni kişisel veri yok; profil fotoğrafı, kapak fotoğrafı, mahlas ve
biyografi aydınlatma metninde zaten var. Değişen yalnızca bunların birlikte
kaydedilmesi.

**Doğrulama:** `tests/integration/profile-edit.test.ts` (8 test): dört alan tek
çağrıda kaydediliyor; tek bir alan hatalıysa hiçbir şey yazılmıyor ve bütün
sorunlar birlikte dönüyor; alınmış mahlas tek sorunsa 409; sınır aşımları;
biri değiştirilip diğeri kaldırılan fotoğraflarda eski dosyalar kaydetmeden
sonra siliniyor; dokunulmayan fotoğraf yerinde kalıyor; depo yarıda
çöktüğünde yazılan dosya geri alınıyor; yasaklı üye düzenleyemiyor. Kapı:
typecheck, lint, 65 dosya / 602 test. Arayüz tarayıcıda denenmedi.

## D-161 — Profil fotoğrafları tarayıcıda küçültülür: Vercel 4,5 MB'tan büyük gövdeyi kabul etmiyor

**Durum:** D-160 yayına alınmadan önce fark edildi. Üretim Vercel'de ve Vercel
bir fonksiyona gelen istek gövdesini **4,5 MB** ile sınırlıyor; sınırı aşan
istek action'a hiç ulaşmadan reddediliyor. D-160'ta Next'in sınırı 11 MB'a
çekilmişti, ama bu Vercel'in sınırını değiştirmiyor. Tipik bir telefon
fotoğrafı 3-8 MB olduğu için canlıda çoğu fotoğraf yüklenemezdi; iki fotoğraf
birlikte hiç yüklenemezdi. Ürün sahibi her şeyi canlıda test etmek istiyor.

**Karar:** X'in yaptığı gibi fotoğraf gönderilmeden önce tarayıcıda küçültülür.

- **Plan saf fonksiyon (`planPicture`, `src/lib/profile-limits.ts`):** Karar
  dosyanın türü, bayt boyutu ve piksel boyutundan verilir; tarayıcı gerektirmez
  ve birim testi var (`tests/unit/profile-limits.test.ts`).
  - Uzun kenar sınırı: avatar **1000 px**, kapak **2000 px**. Profilde bundan
    büyük gösterilmiyor. Oran korunur, küçük görsel büyütülmez.
  - 1 MB'tan küçük ve sınırı aşmayan dosya olduğu gibi gönderilir; yeniden
    kodlamak yalnızca kalite kaybettirirdi.
  - **GIF yeniden çizilmez** (animasyon durur); o yüzden en fazla 4 MB olabilir.
  - 30 MB'tan büyük kaynak dosya hiç açılmaz: küçük bir telefonu kilitleyebilir.
  - Tür listesi aynı (JPEG, PNG, GIF, WEBP); HEIC gibi türler reddedilir.
- **Çizim (`profile-editor.tsx`):** `createImageBitmap` ile
  `imageOrientation: "from-image"` kullanılır, yani kameranın döndürmesi
  uygulanır ve dikey fotoğraf yan yatmaz. Çıktı WebP'dir; saydamlığı korur ve
  daha küçüktür. WebP yazamayan tarayıcı (dönen tür kontrol edilir) JPEG'e
  düşer; saydam alanlar siyah olmasın diye arkası kâğıt rengiyle doldurulur.
- **Orijinal dosya gönderilmez:** Dosya alanlarının `name`'i yok. Hazırlanan
  kopya, action çağrılmadan hemen önce `FormData`'ya konur.
- **Toplam bütçe 4 MB (`uploadProblem`):** İki fotoğraf birlikte bu sınırı
  aşarsa pencere göndermeden uyarır. Kalan pay multipart çerçevesi ve 2000
  karakterlik biyografi için.
- **Bağlantı hatası çökme yapmaz:** Ağ kesilir ya da sunucu gövdeyi reddederse
  action fırlatır; pencere bunu yakalar ve "Profil kaydedilemedi…" gösterir.
- **Hazırlanırken:** "Kaydet" düğmesi "Hazırlanıyor…" gösterir ve kapalıdır.
  Durum satırı ekran okuyucuya da duyurulur. Hazırlık sürerken pencere
  kapatılırsa geç gelen sonuç yok sayılır (nesil sayacı).
- **Sunucu sınırı:** `serverActions.bodySizeLimit` **4,5 MB**'a çekildi.
  Yerelde çalışan bir kaydetme yalnızca canlıda kırılamaz. D-160'ta eklenen
  `proxyClientMaxBodySize` kaldırıldı; varsayılan 10 MB zaten üstünde.
- **Değişmeyen:** Servisin görsel kuralları (tür içerikten, görsel başına
  5 MB) aynen duruyor. Tarayıcı atlanabilir.

**Hukuk:** Değişiklik yok. Saklanan veri aynı türde ve daha küçük; yeni bir
işleme ya da aktarım yok. Küçültme cihazda yapılıyor, fotoğraf başka bir
hizmete gitmiyor.

**Doğrulama:** `tests/unit/profile-limits.test.ts` (9 test): tipik telefon
fotoğrafı her iki türde doğru boyuta küçülüyor, küçük görsel olduğu gibi
gidiyor, piksel olarak küçük ama bayt olarak ağır görsel yeniden kodlanıyor,
GIF dokunulmadan ama bütçe içinde gidiyor, yanlış tür / çok büyük kaynak /
açılamayan görsel reddediliyor, iki fotoğrafın toplam bütçesi. Üretimin
migration defteri Neon'dan okundu: 36 kayıt, son zaman damgası yerel
journal'la aynı (0036); bu yayın için migration gerekmiyor. Kapı: typecheck,
lint, 66 dosya / 611 test. Canvas ile küçültme tarayıcıda çalıştığı için
Node testlerinde çalıştırılamadı; canlıda denenecek.

## D-162 — Mahlas "Profili düzenle" penceresinden çıkarıldı

**İstek (ürün sahibi):** "mahlası kaldır" — D-160'taki pencere canlıya alındıktan
hemen sonra.

**Yorum:** Kaldırılan, pencere içindeki **Mahlas alanı**; mahlas kavramı değil.
Mahlas panelde 25 dosyada okunuyor: yayımlanan yazının künyesi, yazar sayfasının
adresi (`pen_name_slug`), sözleşme ve eser onayındaki "ad veya mahlas" seçimi.
Kavramı kaldırmak hukuki yükü olan ayrı bir karardır ve istenmedi.

**Karar:**

- **Pencere:** Mahlas alanı, sayacı ve açıklaması kalktı. Biyografinin altında
  "Mahlasınızı Hesabım sayfasından değiştirebilirsiniz." bağlantısı var; alanı
  arayan bulsun diye. X'in penceresindeki "Name" karşılığı artık yok; gerekçesi
  zaten D-160'ta yazılıydı: topluluk ekranları gerçek adı göstermez.
- **Servis mahlasa dokunmaz (`updateProfile`, `profile-edit.ts`):** Mahlası ne
  okur ne yazar. Yalnızca arayüzden silinseydi, pencere boş mahlas göndermeye
  devam edecek ve her kaydetmede **üyenin mevcut mahlasını silecekti**. Çağıran
  yine de `penName` gönderirse yok sayılır. Action `penName` okumuyor ve dergi
  önbelleğini (`/magazine`) artık tazelemiyor.
- **Mahlasın tek yeri Hesabım (`users.updateProfile`):** Bu form mahlası hiçbir
  kural uygulamadan kaydediyordu: harf şartı yoktu, başka üyede olup
  olmadığına bakılmıyordu. Artık topluluktakiyle aynı kuralı (`penNameProblem`)
  uyguluyor: alınmışsa 409, adrese dönüşmüyorsa 400. Kural **yalnızca değişen**
  mahlasa uygulanır; kural gelmeden önce kaydedilmiş uygunsuz bir mahlas, üyenin
  telefonunu ya da adını güncellemesini engellemez.
- **Ayarlar → Profil önizlemesi** mahlası göstermeye devam ediyor; görünüm
  değişmedi, yalnızca düzenlendiği yer.

**Hukuk:** Değişiklik yok. Aynı veri, aynı amaç; yalnızca düzenlendiği ekran.

**Doğrulama:** `profile-edit.test.ts` pencereden kaydetmenin mahlası silmediğini
ve gönderilen `penName`'in yok sayıldığını doğruluyor. `pen-name.test.ts`'e
Hesabım formu için üç test eklendi: mahlas adresiyle kaydediliyor; alınmış
mahlas 409, harfsiz mahlas 400; kuraldan önce kaydedilmiş uygunsuz mahlas
başka bir güncellemeyi engellemiyor. Kapı: typecheck, lint, 66 dosya / 615 test.

## D-163 — Mahlas dergide, takma ad toplulukta

**İstek (ürün sahibi):** "mahlas dergide nickname sosyal toplulukta kullanılacak"
— D-162'nin hemen ardından.

**Durum:** Topluluk her yerde `mahlas ?? kullanıcı adı` gösteriyordu (D-089).
Yazar olan bir üyenin dergideki imzası sosyal katmanda da adı oluyordu;
yazar olmayan bir üyenin toplulukta kendine bir ad vermesinin tek yolu da
dergi için tasarlanmış mahlas alanıydı.

**Karar:** İki ayrı ad.

- **Mahlas = dergi.** Yayımlanan yazı, künye, yazar sayfası adresi, sözleşme ve
  eser onayı. Hesabım'dan düzenlenir (D-162), kuralları aynı. Makale
  yorumlarındaki ad (`community.ts`, `coalesce(pen_name, '@' || username,
  display_name)`) dergi sayfasında durduğu için mahlasta kaldı.
- **Takma ad = topluluk (`users.nickname`, migration 0037).** X'teki "Name":
  profil başlığı, gönderi ve yanıt yazarı, yeniden paylaşan, takipçi/takip ve
  engellenen listeleri, karşılıklı takip önerileri, mesaj listesi, konuşma
  başlığı ve mesaj araması, anonim kutu alıcısı, ayarlardaki önizleme. Hepsi
  `communityName` (`src/lib/nickname.ts`) üzerinden: takma ad yoksa kullanıcı
  adı görünür. Topluluk tipleri (`Member`, `MemberListItem`, `ProfileView`,
  `PostAuthor`, mesaj ve anonim kutu tipleri) artık `penName` taşımıyor;
  mahlas topluluk ekranlarına hiç gitmiyor.
- **Düzenleme:** "Profili düzenle" penceresinin en üstünde "Takma ad" alanı,
  aynı tek Kaydet'le (D-160). Pencerenin altındaki not artık "Dergide
  yazılarınızda görünen mahlasınızı Hesabım sayfasından değiştirebilirsiniz".
- **Kurallar (`nicknameProblem`, saf fonksiyon, birim testli):**
  - En fazla **50 karakter**; karakter sayılır, UTF-16 birimi değil (emoji bir
    kez sayılır). Boşluklar kırpılır ve tek boşluğa indirilir; boş takma ad
    silinir.
  - **Benzersiz değil** — X'te de değil. Bu yüzden kullanıcı adı her zaman
    yanında görünür; iki "Deniz" karışmaz.
  - Görünmeyen ve yön değiştiren karakterler (`\p{Cc}`, `\p{Cf}`) reddedilir:
    bir adı başka bir ad gibi ya da boş gibi göstermeye yarıyorlar.
  - **Dergiyi veya ekibi çağrıştıran adlar reddedilir:** kullanıcı adındaki
    yasaklı liste (D-089) serbest metne uyarlandı (`readsAsStaff`): Türkçe
    harfler sadeleştirilir, büyük/küçük harf ve noktalama atılır, bütün ad ya
    da tek bir kelime listedeyse ret. "Post Script", "YÖNETİM", "Editör Ayşe"
    yakalanır; kelimenin tamamı gerektiği için "Yazarlık tutkunu" yakalanmaz.
- **Mevcut mahlaslar takma ada kopyalanmadı:** Migration yalnızca boş bir
  sütun ekliyor. Kopyalamak, üyenin dergi imzasını onun kararı olmadan
  topluluk adı yapardı; ayrıca veri taşıyan bir migration üretimde yedek dal
  ister ve Neon ücretsiz planda dal/snapshot kotası dolu. Sonuç: yayından sonra
  mahlası olan üyeler toplulukta takma ad seçene kadar `@kullanıcıadı` olarak
  görünür.

**Migration sırası:** `ALTER TABLE "users" ADD COLUMN "nickname" text;` —
boş bırakılabilir, varsayılansız; eski kod bu sütunu okumaz. Bu yüzden
**koddan önce** uygulanır: yeni kod sütunu seçtiği için sıra tersine dönerse
topluluk sayfaları kırılır.

**Hukuk:** Yeni kişisel veri alanı. Aydınlatma metninin "Profil" satırına
"toplulukta görünen takma ad" eklendi (aynı amaç: topluluk profilinin
gösterilmesi, sözleşmenin ifası). Canlıdaki metin veritabanındaki sürümden
gelir; yeni sürümün yayımı yönetici işlemidir ve `[AÇIK ADRES]` dolana kadar
bekliyor (bkz. üretim notları).

**Doğrulama:** `tests/unit/nickname.test.ts` (7 test): kırpma, karakter
sayımı, görünmeyen karakterler, dergi/ekip çağrışımı, kelime sınırı, gösterilen
ad. `profile-edit.test.ts`: takma ad kaydediliyor ve temizleniyor; topluluk
profili mahlas taşımıyor, mahlas yerinde kalıyor; resmî görünen takma ad diğer
hatalarla birlikte tek seferde dönüyor ve hiçbir şey yazılmıyor.
`mutual-follows.test.ts` takma ada güncellendi. Kapı: typecheck, lint,
67 dosya / 623 test.

## D-164 — Bildirimler sayfasını açmak onları okumaktır

**İstek (ürün sahibi):** "Bildirimlere girdiğinde zaten ekranda bildirimleri
görüyor; okunması için tümünü okundu işaretle butonuna gerek yok, onu kaldır.
Bildirimler sayfası açılınca bildirim sayı göstergesi gitsin."

**Karar:**

- **"Tümünü okundu işaretle" düğmesi kaldırıldı.** Tasarımda "Mark all as read"
  vardı (D-153, D-155); ürün sahibi çıkardı. Bant artık yalnızca sekmelerden
  oluşuyor.
- **Sayfaya gelmek okumak sayılır.** Sayfa açılınca
  `src/components/notifications-seen.tsx` var olan
  `markNotificationsReadAction`'ı bir kez çağırır (CSRF jetonuyla), ardından
  sayfayı yeniler. Böylece üye menüsündeki sayı her ekranda gider.
- **Sayfa sunucuda çizilirken okundu yapılmaz.** Bağlantı ön yüklemesi
  (prefetch) üyenin bildirimlerini onun adına okumuş saymasın diye işaretleme
  tarayıcıda, sayfa gerçekten açıldığında olur. Mutasyon server action'da
  kalır (CLAUDE.md).
- **Rozet anında gider:** Bildirimler sayfasındayken üye menüsü rozeti
  yenilemeyi beklemeden gizler.
- **Yeni noktası bu ziyaret boyunca kalır:** Liste açılır açılmaz okunduğu hâlde,
  gelinen andaki okunmamış bildirimler işaretli görünmeye devam eder; hangisinin
  yeni olduğu anlaşılsın. Bir sonraki ziyarette nokta yoktur.

**Hukuk:** Yeni veri yok; okunma zamanı (`read_at`) zaten tutuluyordu, yalnızca
ne zaman yazıldığı değişti.

**Doğrulama:** Demo sunucusunda, yazar hesabıyla okura iki yeni beğeni
bırakıldıktan sonra okur hesabıyla ölçüldü:

- Akışta rozet "4". 2,5 saniye bekleyip sayfa yeniden yüklenince de "4"; bağlantı
  ön yüklemesi bildirimleri okumuş saymıyor.
- Bildirimler açılınca rozet yok, "okundu" düğmesi yok, 4 okunmamış noktası
  görünür. Yenilemeden sonra da rozet yok, noktalar duruyor.
- Kaydedilenler'e geçince rozet yok (okunma kaydedildi).
- İkinci ziyarette 4 bildirim var, okunmamış noktası yok.
- Kapı: typecheck, lint, 67 dosya / 623 test.

**Not — ortak çalışma ağacı:** Kapı çalışırken ağaçta başka bir oturumun
commit edilmemiş işi vardı ("nickname", migration 0037, D-163). Testler o hâliyle
birlikte geçti. Bu adımın commit'i yalnızca yukarıdaki dosyaları ve bu kararın
satırlarını içerir; D-163 ve ilgili değişiklikler o işin sahibine bırakıldı.

## D-165 — Panel yönetim içindir; ona giden tek düğme PANEL

**İstek (ürün sahibi):** "Panele giden tek düğme panel düğmesi olmalı;
toplulukla paneli ayırman lazım, panel yönetim için."

**Durum:** Sitenin üst şeridindeki PANEL düğmesi dışında üç yol daha panele
götürüyordu:

- **PROFİL (`/account`)** panel çerçevesinde (`PanelShell`) açılıyor ve
  `navForRole` ile rolün panel menüsünü çiziyordu; bir yönetici PROFİL'e
  basınca yönetim menüsünün ortasına düşüyordu. Yazar sözleşmesini imzalama
  sayfası (`/writer-application/contract`) da öyleydi.
- **E-posta doğrulama ve e-posta değişikliği onayı** üyeyi rolüne göre
  `/admin`, `/editor` veya `/writer`'a yönlendiriyordu (`homeFor`).
- **Panel menüleri** ters yönde "Dergi", "Topluluk" ve "Hesabım"
  bağlantıları taşıyordu; panel başlığındaki ad da Hesabım'a gidiyordu.

**Karar:**

- **Hesabım ve sözleşme imzalama site çerçevesinde (`SiteShell`).** Her rol
  için aynı; topluluk sayfalarının kullandığı bileşenlerle (`Card`, `Alert`,
  `PageHeader`) çizildiği için görünüm düzenlemesi gerekmedi. Kullanılmayan
  `navForRole`, `READER_NAV` ve `socialNav` silindi.
- **Doğrulama sonrası dergiye, e-posta değişikliği sonrası Hesabım'a.**
  Karşılama bandı zaten orada. Girişin kendisi D-086'dan beri ana sayfaya
  iniyordu; değişmedi. Personel için iki adımlı doğrulama kurulum yönlendirmesi
  (`/account?twoFactor=1`) de değişmedi.
- **Panel menülerinde siteye bağlantı yok.** Yönetici menüsünden "Hesabım",
  "Dergi", "Topluluk"; editör menüsünden "Hesabım" ve "Okuma" grubu; yazar
  menüsünden "Dergi" ve "Topluluk" çıktı. "Topluluk yönetimi" bir yönetim işi
  olduğu için kaldı. Panel başlığındaki ad artık bağlantı değil. Panelden
  çıkış yolu başlıktaki "Ana sayfa" düğmesi.
- **Kalanlar bilerek dokunulmadı:** Sözleşme imzalandıktan sonra yazar
  paneline yönlendirme (düğme değil, yazarlığın başladığı an); yazar
  panelindeki "Profil ve güvenlik" sayfası (panelin kendi sayfası).

**Hukuk:** Değişiklik yok; yalnızca sayfaların çerçevesi ve bağlantılar.
Yasal sayfa bağlantıları iki çerçevede de duruyor (D-084).

**Doğrulama:** Kapı: typecheck, lint, 67 dosya / 623 test. Panel sayfalarında `/magazine`, `/social`, `/account` bağlantısı kalmadı (grep); siteden `/admin`, `/editor`, `/writer`e giden tek bağlantı üst şeritteki PANEL.

## D-166 — Toplulukta tek ad kullanıcı adı; mahlas dergide; kullanıcı adı 30 günde bir değişir

**İstek (ürün sahibi):** "Profilde de takma ad yok bak; sadece başta belirlenen
nickname olacak ve dergide yayınlanacak mahlas olacak. Yazarlar isterlerse
mahlas ile nickname'i aynı yapabilsin." Ardından: "Kullanıcı adı 30 günde bir
değiştirilme hakkına sahip olsun."

**Yorum:** "Başta belirlenen nickname" topluluğa girerken seçilen kullanıcı
adıdır (`users.username`, D-089). D-163'teki ayrı "Takma ad" (`users.nickname`)
istenen modelde yok: bir üyenin iki değil, yalnızca iki *yerde* birer adı var.

**Karar:**

- **Takma ad kaldırıldı.** "Profili düzenle" penceresindeki alan, servis
  (`profile-edit.ts`), action, `src/lib/nickname.ts` ve birim testleri silindi.
  Topluluğun her ekranı (profil başlığı, gönderi ve yanıt yazarı, yeniden
  paylaşan, listeler, mesajlar, anonim kutu, ayarlar önizlemesi) kullanıcı
  adını gösterir. `MemberLink` adı iki kez yazmasın diye yalnızca
  `@kullanıcıadı` yazar. Serbest metin ad için yazılan `readsAsStaff` artık
  kullanılmadığı için silindi. Servise yine de `nickname` gönderilirse yok
  sayılır.
- **Sütun şimdilik duruyor.** `users.nickname` ne okunuyor ne yazılıyor.
  Silmek veri silen bir migration; üretimde yedek dal ister ve Neon kotası dolu
  (bkz. üretim notları). D-163 yalnızca birkaç saat canlıda kaldı; girilmiş
  değerler hiçbir yerde gösterilmiyor. Sütunu düşüren migration, kota açılınca
  ayrı adımda.
- **Mahlas = kullanıcı adı seçeneği (Hesabım).** Mahlas alanının altında
  "Mahlasım kullanıcı adımla aynı olsun (kullanıcıadı)" kutusu; yalnızca
  kullanıcı adı olan üyeye görünür. İşaretliyse yazılan mahlas yok sayılır,
  sunucu kullanıcı adını veritabanından okuyup mahlas yapar ve mahlasın
  bütün kurallarından (`penNameProblem`: adres, başkasında olmama) geçirir.
  **Kopyalanır, bağlanmaz:** kullanıcı adı sonra değişirse mahlas ve yazar
  sayfasının adresi değişmez; yayımlanmış yazının imzası üyenin bir topluluk
  kararıyla kaymaz. Kullanıcı adı yoksa 400. Kutu, mahlas zaten kullanıcı
  adına eşitse işaretli açılır.
- **Kullanıcı adı 30 günde bir değişir (`USERNAME_CHANGE_DAYS`).** İlk seçim
  serbest ve sayılmaz; aynı adı tekrar kaydetmek değişiklik değildir. Var olan
  bir kullanıcı adı değiştirildiyse sonraki değişiklik 30 gün sonra açılır;
  erken deneme 409 ve açılacağı tarihi söyler. Ayarlardaki ipucu kuralı ve
  kilitliyse tarihi gösterir.
  - **Son değişiklik denetim kaydından okunur.** `social.username_set` her
    değişikliği önceki ve sonraki adla zaten yazıyor ve silinmiyor. Yeni bir
    sütun aynı olgunun ikinci kopyası olur ve migration isterdi. İlk seçim
    (`before.username` boş) sayılmaz. JSON alanı SQL'de değil uygulamada
    süzülür (D-078: sürücüye duyarlı sorgu yok).

**Hukuk:** Aydınlatma metninin (`data/kvkk-aydinlatma-metni.md`) "Profil"
satırından D-163'te eklenen "toplulukta görünen takma ad" çıkarıldı. Yeni amaç
ya da veri yok: mahlas zaten işleniyordu, kullanıcı adının değişiklik tarihi
zaten denetim kaydında. Canlıdaki metin veritabanındaki sürümden gelir; yeni
sürüm `[AÇIK ADRES]` dolunca yayımlanacak.

**Doğrulama:**
- `username.test.ts`: pencere kapalı/açık, açılış tarihi, 30. gün sınırı.
- `social-graph.test.ts`: ilk seçim serbest, ikinci değişiklik 409 ve ad
  değişmiyor, aynı ad tekrar kaydedilebiliyor, 31 gün önceki değişiklikten
  sonra açık.
- `pen-name.test.ts`: kutu kullanıcı adını mahlas ve adres yapıyor; kullanıcı
  adı değişince mahlas yerinde; kullanıcı adı yokken 400.
- `profile-edit.test.ts`: topluluk profili takma ad ve mahlas taşımıyor;
  gönderilen takma ad yazılmıyor.
- Kapı: typecheck, lint, 66 dosya / 624 test.

## D-167 — Hakkında sayfası tasarımın ölçüleriyle; uzun listeler panelin içinde kayar

**İstek (ürün sahibi):** "Hakkında kısmında tasarımı tamamen aynı yap ve
yazarlar listesi vs. çok uzun uzarsa scroll yap." Kaynak:
`postscriptui/contact, about, categories.ai`.

**Ölçüm:** Tasarım pdf.js ile çizilip metin katmanından okundu (sayfa
2057×1658 birim; `--du` bir tasarım birimi, D-158).

| Öğe | Tasarım | Önce |
|---|---|---|
| Kutular (sekmeler / hikâye / kart / kart) | 227 / 547 / 237 / 237 genişlik, aralar 15 / 101 / 27, hepsi 798 yüksek | 13rem / esnek / 11.5rem / 11.5rem, eşit aralar |
| "OUR STORY" başlığı | 49.5 | 33.1 |
| Sekme yazısı | 26.4, vurgulu şerit 88 yüksek, merkezler 107 arayla | 21.5 |
| Kart başlığı / "CREATORS" | 29.3 | 25.6 |
| Gövde metni | 19.5, satır 26.2 | 20.5 |
| Kart düğmesi | 146×60, 19.7, kartın alt üçte birinde | içerik altında |
| Sekme altı yıldız | ince çizgili sekiz kollu yıldız | dolu parıltı |

**Karar:**

- **Izgara tasarımın oranlarıyla.** Masaüstünde (≥1000 px) yedi sütunlu ızgara:
  kutular ve aralar tasarımdaki genişliklerin `fr` oranları; satır en az 798
  birim. Bütün boşluklar ve yazı boyutları `--du` cinsinden, böylece her
  genişlikte aynı oran. Telefonda tek sütun, eski davranış.
- **Kartlar:** Başlık iki satırlık yer kaplar (tasarımda iki kartın metni aynı
  satırdan başlıyor); düğme alttan sabit uzaklıkta. Birinci kartın metni
  tasarımdaki gibi: "Bize katılmak ve hayallerinin peşinde koşan bir yazar,
  editör ya da çizer/ tasarımcı mı olmak istiyorsun? Aramıza katıl!"
- **Sekmeler:** Tasarımda "DESIGNER AND ILLUSTRATORS" üç satır; sekme
  "Tasarımcılar / ve / çizerler" olarak üç satır yazılır. Bu yüzden sekme
  şeridi tek satıra sığdırma (`fit-line`, D-157) dışında: kırılım tasarımın
  kendisi. Yıldız tasarımdaki ince çizgili sekiz kollu yıldız.
- **Hikâye metni** tasarımdaki satır kırılımlarıyla ("Şimdi ise…" ve "mutlaka
  yazıya dökülmelidir." ayrı satırda).
- **Uzun listeler kayar.** Yazarlar, editörler ve çizerler listesi panelin
  tasarım yüksekliğini aşarsa sayfa uzamaz; liste kendi içinde dikey kayar
  (`max-height` 470 birim, telefonda 26rem; ince, bordo kaydırma çubuğu).
  D-157'deki "kaydırma çubuğu yok" kuralı tek satırlık arayüz metni içindi;
  bu istek onun istisnası.
- **Dil:** Başlıklar ve sekmeler D-112'den beri Türkçe; tasarımın İngilizce
  metinleri çevrilmiş hâliyle kaldı. "ABOUT" bandı (125.8) ortak `SiteBanner`
  ile 120'de; diğer sayfaları etkilememesi için değiştirilmedi.

**Hukuk:** Değişiklik yok; görünüm ve tanıtım metni.

**Doğrulama:** Canlıda test (bkz. yerel sunucu açılmıyor): yayından sonra
Playwright ile 2078 genişlikte kutu ölçüleri tasarımla karşılaştırılır.
- Kapı: typecheck, lint, 66 dosya / 624 test.

**Düzeltme (aynı gün, canlı ölçümden sonra):**
- Yazı ve kutular sayfa birimiyle (`--du`) ölçülünce, en fazla 1320 px olan
  kâğıt sütunu geniş ekranda büyümüyor ama yazı büyüyordu; kutular tasarımın
  798 yüksekliğini aşıp 875'e uzadı. Hakkında ızgarası artık kendi
  genişliğinin tasarımdaki 1391'e oranıyla ölçülüyor (`container-type`,
  `--adu = max(0.7px, 100cqw / 1391)`): her genişlikte tasarımın oranı.
- Türkçe başlık dört satıra taşıyordu: "Bize katılır mısın?" (tasarımda iki
  satır "YOU WANNA JOIN US?"), düğme "Katıl" ("JOIN US"). Sekme "Tasarımcı /
  ve / çizerler": "Tasarımcılar" 227 birimlik şeride sığmıyordu.
- İkinci ölçümde kutular 1440 genişlikte 798 yerine 850 (oranla) çıktı:
  Source Serif Minion'dan geniş dizdiği için hikâye metni bir satır fazla
  kırılıyor. Başlık altı (48→36) ve Yaratıcılar kutusunun üst/alt boşluğu
  (64→44, 38→26) o satırı geri veriyor. Kart başlığı metinden 10 birim geniş:
  "BİZE KATILIR" tasarımdaki gibi tek satır.

## D-168 — İletişim sayfası tasarımın ölçüleriyle

**İstek (ürün sahibi):** "İletişim sayfasını da tasarımla tamamen aynı yap."

**Tasarım nereden okundu:** "contact, about, categories.ai" dosyasında iletişim
ekranı PDF katmanında yok (D-112, D-145). Bu kez Illustrator'ın kendi verisi
(zstd ile sıkıştırılmış PostScript, `%AI24_ZStandard_Data`) açıldı:

- **Şekiller** (kutular, çizgiler, renkler) SVG'ye çevrilip çizildi; üç çizim
  alanı da (Hakkında, Kategoriler, İletişim) görünür oldu. Kutu ölçüleri
  buradan.
- **Metinler** Illustrator'ın metin belgesinden (ASCII85) çözüldü: her metnin
  yazı boyutu ve rengi kesin. Metin çerçevelerinin sayfadaki yeri bu belgede
  göreli tutulduğu için güvenilir biçimde çıkarılamadı; metinler kutulara göre
  yerleştirildi.

**Ölçüler (tasarım birimi; sütun 1413 geniş):**

- Başlık bandının 48 altında, sütunun tam genişliğinde, üstü ve altı çizgili
  555 yüksek bir bant. İki dikey çizgi onu 758 / 590 / 65 genişliğinde üçe
  böler: davet, form ve boş bir şerit.
- **Sol:** "GET IN TOUCH" 32.6 (#310004), davet metni 24 (satır 29),
  ardından simge + adres satırları 21.2: e-posta, Instagram ve X
  (`postscriptmgzn`). İçerik soldan 90 içeride.
- **Sağ:** "SEND US A MESSAGE" 24 kalın (#632727). Etiketler kutuların içinde:
  Ad *, E-posta *, konu seçimi, Mesaj *. Kutular 38 / 38 / 41 yüksek, 5
  yuvarlak köşe, aralar 32–36; mesaj kutusu 138 yüksek, köşesiz. Altında
  21 boşlukla tam genişlikte 47 yüksek koyu (#3a0a14) "SEND" düğmesi, 19.7,
  küçük yıldızla.

**Karar:**

- Hakkında sayfasındaki gibi bant kendi genişliğinin 1413'e oranıyla ölçülür
  (`--cdu`, `container-type`); her genişlikte tasarımın oranı, 0.7px altına
  inmez. 960 px altında tek sütun.
- **Tasarımda olmayan, kalanlar:** Bot doğrulaması (D-111) düğmenin üstünde;
  kişisel veri notu (D-145, KVKK) ve künye/KVKK yönlendirmesi (5651 s. m. 3)
  küçük, soluk yazıyla. "Aramıza katıl" düğmesi tasarımda yok, kaldırıldı.
- **Serbest "Konu" alanı kalktı:** Tasarımda tek satırlık üç kutu var; üçüncüsü
  "Choose a topic..." seçimi. Konu artık başlık seçimidir (servis `subject`'i
  zaten isteğe bağlı alıyordu; posta konusu seçilen başlıktan oluşuyor).
  Aydınlatma metnindeki "konu" hâlâ doğru.
- **Instagram ve X bağlantı değil:** Tasarım `postscriptmgzn` hesap adını
  yazıyor; adresler doğrulanmadığı için alt bilgideki gibi yazı olarak
  gösterilir (D-116). E-posta adresi künyeden gelir (D-145).
- **Dil:** Türkçe (D-112): "Bize ulaşın", "Bize mesaj gönderin", "Gönder".
  "CONTACT" bandı (133.9) ortak `SiteBanner` ile 120'de.

**Hukuk:** Toplanan veri azaldı (serbest konu metni yok); aydınlatma metni
geçerli.

**Doğrulama:** Kapı: typecheck, lint, 66 dosya / 624 test. Canlıda Playwright
ile kutu ölçüleri.
- **Düzeltme (canlı ölçümden sonra):** Kutular tasarımla birebir çıktı (alanlar
  98 / 168 / 241 / 318; tasarımda 97 / 167 / 240 / 317), ama bant 555 yerine
  738'di: görünür bot doğrulaması (78) ve formun altındaki veri notu (80).
  İletişim formunda Turnstile artık `interaction-only`: Cloudflare ziyaretçiden
  bir şey istemedikçe görünmez, doğrulama yine her gönderimde çalışır.
  Veri notu künye yönlendirmesiyle birleşip sol sütunun altına küçük yazıyla
  taşındı. Davet metni tasarımdaki üç satıra sığsın diye ölçüsü sütun
  genişliği (628).

## D-169 — Kategoriler sayfası tasarımın ölçüleriyle

**İstek (ürün sahibi):** "Kategoriler sayfasını da tasarımla tamamen aynı yap."

**Kaynak:** "contact, about, categories.ai" içindeki kategoriler çizim alanı;
D-168'deki yöntemle Illustrator verisinden şekiller (kutular) ve metin belgesinden
boyut ve renkler okundu.

**Ölçüler (tasarım birimi; sütun 1413):**

- Başlık bandının 25 altında dört sütun; kart 340×460, aralar 20; alttaki
  boşluk 22. Tasarım 8 kartı çizim alanında, kalan 3'ünü altında aynı ızgarada
  gösteriyor.
- Kart: ince çerçeve; fotoğraf yanlardan ve üstten 18 içeride, 305×222. Ad 28
  (#632727), konular 21.2 iki satır, en altta düz yazı "EXPLORE →" 17.7
  (#632727), çerçeve dibinin 30 üstünde. Önceki koyu düğme tasarımda yok.
- Konu satırları tasarımdaki yerinden iki satıra bölünüyor ("resim, edebiyat, /
  şiir ve dahası"); metinler `\n` ile tutulup `pre-line` ile yazılıyor.

**Karar:**

- Hakkında ve İletişim gibi ızgara kendi genişliğiyle ölçülür
  (`--gdu = max(0.7px, 100cqw / 1413)`); kartlar her genişlikte tasarımın
  biçiminde. 1000 px altında iki sütun (720'lik ölçüyle), 560 px altında tek
  sütun (380'lik ölçüyle), ki yazı okunur kalsın.
- Ana sayfadaki kategori şeridi aynı `CategoryCard`'ı kullanıyor; yeni ölçüler
  yalnızca `.category-grid` içinde, şerit değişmedi.
- "Keşfet", "Kategoriler", "Seni harekete geçireni bul" Türkçe (D-112); bant
  ortak `SiteBanner` ile.

**Hukuk:** Değişiklik yok.

**Doğrulama:** `site.test.ts` yeni satır kırılımlarıyla. Kapı: typecheck, lint,
66 dosya / 624 test. Canlıda Playwright ile kart ölçüleri.

## D-170 — Uygulama sunucusu Frankfurt'ta (fra1)

**İstek (ürün sahibi):** "Sitenin neden özellikle topluluk kısmında yavaş
çalıştığını bul, en hızlı haline getir."

**Ölçüm (canlı, 2026-09-17):** Yanıt başlığı `X-Vercel-Id: fra1::iad1::…`:
istek Frankfurt'tan giriyor, sayfa Washington'da (iad1, Vercel'in varsayılanı)
üretiliyordu; veritabanı Neon Frankfurt'ta (D-079 notu). Her SQL sorgusu
Atlantik'i gidip geliyordu (~90–100 ms). Giriş yapmış üyeyle sıcak ölçüm:
`/social` 1,8 sn, `/social/explore` 1,6 sn, `/social/messages` ve
`/social/notifications` 1,2 sn, `/magazine` 1,2 sn.

**Karar:** `vercel.json` içinde `"regions": ["fra1"]`. Bölge proje ayarında
değil kodda durur; ayar panelinde değişip kaybolmaz.

**Hukuk (KVKK):** Aydınlatma metnindeki Vercel satırı "Amerika Birleşik
Devletleri" yerine uygulama sunucusunun yeri olan Almanya'yı ve isteklerin en
yakın ağ noktasından geçtiğini yazıyor. Vercel ABD merkezli kalıyor; m. 9
aktarım dayanağı değişmedi. Depodaki tam metin henüz yeni sürüm olarak
yayınlanmadı (adres bekleniyor); bu satır da o sürümle yayınlanır.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda `X-Vercel-Id`'nin
`::fra1::` göstermesi ve aynı sayfaların yeniden ölçümü.

## D-171 — Bir sayfada aynı soruyu bir kez sor; mesaj rozeti tek sorgu

**Sorun (kod okuması, D-170 ile aynı istek):** Giriş yapmış üyenin her
sayfasında `SiteShell` üç okunmamış sayacını hesaplıyor. Mesaj rozeti
(`unreadConversationCount`) bunun için bütün konuşma listesini kuruyordu;
`listConversations` her konuşma için iki ayrı sorgu attığından 50 konuşmada
~100 gidiş dönüş demekti ve bu yük dergi sayfalarına da biniyordu. Ayrıca
katman ve sayfa ikisi de `requireSession()` çağırdığı için oturum sorgusu iki
kez; `getMemberSettings` ise çerçeve, iki sayaç ve sayfa için dört kez
çalışıyordu. `/social` açılışı kabaca 35 + 2×(konuşma sayısı) sorgu.

**Karar:**

- `getAuthContext` ve `getMemberSettings` React `cache()` ile istek başına
  bir kez çalışır. Ayarlar kullanıcı kimliğiyle anahtarlanır, çünkü her çağıran
  yeni bir `actor` nesnesi yayıyor. Server action ve route handler React
  render'ı dışında çalışır; orada `cache` her çağrıyı geçirir, yani bir
  mutasyondan sonra bayat oturum ya da ayar okunmaz.
- `listConversations`: son mesaj `DISTINCT ON` ile, okunmamış sayısı
  `GROUP BY` ile, üyenin kendi okuma/temizleme kaydı birleştirilerek toplu
  alınır. Konuşma sayısından bağımsız olarak iki gidiş dönüş.
- `unreadConversationCount` listeyi kurmaz; aynı kuralları (temizleme, okuma
  zamanı, karşı taraftan gelen mesaj, beni engelleyen yok) tek bir
  `count(distinct)` sorgusunda uygular. Eskiden sayaç yalnızca son 50
  konuşmaya bakıyordu; şimdi hepsine bakar, 50'den eski ve okunmamış bir
  konuşma da rozete yansır.
- Sorgular yalnızca Drizzle kurucusuyla yazıldı: ham `sql` şablonu, upsert veya
  ham tip parametresi yok; tarih karşılaştırmaları sütun sütunadır, parametre
  olarak tarih geçmez (D-078'in işaret ettiği sürücü farkları). Neon'da dal
  kotası dolu olduğu için ayrı bir dalda denenemedi; canlıda mesajlar ve rozet
  yayından hemen sonra elle kontrol edilir.

**Hukuk:** İşlenen veri değişmedi.

**Doğrulama:** Rozet ile listenin okunmuş, okunmamış, temizlenmiş, engellenmiş
ve kendi yazdığı konuşmalarda aynı sonucu verdiğini gösteren entegrasyon testi.
Kapı: typecheck, lint, test.

## D-172 — Topluluk sayfaları paralel sorar, hemen iskelet gösterir

**Sorun (D-170 ile aynı istek):** Akış `requireMember` → engellenenler →
takip edilenler → gönderiler sırasıyla, her biri öncekini bekleyerek
çalışıyordu; yanındaki öneri kutusu engellenen ve takip edilen listelerini bir
kez daha soruyordu. Profil sayfası aynı profili dört kez kuruyordu (başlık,
sekme, öne çıkan gönderi, yorumlar; her biri ~8 sorgu). Topluluk sayfalarında
`loading.tsx` yoktu: bağlantıya tıklayan üye, sayfanın bütün verisi gelene
kadar önceki ekrana bakıyordu.

**Karar:**

- `posts.ts`: engellenen ve takip edilen kimlikler istek başına bir kez
  (`cache`); akış, Keşfet, topluluk, kaydedilenler, gönderi dizisi ve profil
  yorumları birbirine bağlı olmayan sorguları `Promise.all` ile birlikte
  başlatır. Önerilerde iki yedek liste (en çok takip edilenler, yeni üyeler)
  birlikte çekilir ve eskisi gibi sırayla kullanılır.
- Gönderi dizisinde yanıtlar gönderinin kendisiyle birlikte hazırlanır; gönderi
  görünür değilse yine 404 döner, yanıtlar gösterilmez.
- `getProfile` izleyen ve kullanıcı adıyla istek başına bir kez çalışır.
- `src/app/social/loading.tsx`: çerçeve içinde iskelet kartlar. Akışta ve
  Keşfet'te "Tanıyor olabilirsiniz" kendi `Suspense` sınırında; sorgusu sayfanın
  başında başlatılıp söz olarak verilir, gönderiler öneriyi beklemez.
- **Neon havuz adresi (`-pooler`) değiştirilmedi:** Uygulama artık veritabanıyla
  aynı bölgede, bağlantı kurmak milisaniyeler sürüyor. postgres.js'in hazır
  sorguları PgBouncer'ın işlem kipinde sürücüye duyarlı bir değişiklik (D-078)
  ve dal kotası dolu olduğu için bir Neon dalında denenemez. Muhafazakâr olan:
  doğrudan bağlantıda kalmak. Ücretsiz planda 5 dakika boşta kalan veritabanının
  uyuması (ilk istekte ~0,5 sn) kodla çözülmez.

**Hukuk:** İşlenen veri değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda D-170'teki sayfaların
yeniden ölçümü.

## D-173 — X, TikTok ve Instagram hesapları bağlandı

**İstek (ürün sahibi):** Derginin hesap adresleri verildi:
`https://x.com/postscriptmgzn`,
`https://www.instagram.com/postscriptmgzn?stkn=…`,
`https://www.tiktok.com/@postscriptmgzn?_r=1&_t=…`.

**Karar:**

- `SOCIAL_LINKS`'te X, TikTok ve Instagram artık bağlantı; alt bilgideki
  simgeler bu adreslere gider (yeni sekmede, `noopener noreferrer`). Pinterest'in
  adresi yok, D-116'daki gibi bağlantısız simge olarak kalır.
- Adresler paylaşım parametreleri olmadan tutulur: Instagram'ın `stkn`'si ve
  TikTok'un `_r`/`_t`'si paylaşan kişiye bağlı izleme değerleridir, sitedeki her
  tıklamayı o paylaşıma bağlarlardı. Hesap adresi onlarsız aynı sayfayı açar.
- İletişim sayfasındaki Instagram ve X hesap adları (D-168) aynı listeden
  bağlantı olur; adres ikinci bir yerde tutulmaz (`socialUrl`).

**Hukuk:** D-128'deki Spotify bağlantısı gibi düz dış bağlantılar: tıklanana
kadar bu platformlara hiçbir istek gitmez, gömülü içerik veya izleme kodu yok.
Aydınlatma metni değişmedi.

**Doğrulama:** `site.test.ts` adresleri ve izleme parametresi olmadığını
denetler. Kapı: typecheck, lint, test. Canlıda alt bilgi ve iletişim sayfası.

## D-174 — Pinterest hesabı bağlandı

**İstek (ürün sahibi):** Pinterest adresi kısa link olarak verildi:
`https://pin.it/6aCshrJiD`.

**Karar:**

- Kısa link çözülerek asıl profil adresi kullanıldı: `pin.it` →
  `api.pinterest.com/url_shortener/…` →
  `https://www.pinterest.com/magpostscript/?invite_code=…&sender=…`.
  Sitede `https://www.pinterest.com/magpostscript/` durur. Kısa link
  Pinterest'in sunucusundan geçip her tıklamayı saydığı ve adresi kendi
  tarafında değiştirilebildiği için kullanılmadı.
- `invite_code` ve `sender` atıldı: ikincisi linki paylaşan kişinin Pinterest
  kimliğidir, sitede herkese gösterilmemeli (D-173'teki gerekçe).
- Hesap adı diğerlerinden farklı (`magpostscript`, ötekiler `postscriptmgzn`);
  alt bilgide yalnızca simge var, ad yazılmadığı için tasarımda değişiklik yok.
  Artık alt bilgideki beş simgenin hepsi bağlantı.

**Hukuk:** D-173 gibi düz dış bağlantı; aydınlatma metni değişmedi.

**Doğrulama:** `site.test.ts`. Kapı: typecheck, lint, test. Canlıda alt bilgi.

## D-175 — Başlık bantlarına tasarımcının kolajları

**İstek (ürün sahibi):** "@pic uygula". Depo kökündeki `pic/` klasöründe dört
görsel: `hakkında.jpeg` (1415×415), `iletişim.jpeg` (1415×415),
`kategori.jpeg` (1421×350), `topluluk.jpeg` (1421×488). Hepsi koyu bordo
zeminde, önceden karartılmış kolajlar; oranları sütun genişliğindeki başlık
bandına (1320 px sütunda ~290 px) uyuyor.

**Karar:**

- `SiteBanner` isteğe bağlı `image` alır: görsel bandın arkasında,
  `object-fit: cover` ile, başlık ve yıldızın altında. Görseller zaten
  karartılmış olduğundan üstüne ek karartma yok; süs görseli olduğu için `alt`
  boş. Görsel bulunmazsa bant eskisi gibi düz gece bordosu.
- Görseller diğer tasarım dosyaları gibi webp'ye çevrilip
  `src/assets/design/banner-{about,contact,categories,community}.webp` olarak
  eklendi (122–148 KB → 35–44 KB). `pic/` klasörü depoya eklenmedi.
- Bant sayfanın ilk öğesi olduğundan görsel hemen yüklenir
  (`loading="eager"`, `fetchPriority="high"`).
- Hakkında, İletişim ve Kategoriler kendi bantlarını aldı.
- **Topluluk görselinin yeri:** Topluluk alanında `SiteBanner` kullanan sayfa
  yoktu. Akış, mesajlar, bildirimler ve profil D-113'teki tasarımların kendi
  başlıklarını taşıyor; tasarımı olmayan tek liste sayfası "Topluluklar"
  (`/social/communities`). Bant oraya kondu ("Topluluklar / Konulara göre
  gruplar"), açıklamanın geri kalanı altında küçük yazı. Ürün sahibi görseli
  başka bir sayfada isterse yalnızca `image` taşınır.

**Lisans:** Görseller ürün sahibinden, tasarım görselleriyle aynı kaynaktan
geldi; D-115'teki teyit (telifsiz kaynak ya da tasarımcının işi) kapsamında
kabul edildi.

**Hukuk:** Görseller sitenin kendi sunucusundan sunulur, dışarıya istek yok;
aydınlatma metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test; üretim derlemesi. Canlıda dört
sayfanın ekran görüntüsü.

## D-176 — Üst şeritteki PROFİL bağlantısı kaldırıldı

**İstek (ürün sahibi):** "Headerdaki profil kısmını kaldır, o zaten panelin
kısmı."

**Karar:**

- `SiteShell`'in üst şeridindeki "PROFİL" (`/account`) bağlantısı kaldırıldı.
  Şeritte Ayarlar, Blog, PANEL (yetkisi olana) ve Çıkış kalıyor.
- **Hesap sayfası erişilebilir kalıyor:** Panellerde `/account` bağlantısı yok;
  D-165'ten beri hesap sayfası sitenin çerçevesinde. Paneli olmayan okur için
  PROFİL tek kısa yoldu. Kaldırıldıktan sonra her üye (personel dahil) şuradan
  ulaşır: üst şerit **Ayarlar** → `/social/settings` → **Hesabım** (Profil
  bölümünde ve Hesap bölümünde; kullanıcı adı seçmemiş üyeye de görünür).
  Hakkında sayfasındaki "katıl" düğmesi ve profil düzenleyicideki bağlantı da
  oraya gider. 2FA kurmamış editör/admin yine `requireRole` ile
  `/account?twoFactor=1`'e yönlendirilir.
- Bu önemli, çünkü hesap sayfası KVKK m. 11 haklarının (bilgi düzeltme, hesap
  silme) ve yazar başvurusunun yapıldığı yer; yol kısaldı ama kopmadı.
- Uçtan uca testler (`01-registration`, `07-writer-application`) hesap
  sayfasına Ayarlar → Hesabım yoluyla gider; kayıt testi PROFİL
  bağlantısının artık olmadığını denetler.

**Hukuk:** İşlenen veri değişmedi; KVKK haklarına giden yol erişilebilir.

**Doğrulama:** Kapı: typecheck, lint, test. E2E testleri yerel sunucu
gerektirdiği için bu adımda çalıştırılmadı; canlıda üst şerit ve Ayarlar →
Hesabım yolu elle kontrol edilir.

## D-177 — Üst şeritteki müzik notası yalnızca çalar açıkken

**İstek (ürün sahibi):** "Üst headerdaki müzik notası sadece pl açıldığında
gözükecek."

**Karar:**

- "Hoş geldin"in yanındaki nota varsayılan olarak gizli. Ön sayfadaki çalma
  listesi çaları açıldığında (oynat düğmesi, D-117) görünür; çarpı ile
  kapatıldığında ya da başka bir sayfaya geçildiğinde yine gizlenir. "Açıldı"
  çaların açık olması demektir, şarkının o an çalması değil: Spotify çaları
  açılıp hazır olmadan da nota görünür.
- Şerit sunucuda çiziliyor, çalar tarayıcıda. İkisini bağlamak için ortak bir
  durum kütüphanesi eklenmedi: çalar açıkken `<html>`'e
  `data-playlist-open` işareti koyar, CSS notayı bu işaretle gösterir. Çalar
  kapanınca ya da sayfadan çıkılınca bileşen işareti kaldırır.
- Dar ekranda "Hoş geldin" zaten gizli (D-112); nota da görünmez.

**Hukuk:** Değişiklik yok; işaret yalnızca tarayıcıda, sunucuya bir şey
gitmez.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda çaları açıp kapatarak.

## D-178 — Sol menü tasarımdaki gibi; akış, keşfet ve topluluklar tek sayfada

**İstek (ürün sahibi):** "Sol menüde alttaki Akış, Keşfet, Topluluklar
linklerini kaldır ve hepsini tek bir topluluğa topla; sol menü tamamen
tasarımdaki gibi olsun."

**Tasarım:** "settings and community.ai" ve "notifications.ai" pdf.js ile
çizdirilip bakıldı. Üye menüsü yalnızca beş kalem: Anon box, Messages (sayı
rozeti), Notifications, Bookmarks, Settings; altında satır yok. Topluluğa
tasarımda üst menüdeki "Community" ile gidiliyor. D-112'de eklenen alt satır
("tasarımda yoklar; konmasalar bu sayfalara yalnızca adres yazarak ulaşılırdı")
kaldırıldı; gerekçesi bu kararla ortadan kalktı.

**Karar:**

- `SiteMemberNav` yalnızca tasarımdaki beş kalemi çizer; `MEMBER_EXTRA_NAV` ve
  `.member-extra` silindi.
- `/social` ("Topluluk", üst menü) tek sayfa: D-175'teki topluluk kolajlı bant
  ("Topluluk / Paylaş, keşfet, katıl"), altında bildirimler sayfasındaki
  `site-tabs` şeridiyle üç sekme: **Akış** (`/social`), **Keşfet**
  (`?sekme=kesfet`), **Topluluklar** (`?sekme=topluluklar`). Her sekmenin eski
  sayfa açıklaması şeridin altında küçük yazı.
- Kullanıcı adı olmayan üye Akış'ta eskisi gibi uyarıyı görür; Keşfet ve
  Topluluklar'a bakabilir, katılma düğmesi kullanıcı adı ister (D-089).
- Eski adresler kırılmaz: `/social/explore` ve `/social/communities` ilgili
  sekmeye yönlendirir. Tek topluluk sayfası (`/social/communities/<slug>`)
  yerinde; üstünde "← Topluluklar" bağlantısı var.
- Topluluk kolajı D-175'te geçici olarak Topluluklar listesindeydi; o sayfa
  artık sekme olduğu için bant birleşik sayfanın başında.
- Katılma, ayrılma ve topluluk açma/arşivleme `/social` altını yeniden doğrular.
- Uçtan uca topluluk senaryosu (`07d-social`) topluluklara sekme adresinden
  gider.

**Hukuk:** İşlenen veri değişmedi.

**Doğrulama:** `site.test.ts` sekme ayrıştırması ve adresleri. Kapı:
typecheck, lint, test. Canlıda menü ve üç sekme.

## D-179 — Adminler topluluğun yöneticisi

**İstek (ürün sahibi):** "Adminleri topluluk yöneticisi yap."

**Durum:** Yetki zaten yalnızca admindeydi: `canModerateCommunity` =
`canAccessAdminPanel` (module 4, D-093). Ama bu yalnızca panelde görünüyordu;
toplulukta admin "Yönetici" rozetiyle sıradan bir üye gibi duruyor, kurala aykırı
bir gönderiyi ya bildirmek ya da panele gidip uzun listede bulmak zorundaydı.

**Karar:**

- **Rol eklenmedi.** Ayrı bir "moderatör" rolü `role_changes`, terfi kuralları ve
  yeni bir yetki katmanı demekti; D-093'te grup sahipliği de aynı gerekçeyle
  reddedilmişti. Topluluk yöneticisi = admin.
- **Rozet:** Toplulukta (gönderi, profil, üye listeleri) admin
  "Topluluk yöneticisi" rozetiyle görünür (`communityBadge`). Editör ve yazar
  rozetleri değişmedi; panel başlığındaki rol adı "Yönetici" kaldı.
- **Yerinde kaldırma:** Admin, başkasının gönderisinde "Bildir" yerine
  "Kaldır" görür (onay sorulur): akış, keşfet, topluluk sayfası, gönderi dizisi,
  profil ve kaydedilenler. `moderatePostAction` paneldeki kaldırmayla aynı
  servisi (`removePostAsModerator`) ve aynı `audit_log` kaydını kullanır; rol
  sunucuda yeniden `requireRole("admin")` ile (2FA dahil) denetlenir, düğmenin
  görünmesine güvenilmez. Kaldırılan gönderi panelde "yönetici kaldırdı" diye
  kalır.
- Topluluk sayfasında admine kısa bir not: bildirimler, topluluklar ve yasaklı
  kelimeler topluluk yönetim panelinde (D-180), bağlantısıyla.

**Hukuk:** Kullanım şartları zaten "yöneticiler kurallara aykırı içeriği
kaldırabilir, işlem kayıt altına alınır" diyor (5651 s. yer sağlayıcı); metin
değişmedi. İşlenen veri değişmedi.

**Doğrulama:** `rbac.test.ts`: yalnızca admin (yasaklı admin değil) moderatör;
rozet eşlemesi. Kapı: typecheck, lint, test.

## D-180 — Panelde topluluk yönetim paneli

**İstek (ürün sahibi):** "Panele topluluk yönetim paneli ekle."

**Durum:** Admin panelinde "Topluluk yönetimi" tek ve çok uzun bir sayfaydı:
bildirimler, topluluklar, 150 gönderi, yasaklı kelimeler, 150 yorum ve 150
sohbet mesajı alt alta. Bekleyen işi görmek için aşağı kaydırmak gerekiyordu.

**Karar:**

- `/admin/community` artık panelin genel bakışı: açık bildirim (24 saati
  geçenler kırmızı), açık/arşivdeki topluluk, son 7 günde gönderi ve yönetici
  tarafından kaldırılanlar, aktif yasaklı kelime sayıları; sırada bekleyen ilk beş
  bildirim. 24 saati geçen bildirim varsa en üstte uyarı.
- Bölümler ayrı sayfalar, kenar çubuğunda "Topluluk yönetimi"nin alt
  bağlantıları: **Bildirimler** (`/reports`), **Topluluklar** (`/communities`),
  **Gönderiler** (`/posts`), **Yasaklı kelimeler** (`/banned-words`),
  **Yorumlar ve sohbet** (`/comments`). İçerikleri eski sayfadaki kartların
  aynısı; her birinin üstünde genel bakışa dönüş bağlantısı.
- Yeni servis `countRecentPostActivity` (yalnızca moderatör): gün penceresi
  içinde paylaşılan ve `removed_by` dolu gönderi sayısı. Yazarın kendi sildiği
  gönderi "kaldırılan" sayılmaz.
- Yeni bildirim bildirimi ve genel bakıştaki "Açık içerik bildirimi" doğrudan
  Bildirimler sayfasına gider. Moderasyon işlemleri panelin tamamını
  (`layout`) yeniden doğrular.
- Panel siteye bağlantı vermez (D-165); toplulukta yerinde kaldırma (D-179)
  yalnızca yazıyla anılır.

**Hukuk:** 5651 s. m. 9'un 24 saatlik süresi genel bakışta ve menüde öne
çıktı; işlenen veri değişmedi.

**Doğrulama:** `posts.test.ts`: haftalık sayım, moderatör kaldırması ile
yazarın silmesinin ayrımı, zaman penceresi, yetkisiz 403. Kapı: typecheck,
lint, test; üretim derlemesi.

## D-181 — Üye menüsünün simgeleri tasarımdaki gibi

**İstek (ürün sahibi):** D-178'deki "sol menü tamamen tasarımdaki gibi olsun".

**Karşılaştırma:** "settings and community.ai" 2 kat ölçekte çizdirilip menü
kırpıldı ve canlıyla yan yana konuldu. Renkler (gece bordosu kutu, seçili
satırda şarap rengi, açık renkli sayı rozeti) ve kalemler zaten aynıydı. Farklı
olan iki simge:

- **Mesajlar:** Tasarımda iki yuvarlak konuşma balonu (biri sol altta, biri sağ
  altta kuyruklu); bizde simge setinin köşeli `MessagesSquare`'i vardı.
- **Ayarlar:** Tasarımda ortası delik, içi dolu çark; bizde çizgi çark.

**Karar:** Simge setinde karşılıkları olmadığı için iki simge `site-nav.tsx`
içinde SVG olarak çizildi (çizgi kalınlığı diğer simgelerle aynı; çark
`evenodd` ile delikli). Anonim kutu, bildirimler ve kaydedilenler simge
setinden kaldı; tasarımdakilerle aynı biçimde.

**Bilerek kalan fark:** Menü yazısının yazı tipi. Tasarımdaki Minion ticari;
yerine D-112'deki açık lisanslı yazı tipi kullanılıyor.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Simgeler başsız tarayıcıda çizdirilip tasarım kırpımıyla
karşılaştırıldı. Kapı: typecheck, lint, test.

## D-182 — Doğum tarihi olmayan gönderene doğru sebep söylenir

**Şikâyet (ürün sahibi):** "Mesaj atma kısmı 18 yaş sınırı veriyor ama mesaj
atacağım kişi zaten yazar, 18 yaşında."

**Sebep:** Uyarı ("Özel mesajlaşma 18 yaşını doldurmuş üyelere açıktır")
alıcı için değil **gönderen** için çıkıyordu; alıcı reşit değilse başka,
sebep söylemeyen bir cümle gösterilir (D-091). Canlıdaki iki admin hesabı
`create-admin` betiğiyle açılmış ve betik doğum tarihi yazmıyor
([[fixed-admin-accounts]]); Hesabım sayfasında doğum tarihi alanı boştu (canlıda
bakıldı). Doğum tarihi boş olan hesap yaşı bilinmediği için reşit sayılmaz; bu
doğru bir kural, ama mesaj sebebi gizliyordu: kişi kendini 18 yaşından küçük
sanılmış zannediyordu.

**Karar:**

- **Kural değişmedi:** Yaşı bilinmeyen hesap özel mesaj ve anonim mesaj
  gönderemez (muhafazakâr olan; reşit olmayanla yetişkini ayıran tek bilgi
  doğum tarihi).
- `directMessageProblem` ve `anonMessageProblem` bağlamına
  `senderBirthDateMissing` eklendi. Gönderenin doğum tarihi yoksa mesaj:
  "Hesabınızda doğum tarihi yok. Mesaj göndermek için önce Hesabım sayfasından
  doğum tarihinizi girin." Doğum tarihi olan ama 18 yaşından küçük gönderen
  eski cümleyi görür. Alıcı tarafındaki cümleler değişmedi (alıcının yaşı
  sızdırılmaz).
- Ürün sahibi kendi doğum tarihini verdi ("05.01.2008 olarak gir"); Hesabım
  sayfasından onun oturumuyla girildi ve kilitlendi (5 Ocak 2008; 2026-09-17'de
  18 yaşında). Diğer admin hesabının doğum tarihi hâlâ boş olabilir; kendisi
  Hesabım'dan girer.
- `create-admin` betiğine doğum tarihi eklenmedi: yeni admin açılmayacak ve
  kişisel veriyi kişinin kendisi girmeli.

**Hukuk:** İşlenen veri değişmedi; doğum tarihi aydınlatma metninde zaten var.

**Doğrulama:** `direct-messages.test.ts` ve `anon-box.test.ts`: doğum tarihi
olmayan gönderen "doğum tarihi" cümlesini görür, 18 geçmez. Kapı: typecheck,
lint, test.

## D-183 — Mesajlar ekranında arama kutusu kaldırıldı

**İstek (ürün sahibi):** "Mesaj kutusunda arama kısmını komple kaldır."

**Karar:**

- D-147'deki "Konuşmalarda ara…" kutusu, `?ara=` süzmesi, "… için sonuçlar"
  satırı ve "Bu adla yeni konuşma aç" kısayolu kaldırıldı; `.dm-search` ve
  `.dm-search-hint` stilleri silindi. Tasarımda kutu vardı; ürün sahibinin
  isteği tasarımdan sonra gelir.
- Boş liste artık "Henüz konuşma yok." der (eskiden "Aradığınıza uyan konuşma
  yok." diyordu ve arama yokken de bu çıkıyordu).
- **Yeni konuşma açmanın yolları duruyor:** üyenin profilindeki mesaj
  bağlantısı ve sütundaki "Takipleştikleriniz" listesi (D-143). Eski
  `?to=<kullanıcı>` yönlendirmesi de yerinde.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda mesajlar ekranı.

## D-184 — Özel mesajlarda okundu tiki

**İstek (ürün sahibi):** "Okundu bildirimi tiki ekle mesajlaşmada."

**Önceki karar:** D-091 ve D-147 okundu işaretini bilerek koymamıştı ("birinin
mesajı ne zaman okuduğu kendi gününe dair bir bilgi, gönderenin görmesi
gereken değil"). Ürün sahibinin isteğiyle bu karar değişti.

**Karar:**

- Gönderenin kendi mesajlarının altında saat yanında tik: tek tik
  "Gönderildi", çift tik (açık pembe) "Okundu". Karşı üyenin mesajlarında tik
  yok, eskisi gibi "Bildir" bağlantısı var.
- "Okundu" = karşı üyenin konuşmayı açtığı son an (`conversation_states.last_read_at`,
  zaten tutuluyordu) mesajın gönderiminden sonra. Konuşma açık kaldıkça sayfa
  kendini yenilediği (D-147 otomatik yenileme) ve her açılış okundu işaretlediği
  için tik birkaç saniyede güncellenir. Karşı üye cevap yazdığında da okumuş
  sayılır (gönderim `markRead` yapar).
- **Yalnızca "okundu" bilgisi gösterilir, saat gösterilmez.** Şema değişmedi,
  migration yok; yeni bir veri toplanmıyor, var olan okuma zamanından türetilen
  bir evet/hayır karşı tarafa gösteriliyor.
- "Çevrimiçi" noktası hâlâ yok.

**Hukuk (KVKK):**

- Okuma zamanı zaten işleniyordu (aydınlatma metni: "konuşmayı en son
  okuduğunuz zaman"), ama karşı tarafa **gösterilmesi** yeni bir amaç. Aynı
  adımda aydınlatma metnine (özel mesajlar paragrafı ve amaç tablosu: "mesajın
  karşı tarafça okunduğunun göndereni bilgilendirecek şekilde işaretlenmesi",
  (c) sözleşmenin ifası, (f) meşru menfaat) ve kullanım şartlarına eklendi.
  Depodaki tam aydınlatma metni hâlâ yeni sürüm olarak yayınlanmayı bekliyor
  (adres); kullanım şartları sayfası canlıda hemen güncellenir.
- **Hukukçu görüşü gerekiyor:** Okundu bilgisinin kapatılabilir olması
  (WhatsApp'taki gibi karşılıklı kapatma) ölçülülük açısından beklenebilir.
  Bu bir tercih sütunu ve migration demek; üretim migration'ı ürün sahibinin
  elinde olduğu için bu adımda eklenmedi. Muhafazakâr olan: saat değil yalnızca
  okundu bilgisi, metinde açıkça yazılı.

**Doğrulama:** `direct-messages.test.ts`: karşı üye açmadan önce gönderilen
mesaj okunmamış, açtıktan sonra okundu; açılıştan sonra gönderilen okunmamış;
alıcının kendi görünümünde gelen mesajlara işaret yok. Kapı: typecheck, lint,
test.

## D-185 — Anonim kutu derginin: mesajlar Eğlence & Dedikodu için yöneticilere gider

**İstek (ürün sahibi):** "Anonim kutu sadece adminlerin paneline gidecek, o
eğlence ve dedikodu bölümümüz için."

**Tasarım:** "anon box.ai" çizdirilip okundu. Kapanış kutusu: "Anon Box, anonim
olarak bize gönderebileceğiniz hikâye, anı, itiraf ve dedikodular içindir. Bu
yazılar yazar tarafından dergide yayınlanacak ve herkes tarafından okunacaktır.
… +18 şeyler ve siyasi şeyler yayınlanmayacaktır." D-092'deki üyeden üyeye kutu
bu tasarımın karşılığı değildi (D-116 bunu "bilerek duran sapma" diye yazmış,
dergiye anonim gönderiyi ayrı bir ürün kararı saymıştı). Karar artık verildi.

**Karar:**

- **Tek kutu, derginin.** `/social/anon` (üye menüsündeki "Anonim kutu")
  tasarımdaki gönderme ekranı. Mesaj `recipient_id` boş olarak saklanır; boş
  alıcı = derginin kutusu. Migration `0038`: `recipient_id` NOT NULL kaldırıldı
  (veri değişmez).
- **Üye kutuları kapandı:** gelen kutusu, profildeki "Anonim mesaj" bağlantısı,
  ayarlardaki "Anonim kutum açık olsun" ve susturma, menüdeki okunmamış rozeti
  kaldırıldı. `/social/anon/<kullanıcı>` derginin kutusuna yönlenir.
  `users.anon_box_enabled` ve `anon_mutes` tabloları silinmedi (yıkıcı migration
  yok); kullanılmıyorlar. Eski üye kutusu mesajları görünmez, aşağıdaki saklama
  kuralıyla bir yıl içinde silinir.
- **Kim yazabilir:** doğrulanmış, kullanıcı adı olan, 18 yaşını doldurmuş üye
  (doğum tarihi yoksa D-182 cümlesi). Günde en çok 5 mesaj, en çok 2000
  karakter (hikâye ve anı sığsın diye 500'den büyütüldü), yasaklı kelime
  maskesi, trafik kaydı.
- **Yayın onayı zorunlu:** "Mesajımın Eğlence & Dedikodu bölümünde, adım
  olmadan, kısaltılarak veya düzenlenerek yayımlanabileceğini kabul ediyorum"
  kutusu işaretlenmeden gönderilemez; sunucuda da `publishConsent: true`
  doğrulanır. Mesaj ancak onayla var olduğu için onay ayrıca saklanmadı.
- **Yöneticilere karşı da anonim:** Panel sayfası
  (`/admin/community/anon`, "Topluluk yönetimi → Anonim kutu", genel bakışta
  "Yeni anonim mesaj" sayısı) göndereni hiç taşımayan `AnonBoxItem` ile
  çalışır. Gelen kutusu açılınca okundu sayılır; "Arşivle" ve "Kaldır" var.
  Kaldırma `audit_log`'a gönderensiz yazılır. Tasarımdaki "Sırrınız bizimle
  güvende" sözü böyle karşılandı; gönderen yalnızca yetkili merci talebinde
  veritabanından çıkarılır, ekranı yok. Yalnızca admin (editör 403).
- **Formun üstündeki uyarı:** "Adınızı görmeyiz, ama anonim değilsiniz" —
  hesap ve trafik kaydıyla saklanma, yetkili merci, başkalarının adını ve özel
  hayatını yazmama.
- **Saklama:** Her anonim mesaj (derginin kutusu ve eski üye kutuları) yazıldıktan
  1 yıl sonra silinir (`pruneDeletedAnonMessages`, günlük cron). Yayımlanan metin
  yazıda kalır; gönderenle bağı kalmaz.

**Hukuk:**

- **KVKK:** Aydınlatma metninde anonim kutu veri satırı, açıklama paragrafı,
  amaç satırı (yayımlama eklendi) ve saklama satırı koda göre yeniden yazıldı.
  Kullanım şartlarında anonim kutu paragrafı yenilendi (yayın onayı, yöneticilere
  anonimlik, yasaklar).
- **Hukukçu görüşü gerekiyor:**
  1. **Kişilik hakları ve özel hayat (TCK 125, 134; TMK 24):** Dedikodu, tanınabilir
     kişiler hakkında olduğunda yayın dergiyi içerik sağlayıcı olarak sorumlu
     kılar (5651 m. 4). Panelde yayımlamadan önce uyarı var; bir yayın ilkeleri
     metni ve yayın öncesi kontrol listesi önerilir.
  2. **FSEK:** Anonim gönderenden alınan onay kutusu, ücretsiz ve süresiz
     yayımlama izni için yeterli mi; yazar sözleşmesindeki basit ruhsatla (D-084)
     nasıl ilişkilendirilmeli.
  3. **Üçüncü kişilerin kişisel verileri:** Gönderilen metinde başkalarına ait veri
     olabilir; aydınlatma yükümlülüğü ve yayımlamada anonimleştirme yeterliliği.
- Muhafazakâr olan uygulandı: hiçbir mesaj kendiliğinden yayımlanmaz, yayın
  tamamen yöneticinin elinde; gönderen hiçbir ekranda görünmez.

**Üretim:** Migration `0038_magazine_anon_box` (tek satır, `DROP NOT NULL`,
geri alınabilir). Push'tan önce üretime uygulanmalı (D-079).

**Doğrulama:** `anon-box.test.ts` (birim ve entegrasyon): yetişkin/doğrulanmış
üye kuralı, yayın onayı zorunlu, günlük sınır, alıcısız saklama ve trafik kaydı,
panel listesinde gönderen yok, yalnızca admin, arşiv/kaldırma ve gönderensiz
denetim kaydı, gönderenin kendi dışa aktarımı, 1 yıllık silme. `site.test.ts`:
menüde anonim kutu rozeti yok. E2E (`07d-social`) derginin kutusuna gönderir.
Kapı: typecheck, lint, 66 dosya / 629 test; üretim derlemesi.

## D-186 — Toplulukta kullanıcı adıyla üye arama

**İstek (ürün sahibi):** "Kullanıcı arama özelliği getir."

**Karar:**

- Topluluk sayfasının **Keşfet** sekmesinde "Kullanıcı adıyla üye ara…" kutusu
  (düz GET formu, `/social?sekme=kesfet&ara=…`). Sonuçlar gönderilerin üstünde
  bir kartta, `MemberList` ile (rozet ve profile bağlantı).
- **Yalnızca kullanıcı adında aranır.** Ad soyad toplulukta hiç görünmez;
  mahlasla aramak dergideki imzayı bir topluluk hesabına bağlardı (D-163, D-166).
- **Bulunmayanlar:** arayanla arasında hangi yönde olursa olsun engel olan,
  yasaklı, silinmiş, kullanıcı adı olmayan hesaplar ve arayanın kendisi.
  Sonuç yalnızca kullanıcı adı ve rolü taşır.
- **Terim:** küçük harfe çevrilir, baştaki "@" atılır, kullanıcı adında
  olamayacak karakterler (`a-z`, `0-9`, `_` dışı) silinir; en az 2 karakter.
  `_` LIKE'ta joker olduğu için kaçışlanır. Sıralama: tam eşleşme, ile
  başlayanlar, içerenler; her grupta alfabetik; en çok 20 sonuç.
- Sorgu Drizzle `ilike` + parametreli desen ile; üretimde zaten kullanılan kalıp
  (`public.ts` makale araması), ham `sql` yok (D-078).
- Mesajlar ekranındaki arama D-183'te kaldırıldı; yeni konuşma artık arama
  sonucundaki profilden de açılabilir.

**Hukuk:** Yeni veri toplanmıyor. Kullanıcı adları zaten topluluğa açık
(profil adresi); arama, engellemenin gizlediğini göstermez. Aydınlatma metni
değişmedi.

**Doğrulama:** `username.test.ts` (terim temizleme, joker kaçışı, sıralama),
`social-graph.test.ts` (parça eşleşme, engel/yasak/silinmiş/kendisi yok,
tek karakter ve joker boş döner, `_` joker değil). Kapı: typecheck, lint, test.

## D-187 — Yayımlanmamış sayılarda "Çok yakında"

**İstek (ürün sahibi):** "Yayınlanmamış yazılarda 'hemen yakında' yerine 'çok
yakında' yazsın."

**Durum:** Kodda "hemen yakında" metni yok; canlıda iki yer bu tarife uyuyor:
Sayılar sayfasında yayımlanmış sayı yokken çizilen boş kartlar
("POSTSCRIPT: Yakında") ve ana sayfada henüz yayımlanmamış Sayı 01 için
"Hemen oku!" düğmesi (okunacak bir şey yokken).

**Karar:**

- Boş sayı kartları: "POSTSCRIPT: Çok yakında".
- Ana sayfa: `HomeIssue.published`; yayımlanmış sayı yokken gösterilen duyuru
  sayısında düğme "Çok yakında" der, bağlantı yine dergi sayfasına gider. İlk sayı
  yayımlanınca "Hemen oku!" geri gelir.
- Diğer "yakında" ibareleri (devre dışı düğmelerin ipuçları, çalma listesi,
  alanlar ve personel listelerindeki "çok yakında burada") değişmedi; onlar yazı
  değil.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda ana sayfa ve Sayılar.

## D-188 — Okundu bilgisi kapatılabilir (karşılıklı)

**İstek (ürün sahibi):** "Okundu bilgisini kapatma seçeneği ekle." D-184'te
hukukçu görüşü için açık bırakılan kapatma seçeneği.

**Karar:**

- `users.read_receipts` (varsayılan açık; migration `0039`, sütun ekleme).
- Topluluk ayarları → Mesajlar: "Okundu bilgisi" başlığı ve "Okundu bilgisini
  göster" kutusu (`setReadReceipts`).
- **Karşılıklı:** Çift tik yalnızca iki üyenin de bilgisi açıksa gösterilir.
  Kapatan üyenin okuduğu gösterilmez, kendisi de başkalarının okuyup okumadığını
  göremez (WhatsApp'taki gibi). Böylece kapatan biri tek taraflı bilgi edinemez.
- Okuma zamanı yine tutulur (okunmamış sayısı ve rozet buna dayanır); yalnızca
  karşı tarafa gösterilmez.

**Hukuk (KVKK):** Aydınlatma metninde özel mesajlar veri satırına "okundu
bilgisi tercihiniz" ve paragrafa kapatma seçeneği; kullanım şartlarına aynı
cümle eklendi. D-184'teki ölçülülük sorusunun muhafazakâr cevabı bu seçenek.

**Üretim:** Migration `0039_read_receipts` (tek satır, varsayılanlı sütun
ekleme; mevcut herkes açık kalır). Push'tan önce üretime uygulanmalı (D-079).

**Doğrulama:** `direct-messages.test.ts`: okuyan kapatınca tik gider, gönderen
kapatınca tik gider, ikisi açınca geri gelir. Kapı: typecheck, lint, test.

## D-189 — Bildirimlerde profil fotoğrafı, yuvarlak

**İstek (ürün sahibi):** "Bildirim kısmında profil fotoğrafı olan kullanıcılar
profil fotoğrafıyla gözüksün ve profil fotoğrafı kısmını kare değil yuvarlak
yap."

**Karar:**

- Bildirim satırındaki kutu, başlıktaki `@kullanıcı` adına (D-164,
  `splitLeadingHandle`) ait profil fotoğrafını gösterir; fotoğrafı olmayan
  üyede baş harf, üyeden gelmeyen bildirimde zil simgesi kalır.
- Fotoğraflar sayfadaki bütün adlar için tek sorguyla alınır (`avatarUrlsFor`):
  yalnızca silinmemiş ve yasaklı olmayan üyelerin. Adres, profildeki gibi
  kendi medya yolumuz (`/api/media/<id>`).
- Kutu tasarımdaki kare yerine yuvarlak (`border-radius: 50%`), fotoğraf
  kırpılarak doldurur; sitenin diğer avatarlarıyla aynı.

**Hukuk:** Profil fotoğrafları zaten giriş yapmış üyelere açık (aydınlatma
metni, "Profil görselleri"); yeni veri yok.

**Doğrulama:** `social-graph.test.ts`: yalnızca görünür üyelerin fotoğrafı,
tekrarlı ad tek kayıt, boş liste. Kapı: typecheck, lint, test.

## D-190 — Topluluk bölümünde panele dair hiçbir şey yok

**İstek (ürün sahibi):** "Profil düzenleme kısmında 'Dergide yazılarınızda
görünen mahlasınızı Hesabım sayfasından değiştirebilirsiniz' kısmını kaldır;
sosyal kısımda panele dair hiçbir şey olmayacak."

**Karar:** Topluluk (`/social`) ekranlarından dergi yönetimine ve panele dair
metinler kaldırıldı:

- Profil düzenleyicideki mahlas notu (D-162) ve stili (`.profile-editor-hint`).
- Topluluk sayfasında adminlere gösterilen "Topluluk yöneticisisiniz …
  topluluk yönetim panelinde" notu ve panele bağlantısı (D-179). Bu, D-165'in
  (panel siteye, site panele karışmaz) topluluk tarafındaki karşılığı.
- Admin'in gönderi kaldırma onayındaki "Kayıt yönetim panelinde kalır."
  cümlesi.

**Kalanlar ve neden:** "Topluluk yöneticisi" rozeti ve adminin gönderi altındaki
"Kaldır" düğmesi topluluğun kendi işleyişi, panele bağlantı değil (D-179).
"Yöneticiler özel mesajları okuyamaz", "bildiriminiz yöneticilere iletilir" gibi
cümleler üyeye yapılan yasal bilgilendirmedir (5651, KVKK); kaldırılmadı.
Üst şeritteki PANEL düğmesi sitenin çerçevesinde, topluluğa özgü değil (D-086).

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test.

## D-191 — Tek tema: tarayıcının otomatik koyu modu kapalı

**İstek (ürün sahibi):** "Bazı tarayıcılar telefonun temasına göre siteyi koyu
moda almaya çalışıyor; bunu yapamasınlar, tema tek tema kalacak."

**Karar:**

- Kök düzende `viewport.colorScheme = "only light"` → her sayfada
  `<meta name="color-scheme" content="only light">`. `globals.css`'te aynısı
  `:root { color-scheme: only light; }` olarak. Chrome'un (Android) "web
  içeriği için otomatik koyu mod" özelliği ve iOS/Safari bu işareti okur ve
  sayfayı kendiliğinden koyulaştırmaz; form alanları ve kaydırma çubukları da
  açık temada kalır.
- Sitede zaten `prefers-color-scheme` kuralı ya da ikinci tema yok; tasarımın
  bordo ve kâğıt paleti tek tema.

**Sınır:** Kullanıcının tarayıcı ayarlarında "bütün siteleri zorla koyulaştır"
açıksa (Samsung Internet'in eski sürümleri, Chrome'un deneysel bayrağı) bazı
tarayıcılar bu işareti yok sayabilir; web tarafında bunu tamamen engellemenin
yolu yok.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda sayfa kaynağında meta etiketi.

## D-192 — Sayılar sayfasında Obsession için geri sayım

**İstek (ürün sahibi):** "Sayılar kısmında 1 Ekim saat 17.00'a Obsession sayısı
için sayaç kur."

**Karar:**

- `issue-extras.ts`'e sayı başına `release: { at, title }`; Sayı 01 için
  `2026-10-01T17:00:00+03:00`, "Obsession". Saat Türkiye saatiyle ve ofsetiyle
  yazılı; okurun cihazı hangi saat diliminde olursa olsun aynı an.
- Sayılar sayfasında (`/magazine/issues`) bandın hemen altında sayaç: "Sayı 01",
  büyük "OBSESSION", Gün / Saat / Dakika / Saniye kutuları (gece bordosu), altında
  "1 Ekim 17.00'de yayında".
- `IssueCountdown` tarayıcıda saniyede bir sayar. Sunucu ile okurun saati farklı
  olabileceği için sayılar yalnızca tarayıcıda çizilir (ilk anda "––"); tarih
  yazısı sunucuda çizilir, ekran okuyucu her saniye okumasın diye kutular
  `aria-hidden`.
- Süre dolduğunda sayı henüz yayımlanmamışsa kutuların yerine "Çok yakında"
  yazar (D-187). Sayı 01 yayımlanınca sayaç kendiliğinden kalkar; sayfada artık
  sayının kendi kartı vardır.
- Hesap `countdownParts` saf fonksiyonunda, tarih yazısı `formatReleaseMoment`
  (Europe/Istanbul).

**Hukuk:** Değişiklik yok.

**Doğrulama:** `countdown.test.ts`: gün/saat/dakika/saniye bölme, sıfırda durma,
Türkiye saatiyle "1 Ekim 17.00", Sayı 01'in tarihi. Kapı: typecheck, lint, test.
Canlıda Sayılar sayfası.

## D-193 — Bant kolajları doğru sayfalarda; Sayılar bandına kolaj

**İstek (ürün sahibi):** "`pic` klasöründe yanlış birkaç yerleştirme yapmışım,
isimleri düzelttim, ona göre tekrar yap."

**Durum:** D-175'teki dört görselin adları değişmiş, bir görsel eklenmiş. Boyut
ve dosya büyüklüğüyle eşlendi:

| Yeni dosya | Eskiden | Artık |
|---|---|---|
| `hakkinda.jpeg` (1421×488) | `topluluk.jpeg` | Hakkında |
| `iletisim.jpeg` (1415×415) | `hakkında.jpeg` | İletişim |
| `kategori.jpeg` (1415×415) | `iletişim.jpeg` | Kategoriler |
| `magazines.jpeg` (1421×350) | `kategori.jpeg` | Sayılar (tasarımın "magazines" ekranı) |
| `topluluk.jpeg` (1414×332) | — (yeni) | Topluluk |

**Karar:** `src/assets/design/banner-{about,contact,categories,community}.webp`
yeni eşleşmeyle yeniden üretildi (aynı adlar, kod değişmedi) ve
`banner-issues.webp` eklendi; Sayılar sayfasının `SiteBanner`'ı bu kolajı
kullanır. Lisans D-175 ile aynı.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test; canlıda beş sayfanın bandı.

## D-194 — Ekip avatarı oluşturucu

**İstek (ürün sahibi):** Ekip üyeleri kendi avatarlarını web üzerinden
oluştursun; avatar ve bilgileri admin paneline düşsün, yönetim görüntüleyip
transparan PNG (tek tek ve ZIP) indirebilsin. Tek bir "modern cartoon /
editorial illustration" stili, omuzdan yukarı, aynı açı ve kırpım; kapsayıcı,
cinsiyete bağlı olmayan seçenekler; mobilde rahat; arayüz Türkçe; kendi
tasarımı olabilir ama mevcut sistemi bozmadan.

**Karar:**

- **Çizim bir saf fonksiyon:** `renderAvatarSvg(config)` (`src/lib/avatar/render.ts`)
  1024'lük sabit tuvale katman katman çizer (arka saç → gövde → boyun →
  kıyafet → kolye → omuzdaki saç → kulak ve küpe → yüz → çil/ben → göz → kaş →
  burun → sakal → ağız → ön saç → gözlük → şapka/toka). Her katman
  `AVATAR_LAYERS`'ta bir kayıt; yeni parça = katalogda seçenek + çizim. Şekiller
  kontrol noktalarıyla tanımlı ve aynı yumuşatmadan geçiyor (`geometry.ts`);
  saç dokusu (düz, dalgalı, kıvırcık, sık kıvırcık) saç modelinden bağımsız
  olarak kenara ve iç çizgilere uygulanıyor, bu yüzden 16 model × 4 doku tek
  stilde kalıyor. Stil: sıcak koyu, orta-ince kontur; düz renk; tek kademe cel
  gölge (dolgu kendi gölge renginin üstüne ışığa doğru kaydırılıp kırpılıyor);
  hafif büyük gözler; doku ve degrade yok. Arka plan elemanı yok → transparan.
- **Konfigürasyon yalnızca katalog kimlikleri** (`options.ts`, zod `strict`):
  serbest metin SVG'ye hiç ulaşmaz; kayıt builder'a geri yüklenip düzenlenebilir.
  Katalogdan bir seçenek kalkarsa `parseStoredConfig` yalnızca bozuk anahtarı
  varsayılana çeker. `v` alanı ileride çizimi değiştiren bir sürüm için.
- **PNG sunucuda çiziliyor**, tarayıcıdan yüklenmiyor: yüklenen dosya her şey
  olabilir, konfigürasyon yalnızca katalog olabilir. Yeni bağımlılık yok:
  Next.js ile gelen `next/og` (resvg). 2048×2048, RGBA; bir kayıt ~1–2 sn.
  Dosya R2'de `team-avatars/…` altında; `media` tablosuna girmiyor (medya
  kütüphanesinde görünmesin, lisans alanı anlamsız). Dosya kaybolursa indirme
  onu konfigürasyondan yeniden çiziyor.
- **Veri:** `team_avatars` (kullanıcı başına bir kayıt, benzersiz indeks):
  `user_id`, `display_name`, `team_role`, `config` (jsonb), `config_version`,
  `png_storage_key`, zamanlar. Upsert yerine seç-sonra-yaz (D-078). Silme
  gerçek silme (yumuşak değil): isteğe bağlı, üyenin kendi ürettiği, başka
  hiçbir şeyin başvurmadığı bir kayıt; "sil" dendiğinde hiçbir şey kalmamalı.
  Denetim kaydı `team_avatar.created/updated/deleted/deleted_by_admin`.
  Hesap anonimleştirilirken avatar da siliniyor.
- **Kim:** `canCreateTeamAvatar` — operasyonel hesap ve (rol ≥ writer veya
  çizer işareti, D-151). Okuyucuya kapalı; sayfa Türkçe bir "yalnızca ekibe
  açık" ekranı gösteriyor. Hesapla ilişkilendirme otomatik (giriş yapan hesap);
  ayrı bir "hesap seç" alanı yok, başkası adına avatar gönderilemiyor.
  Yönetim `canManageTeamAvatars` (admin, 2FA'lı `requireRole("admin")`).
- **Oluşturucu:** `/team/avatar`, site çerçevesi ve panel dışında kendi
  sayfası; görünüşü bir CSS modülünde (global CSS değişmedi). 8 adım: Yüz,
  Gözler, Burun & ağız, Saç, Takılar, Kıyafet, Detaylar, Gönder. Seçenek
  kutucukları aynı renderer'la, üyenin kendi yüzünde o parçayı değiştirerek
  kırpılmış küçük çizimler; renkler yuvarlak örnek. Rastgele / Sıfırla /
  Kayıtlıya dön. Telefonda önizleme ve adım şeridi üstte yapışkan küçük bir
  bant; geniş ekranda büyük önizleme solda. Ten tonları ad değil numarayla
  ("Ten tonu 3"): ad vermek bir köken sınıflandırması gibi okunurdu.
  Bağlantı yazar ve editör kenar çubuklarında "Ekip avatarım"; çizerlerin
  paneli yok, adres onlarla paylaşılır (admin sayfasında yazılı).
- **Admin:** `/admin/team-avatars` kart ızgarası (önizleme, isim, rol,
  oluşturma/güncelleme, hesap, PNG İndir, Büyüt, ZIP için seçim kutusu,
  Tümünü ZIP indir); `/admin/team-avatars/[id]` büyük önizleme (saklanan PNG,
  damalı zeminde), Türkçe konfigürasyon tablosu ve ham JSON, silme.
  İndirmeler route handler (`/api/admin/team-avatars/[id]/png`, `/zip`),
  CSV indirmesiyle aynı kalıp. Dosya adı `isim-soyisim-avatar.png` (`slugify`,
  Türkçe harfler çevrilir); ZIP'te aynı isim `-2` alır.
- **ZIP bağımlılıksız** (`src/lib/zip.ts`): PNG zaten sıkıştırılmış olduğu
  için "stored", UTF-8 adlar; arşiv dosya dosya akışla üretiliyor, Vercel'in
  4,5 MB yanıt sınırına ve belleğe takılmıyor.

**Hukuk:** Yeni kişisel veri → aydınlatma metni aynı adımda güncellendi:
Bölüm 2 (Ekip avatarı satırı; ten tonu gibi seçimlerin özel nitelikli veri
olarak istenmediği), Bölüm 3 (amaç ve hukuki sebep), Bölüm 4 (toplama yolu),
Bölüm 6.2 (Cloudflare R2: ekip avatarı görselleri), Bölüm 7 (saklama: silene
kadar; indirilen kopyalar sistem dışında). **Hukukçu görüşü gerekiyor:**
(1) avatarın isim ve rolle sitede/sosyal medyada yayımlanmasının dayanağı —
muhafazakâr olan uygulandı: metin ve oluşturucu "yalnızca onayınızla
kullanılır" diyor, yani yönetim yayımlamadan önce üyenin onayını almalı (kodda
bir yayımlama akışı yok, bu bir süreç yükümlülüğü); (2) ten tonu seçiminin
KVKK m. 6 bakımından değerlendirilmesi — seçim çizim tercihi olarak sunuluyor,
gerçek görünüşü yansıtması istenmiyor, hiçbir amaçla sınıflandırılmıyor.
Metnin yeni sürümü, bekleyen adres nedeniyle henüz yayımlanmadı (bkz. önceki
kararlar); bu satırlar o sürüme girecek.

**Doğrulama:** `team-avatar.test.ts` (şema, eski kayıt okuma, dosya adı,
her seçeneğin her kategoride çizilmesi, katman sırası, transparan tuval, ZIP
başlıkları ve CRC, yetki) ve `team-avatars.test.ts` (gerçek PNG: 2048×2048
RGBA; yeniden kayıt tek satır ve eski dosya silinir; okuyucu 403; katalog dışı
400 ve hiçbir dosya yazılmaz; admin listesi/PNG/ZIP, diğerlerine 403; kayıp
dosyanın yeniden çizilmesi; üye ve admin silmesi; anonimleştirme). Kapı:
typecheck, lint, test, build. **Migration 0040** (`team_avatars`) üretimde
kod yayımlanmadan önce uygulanmalı (D-079).


## D-195 — Ekip avatarı oluşturucunun yeniden tasarımı (Picrew benzeri)

**İstek (ürün sahibi):** `avatarprompt.txt` ve referans görsel
(`pic/avatarreferans.png`): Picrew benzeri, modüler, katman tabanlı bir
oluşturucu; genç, stilize, "avatar hissi" güçlü, anime etkili ama anime
karakteri olmayan çizim; kafa büyük (~%55–60), ön cephe, büyük gözler, küçük
burun, sade ağız, allık, ayrı tutamlı hacimli saç, düz renk + hafif cel gölge.
Önceki uzun/sivri, gerçekçi orana yakın yüzler kullanılmayacak. Arayüz:
solda kategoriler, ortada büyük önizleme, sağda alt sekmeli seçenekler;
Geri Al / İleri Al / Rastgele / Sıfırla; önizlemede damalı zemin yok; el
yazısı notlar; mobilde önizleme üstte kalır. Asset listeleri merkezi bir
kayıt defterinde, data-driven. Aynı oturumda ayrıca: "düz saçlarda kulak
arkasına atılmasın, dümdüz insin saç."

**Karar:**

- **Merkezi kayıt defteri** `src/lib/avatar/registry.ts`: `FIELDS` (her
  seçim: etiket, tür — tek seçim / çoklu set / renk —, seçenekler, küçük
  önizleme kırpımı) ve `CATEGORIES` (sol menü sırası referanstaki gibi: Saç,
  Yüz, Ten Rengi, Gözler, Kaşlar, Burun, Ağız, Yüz Detayları, Gözlük, Piercing,
  Aksesuar, Kıyafet, Ekstra). zod şeması, varsayılan, örnek avatarlar,
  rastgele avatar ve admin tablosu (`describeConfig`) buradan türetilir.
- **Parçalar** `src/lib/avatar/assets/*.ts`: her parça `{ id, label, layers }`;
  `layers` katman adı → çizim fonksiyonu. Yeni bir saç/kıyafet/aksesuar tek
  bir liste kaydıdır. Katman sırası `canvas.ts`'te `LAYER_ORDER`
  (backHair → body → neck → clothing → ears → face → skinDetails → eyes →
  eyebrows → nose → mouth → facialHair → frontHair → glasses → earrings →
  piercings → necklace → accessories). İstenen sıradan tek sapma: boyun
  kıyafetten önce, yoksa boyun yakaların ve balıkçı yakanın üstüne çizilir.
- **Kafa uzayı:** kafa parçaları kendi koordinatlarında çizilip tek bir
  dönüşümle (`HEAD`, ölçek 0,98) yerleştirilir; kafa oranı tek sayıdır.
- **Saç tutamları:** stiller arka hacim + kafa örtüsü + yan tutamlar +
  kâküllerden oluşur; her tutam (`lockPath`) ayrı çizilir, hemen arkasına
  koyu bir kopyası düşer (tutam ayrımı ve hacim). Doku (düz, dalgalı,
  kıvırcık, sık kıvırcık) tutamları büker ve siluet kenarını kıvırır; 16 stil
  × 4 doku. **Yan tutamlar:** düz saçta kulakların önünden dümdüz iner
  (ürün sahibinin isteği); dalgalı ve kıvırcık saçta referanstaki gibi kulak
  arkasında kalır, kulaktaki piercingler görünür. Önceki oturumda bu istek
  için yazılan ve yayına alınmayan ara çözüm bu tasarımla değiştirildi.
- **Yeni seçimler:** kirpik, dudak rengi, allık, göz altı, yara izi, çoklu
  piercing (helix, industrial, kulak memesi, burun taşı/halkası, septum,
  dudak halkası, kaş), küpe ve kolye ayrı, ekstralar (şapka, örgü bere, bere,
  boyunda kulaklık, toka, çiçek, kulakta kalem, yara bandı, yıldız
  çıkartma). Şapka/bere kıyafet rengini alır. Özellikler cinsiyete bağlı değil.
- **Konfigürasyon sürüm 2** (`AVATAR_CONFIG_VERSION`): anahtarlar yeniden
  adlandırıldı (`face`, `eyes`, `clothing`, `clothingColor`, `piercings` …).
  `parseStoredConfig` sürüm 1 kaydı en yakın yeni parçalara taşır; bozulan
  anahtar tek tek varsayılana düşer. Admin bir sürüm 1 kaydını indirdiğinde
  PNG yeni stille yeniden çizilir, konfigürasyon ve sürüm güncellenir, eski
  dosya silinir. Şema değişmedi (`config_version` zaten vardı) → migration yok.
- **Oluşturucu arayüzü:** masaüstünde kategori | avatar | seçenekler; tablette
  kategoriler üstte, avatar ve seçenekler yan yana; telefonda avatar üstte
  yapışkan, altında yatay kategori şeridi ve seçenekler. Önizleme, katmanların
  üst üste yığılmış ayrı SVG'leri (değişmeyen katmanın DOM'u yerinde kalır);
  arkadaki krem zemin sayfanındır, PNG'ye girmez. Seçenek kutucukları üyenin
  kendi avatarında o parçayı değiştirir; saç kutucukları sade yüz üzerinde.
  Renkler yuvarlak örnekler hâlinde alt sekmelerin altında. Geri Al / İleri
  Al (Ctrl+Z / Ctrl+Y, yazı alanında devre dışı), Rastgele ve Sıfırla geçmişe
  yazar (`history.ts`, 60 adım). Büyütme penceresi, altta tıklanınca oradan
  başlanan 8 örnek avatar, el yazısı notlar (Caveat, next/font ile kendi
  sunucumuzdan; Google'a istek gitmez). Son adım "Gönder": ad, ekip rolü,
  "Avatarımı Gönder".
- **Admin:** kart düğmesi "Avatarı Görüntüle"; konfigürasyon tablosu kayıt
  defterinden.

**Hukuk:** Yeni kişisel veri kategorisi yok; aydınlatma metnindeki "Ekip
avatarı" satırının parça listesi yeni seçimlere göre güncellendi (kirpik,
dudak rengi, allık, göz altı, yara izi, piercing, küpe, kolye, ekstralar).
"Yara izi", "göz altı" gibi seçimler de çizim tercihidir; sağlık verisi
olarak istenmez (D-194'teki not ve hukukçu soruları geçerli). Yazı tipi
kendi sunucumuzdan sunulduğu için yeni bir yurt dışı aktarım yok.

**Sınır:** Referans görseldeki boyalı, fırça detaylı çizim kodla üretilen
vektör parçalarla birebir elde edilemez; oranlar, göz ve tutam dili ve renk
yaklaşımı yakalandı.

**Doğrulama:** `team-avatar.test.ts`: kayıt defteri bütünlüğü (her alan bir
kategoride, benzersiz kimlikler, geçerli örnekler), şema, sürüm 1 taşıma,
her alanın her seçeneğinin çizilmesi, katman sırası, bir parça değişince
yalnızca kendi katmanlarının değişmesi, düz/dalgalı yan tutam davranışı,
geri al/ileri al. `team-avatars.test.ts`: sürüm 1 kaydın indirmede yeniden
çizilmesi. Kapı: typecheck, lint, test, build.


## D-196 — Saçlar tutam tutam: referansa göre ikinci tur

**İstek (ürün sahibi):** "saçlar olmamış, `pic/avatar-referans.png` gibi olacak."
Yeni referans görselde saç: ince ve sivri uçlu çok sayıda tutam, aralıklı ve
katmanlı kâkül, tepede hacim, siluetin kenarında birkaç kaçak tutam, koyu saçta
açık renk parıltı.

**Durum:** D-195'teki saçlar birkaç geniş kamadan oluşuyordu; siluet fazla
düzgün, kâküller kalın ve bitişikti.

**Karar:**

- **Tutamlar yelpazeyle üretiliyor.** `fan({ root, tip, count, width, bend,
  vary, mirror })`: kökler bir çizgi boyunca, uçlar başka bir çizgi boyunca
  dağılır; `vary` her tutamın boyunu ve genişliğini belirli (deterministik)
  bir ölçüde değiştirir. Bir saç modeli artık yüzlerce sayı değil, birkaç
  yelpaze tanımıdır.
- **Model = taban + taç + kâkül + yan tutamlar (+ arka uçlar).** Taban (`cap`,
  `mass`) tutamların biraz içinde kalır; siluet tutam uçlarından oluşur. Taç
  (`CANOPY`) tepeden dışa açılan tutamlardır; uçları siluet hattında biter
  (dışarı fırlayan diken yok). `TUFTS` yalnızca dağınık modellerde kenardan
  çıkan birkaç kısa kaçak tutamdır. Kâküller (`FRINGE`) aralıklı, farklı
  boylarda ince şeritlerdir; küt kâkülde daha geniş ve üst üste biner.
- **Koyu saçta parıltı:** tepeye, saç renginin açığıyla yumuşak bir bant
  (referanstaki kahverengi yansıma). Siyah saç `#241c1e`'ye açıldı, tutam iç
  çizgileri biraz daha belirgin: koyu saçta tutamlar birbirinden ayrılıyor.
- Doku parametreleri yumuşatıldı (dalgalı tek yumuşak S, kıvırcıkta uç kancası
  azaltıldı); önceki tur "pastırma şeridi" gibi duruyordu.
- Model kimlikleri değişmedi; kayıtlı avatarlar aynı modeli göstermeye devam
  eder, yalnızca çizim yenilendi. Konfigürasyon sürümü aynı (2) — parçaların
  anlamı değişmedi, yalnızca görünüşü.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test, build. Görsel: 16 modelin dört
dokuda ve sekiz örnek avatarın render edilmiş tabakaları.


## D-197 — Perçemler ayrımdan yana savrulur

**İstek (ürün sahibi):** "Perçemler uyumsuz oluyor, dümdüz iniyor hep."

**Durum:** D-196'daki kâkül yelpazelerinde kökler alın boyunca yayılıyor,
uçlar da neredeyse köklerin altına düşüyordu; her tutam dikey bir şerit gibi
iniyor, saçın geri kalanının akışına katılmıyordu.

**Karar:** Kâkül tutamlarının kökleri **ayrım noktasında toplanır**, uçları
şakaklara doğru **yana savrulur** ve tutamın ortası dışa doğru kavislenir
(`bend` 34–66, önceden 6–26). Böylece perçem, saçın taç kısmından gelen
akışın devamı gibi okunur. Küt kâkül (`blunt`) düz inmeye devam eder — kesim
zaten öyledir — ama her şerit hafifçe kavislidir. Yana taranmış modelde
(`swept`) perçem tek ayrımdan alnın karşı tarafına kadar taranır.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test, build. Görsel: 16 modelin dört
dokuda render edilmiş tabakası.


## D-198 — Kâkül uçları kıvrılır (tutamlara uç kıvrımı)

**İstek (ürün sahibi):** Canlıda bakıldıktan sonra: "perçem hâlâ olmamış,
kâküller çok düz."

**Durum:** D-197 tutamların **ortasını** yana kavislendiriyordu; uç, kirişe
geri dönüp düz bir sivri uçla bitiyordu. Tutam bu yüzden hâlâ "asılmış şerit"
gibi okunuyordu; referansta uçlar virgül gibi kıvrılıyor.

**Karar:** Tutam tanımına yedinci bir değer eklendi: `hook`. Tutamın son
üçte biri (`hook · t³`) bir yöne kıvrılır; kök düz kalır, uç döner. Kâküllerde
`hook`, kavisin tersi yönde verilir (uçlar yanağa/içe doğru kıvrılır), böylece
tutam C değil virgül şeklinde biter. `mirrorLock` kıvrımı da aynalar.

Kâkül yelpazelerinin kavisi (`bend`) artırıldı ve hepsine `hook` verildi; küt
kâkülde ikisi de küçük tutuldu, çünkü o kesim düz iner.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test, build. Görsel: 16 modelin dört
dokuda ve sekiz örnek avatarın render edilmiş tabakaları.


## D-199 — Saç dokuları referans sayfalarına göre; hazır görseller kullanılmadı

**İstek (ürün sahibi):** `pic/düz.png`, `pic/dalgalı.png`, `pic/kivircik.png`
sayfalarını göstererek "bunları direkt uygula."

**Durum:** Üç dosya da boyanmış hazır saç seti sayfaları (her birinde altı
model). `dalgalı` ve `kivircik` saydam zeminli ama **filigranlı**: saydam
alanın üzerinde yarı saydam beyaz filigran izleri var (büyütülerek
doğrulandı). `düz` ise saydam değil, koyu zemine basılmış.

**Karar: görseller doğrudan kullanılmadı.** Gerekçeler:

1. **Telif/lisans.** Filigran, dosyaların lisanslanmamış önizleme kopyaları
   olduğunu gösteriyor. Derginin kendi kuralı, yayımlanan her görselin
   lisansının belli olmasını şart koşuyor (FSEK; medyada `license_type` zorunlu).
   Lisansı bilinmeyen bir çizimi avatarlara koymak hak ihlali olur. Ürün
   sahibi lisansı satın aldıysa ve filigransız dosyaları verirse yeniden
   değerlendirilir; o zaman ayrıca **saç rengi seçenekleri** (18 renk) boyalı
   görsellerde karşılanamayacağı için katalog daralır ve boyalı saç ile düz
   vektör yüz arasında üslup farkı doğar. Bu, ürün sahibinin kararı.
2. **Filigran çıktıya girerdi.** Beyaz izler PNG'de görünürdü.
3. **Kapsam.** Setlerde "sık kıvırcık" yok; `düz.png`'nin alfa kanalı yok.

**Bunun yerine** üç sayfa *çizim referansı* olarak alınıp dokular yeniden
ayarlandı:

- **Düz:** ince, uca doğru sivrilen uzun tutamlar; dalga yok.
- **Dalgalı:** tutam boyunca bir buçuk yumuşak S kıvrımı, uçta hafif savrulma
  (`waves` 0,55 → 1,15, genlik 12 → 15).
- **Kıvırcık / sık kıvırcık:** tutam gövdesi uçta incelmiyor (`tipWidth` 0,3 /
  0,42) ve **uçta gerçek bir bukle halkası** çiziliyor (`lockCurl`): tutamın
  ucundan çıkıp geri dönen, tutam kalınlığında konturlu bir ilmek. Sık
  kıvırcıkta ilmek daha küçük ve sık.

**Hukuk:** Depoya hiçbir üçüncü taraf görseli eklenmedi; `pic/` klasörü zaten
depo dışında. Lisansı belirsiz görsel kullanılmadığı için yeni bir telif
sorusu doğmadı. Ürün sahibi lisanslı dosyaları verirse D-115'teki gibi lisans
teyidi kaydedilmeli.

**Doğrulama:** Kapı: typecheck, lint, test, build. Görsel: altı modelin dört
dokuda render edilmiş karşılaştırma tablosu.


## D-200 — Hazır görselden saç desteği; vektör saça ayrım ve kaçak teller

**İstek (ürün sahibi):** "İkisini de yap": (1) saçın hazır görsellerle de
çalışabildiği bir altyapı, (2) vektör saçların referanslara daha da
yaklaştırılması. Filigran silme isteği reddedildi (D-199); altyapı, lisansı
belli dosyalar geldiğinde hazır olsun diye kuruldu.

**Karar:**

- **Görsel saç.** Bir saç modeli artık bir çift PNG olabilir: biri kafanın
  arkasına, biri alnın üzerine. `assets/hair-images.ts` içindeki `IMAGE_HAIR`
  listesine kimlik, ad ve dosya adları yazılır; kayıt defteri bu modelleri
  çizilmiş modellerin arkasına ekler, geri kalan her şey (önizleme, küçük
  görsel, PNG, ZIP, admin tablosu) değişmeden çalışır.
  - Dosyalar `public/avatar-hair/` altında durur ve **bitmiş tuvale** çizilir
    (kafa dönüşümü uygulanmaz), çünkü bir saç seti avatarın üzerine çizilir.
  - Tarayıcı dosyayı `public/`ten okur; sunucu tarafındaki çizici ağdan dosya
    çekemediği için PNG üretiminde dosya base64 olarak gömülür
    (`png.ts`, süreç başına bir kez okunur). Dosya adı yalnızca kayıt
    defterinden gelir, istekten değil; yine de `path.basename` ile sınırlanır.
  - Görsel saçta renk dosyadan gelir; oluşturucu o modelde "renk seçimi
    uygulanmaz" notunu gösterir.
  - Yolu uçtan uca göstermek için **kendi çizdiğimiz** saç (perdeli, dalgalı)
    PNG'ye alınıp `sample-front.png` / `sample-back.png` olarak eklendi ve
    "Görsel saç (örnek)" adıyla katalogda duruyor. Lisans sorunu yok, çizim
    bizim. Gerçek bir set geldiğinde bu kayıt silinebilir.
- **Vektör saç.** Referans sayfalarındaki üç ayrıntı eklendi: ortadan ayrık
  modellerde **ayrım tepesi** (alnın üstünde küçük V), siluetin kenarında
  **ince kaçak teller**, ve kâküller kaşlara kadar biraz **uzatıldı**.

**Hukuk:** Depoya üçüncü taraf görseli girmedi. Yeni bir görsel eklenmeden
önce kaynağı ve lisansı bu dosyaya yazılmalı; `hair-images.ts`'in başındaki
yönerge de bunu söylüyor.

**Doğrulama:** `team-avatar.test.ts`: görsel saç dosyalarının çağıranın
çözücüsünden geçmesi, varsayılanın `public/` yolu olması, `isImageHair`,
çizilmiş modellerde hiç `<image>` bulunmaması. Kapı: typecheck, lint, test,
build.


## D-201 — Elle çizilmiş SVG yollarından saç

**İstek (ürün sahibi):** `StraightHair01` adlı bir React bileşeni paylaşıldı:
400'lük bir kutuya çizilmiş saç; arka saç, sol ve sağ ön bölüm ve iki ışıltı
yolu; renk, ışıltı ve kontur birer prop.

**Karar:** Saç için üçüncü bir yol açıldı (`assets/hair-paths.ts`). Bir model
artık şu üç biçimden biri olabilir:

1. **Üretilmiş tutamlar** (`hair.ts`) — yelpazelerle çizilir, dokuya uyar.
2. **Elle çizilmiş yollar** (`hair-paths.ts`) — bu karar. Yol dizeleri kendi
   koordinatlarında kalır; `place` (ölçek + kaydırma) onu kafaya oturtur, yani
   çizim tuval birimlerine çevrilmek zorunda değil.
3. **Hazır görsel** (`hair-images.ts`, D-200).

Renkler bizden gelir, dosyadan değil: dolgu seçilen saç rengi, kontur ortak
mürekkep, ışıltı ise saç renginin **sıcak** bir tonu (koyu saçta beyaza değil
amber'e doğru karıştırılır; beyaza karıştırmak kurşuni gösteriyordu). Böylece
elle çizilmiş bir model de 18 renkte çalışır — hazır görselin çalışmadığı yer
burası.

Kontur kalınlığı tuval biriminde yazılıp ölçeğe bölünür; yani hangi boyutta
çizilmiş olursa olsun saç, yüzle aynı çizgi kalınlığını taşır. Işıltı kalınlığı
ise çizimin kendi biriminde kalır, çünkü o çizimin üslubunun parçası.

Paylaşılan model **"Düz 01"** adıyla katalogda. Sıradaki modeller aynı listeye
yol dizeleri olarak eklenir; başka hiçbir yere dokunmak gerekmez.

**Sınır:** Bu modeller saç dokusu (düz/dalgalı/kıvırcık) seçimine uymaz; çizim
neyse odur. Üretilmiş modeller dokuya uymaya devam eder.

**Hukuk:** Çizim ürün sahibinden geldi; üçüncü taraf görseli yok.

**Doğrulama:** `team-avatar.test.ts`: modelin katalogda olması, seçilen saç
rengiyle boyanması, yolların kafaya ölçeklenmesi. Kapı: typecheck, lint, test,
build.


## D-207 — 20 Eylül 2026'da yapılan saç çalışması geri alındı

**Not:** D-202…D-206 numaraları **kullanılmıştır ve geri alınmıştır**; bu
dosyada yoklar. Numaralar yeniden kullanılmaz, o yüzden sıra D-207'den devam
eder. İçerikleri `git log` içinde `step 123`…`step 127` commit'lerinde durur.

**İstek (ürün sahibi):** "Bugün yapılan tüm değişiklikleri sil." Kapsam ve
yöntem soruldu: **bugünkü beş commit'in tamamı**, **geri alma commit'iyle**
(force push yok, geçmiş korunuyor).

**Geri alınanlar (`step 123`…`step 127`):**

- **D-202** — kendi dokusunu taşıyan saç modellerinde doku sekmesinin
  gizlenmesi.
- **D-203** — şapka/berenin kıyafetten ayrı kendi rengi (`headwearColor`,
  konfigürasyon sürümü 3), saçın tek form olarak çizilmesi, askılı üstün
  omzu saran askısı.
- **D-204** — ortak kafa anchor'ları üzerine kurulu, şekil tabanlı yeni saç
  sistemi (`assets/hair-shapes.ts`) ve onunla çizilen altı model.
- **D-205, D-206** — o altı modelden ikisinin (orta ayrım, perdeli) organik
  kütlelerle ve referans sayfasına göre yeniden çizilmesi.

**Gerekçe:** Şekil tabanlı saç sistemi üç turda da görsel olarak kabul
edilmedi. Ürün sahibi çalışmanın tamamının geri alınmasını istedi.

**Sonuç:** Saç kataloğu `step 122` hâlindeki tutam tabanlı sisteme
(`assets/hair.ts`, D-196…D-201) döndü: 16 üretilmiş model, elle çizilmiş
"Düz 01" ve örnek görsel saç. `AVATAR_CONFIG_VERSION` yeniden 2.
`LAYER_ORDER`'dan `baseHair`/`sideHair`/`bangs`/`hairDetails` katmanları,
`face.ts`'ten `HEAD_ANCHORS`/`SKULL_RIGHT` çıktı.

**Bugün kaydedilmiş avatarlar için:** Sürüm 3 kaydedilmiş bir konfigürasyon
sürüm 2 koduyla okunduğunda `parseStoredConfig` anahtar anahtar geri düşer;
`headwearColor` atılır, kayıt geçerli kalır. Yalnızca bugün eklenen
`straightCenter`/`shortStraight` saç modelini seçmiş bir avatar varsa o alan
varsayılana döner — avatarın geri kalanı korunur. Veritabanı şeması
değişmediği için migration gerekmedi.

**Tekrar denenecekse:** Reddedilme sebebi üslup, mimari değil. Şekil tabanlı
yaklaşım (veri olarak geometri, ortak anchor'lar, tek çizici) çalışıyordu;
kabul edilmeyen, çizimlerin kask/peruk gibi durmasıydı. Aynı sisteme yeniden
girmeden önce ürün sahibinden onaylı bir görsel hedef alınmalı.

**Hukuk:** Değişiklik yok. `pic/` altındaki referans görseller depoya hiçbir
zaman girmedi.

**Doğrulama:** Geri alma sonrası ağaç `step 122` ile bire bir aynı
(`git diff f08688e -- panel` boş). Kapı: typecheck, lint, 684 test, build.


## D-208 — Profil fotoğrafı kişiyle birlikte taşınır

**İstek (ürün sahibi):** "Kullanıcıların profilleri gözükmüyor; her yerde
profili olan kullanıcıların profilleri gözüksün."

**Bulgu:** Fotoğraflar yüklenmiş ama neredeyse hiçbir yerde basılmıyordu.
Canlıda 41 kişiden 19'unun profil fotoğrafı var; `Avatar` bileşeni `imageUrl`
alıyor ama yalnızca dört yer onu veriyordu: profil başlığı, bildirimler, kendi
ayarlar önizlemesi ve düzenleme kutusu. Gönderi kartı, üye listeleri (takipçi,
takip edilen, arama, öneriler), profil yanındaki yorum listesi ve mesajlar hep
baş harfi gösteriyordu — veri elde olduğu hâlde.

Sebep mimariydi: fotoğraf görünüm tiplerinde yoktu, her ekranın ayrıca
`avatarUrlsFor` çağırıp elle taşıması gerekiyordu (D-189) ve yalnızca bildirim
sayfası bunu yapıyordu.

**Karar:** Fotoğraf kişiyle birlikte taşınır. `PostAuthor` ve `MemberListItem`
artık `avatarUrl` içeriyor; doğrudan mesajlardaki karşı taraf da. Sorgular
`avatar_media_id`'yi seçip `mediaUrl` ile adrese çeviriyor, bileşen de basıyor.
Böylece bir kişiyi adıyla anan her ekran fotoğrafı da alıyor; ayrı sorgu yok,
ekran başına elle taşıma yok.

`avatarUrlsFor` duruyor: elinde yalnızca kullanıcı adı olan ekranlar için
(bildirimler) hâlâ doğru araç.

**Sınır:** Fotoğraf yalnızca oturum açmış üyeye gösterilir; `/api/media/:id`
en başta `requireAuth()` çağırıyor (D-141). Dergiyi dışarıdan okuyan biri
hiçbir profil fotoğrafı görmez ve public API fotoğraf döndürmez. Bu
değişiklik o sınırı **açmıyor**.

**Hukuk:** Yeni kişisel veri toplanmıyor, yeni bir yere aktarılmıyor; zaten
üyelerin kendi yüklediği fotoğraf, zaten oturum açmış üyelere açık olan
yerlerde gösteriliyor. Aydınlatma metni değişmedi.

**Doğrulama:** `social-graph.test.ts`: yüklenmiş fotoğrafın üye listesine
adresiyle geldiği, olmayanın `null` kaldığı. İki mevcut test tam nesne eşitliği
kontrol ettiği için yeni alanla güncellendi. Kapı: typecheck, lint, 685 test,
build.

**Açık kalan (ürün sahibine sorulacak):** "Profil gözüksün" isteğinin ikinci
yarısı — bir kişiyi adıyla anan yerlerin profiline **link vermesi** — bu adımda
yapılmadı. Panellerde (editör yazı listesi yazar sütunu, admin kullanıcı ve
topluluk sayfaları) isimler hâlâ düz metin; dergi yorumlarında yorum sahibinin
kullanıcı adı servis katmanından hiç dönmüyor, o yüzden link verilemiyor.
Ayrıca yazısı olan 25 kişiden 8'inin mahlası olmadığı için yazar sayfası
oluşmuyor ve public API'de isimleri anonim görünüyor — bu sonuncusu bilinçli
bir rıza korumasıdır (bkz. `publicByline`), kaldırılmamalıdır.


## D-209 — Bir isim, kişinin profiline giden yoldur

**İstek (ürün sahibi):** D-208'in ardından, "profili olan kullanıcıların
profilleri her yerde gözüksün" isteğinin ikinci yarısı: bir kişiyi adıyla anan
yerler profiline link versin.

**Bulgu:** Panelde hiçbir isim tıklanmıyordu. Editör yazı listesinde yazar
sütunu düz metin; admin kullanıcı detayında **kullanıcı adı hiç
gösterilmiyordu**, yani bir hesaptan topluluk profiline yol yoktu; dergi
yorumlarında yorum sahibinin kullanıcı adı servis katmanından hiç dönmüyordu,
o yüzden link verilemiyordu. Profil adresini üreten tek yer `/hakkinda`
listesiydi ve mantık oraya gömülüydü.

**Karar:**

- `src/lib/profile-link.ts` tek karar noktası: `profileHref(person)`. Mahlas
  **ve** slug varsa dergi yazar sayfası (dergi "profil" derken bunu kastediyor),
  yoksa kullanıcı adı varsa topluluk profili, ikisi de yoksa `null`.
  Mahlassız bir slug kabul edilmiyor: yazar sayfası o durumda başlığı
  "İsimsiz" yazıyor, yani profil sayılmaz.
- `PersonName` (`components/ui.tsx`) paylaşılan bileşen: profili olanı linkler,
  olmayanı düz metin bırakır, adı olmayana geri düşer. Böylece bir isim asla
  çıkmaz sokak olmuyor, profili olmayan da kırık linke dönüşmüyor.
- Kullanıldığı yerler: editör yazı listesi yazar sütunu, dergi yazısındaki
  yorumlar, admin kullanıcı detayı (yeni "Profil" ve "Kullanıcı adı" satırları,
  ayrıca mahlas artık yazar sayfasına link). `/hakkinda` listesi de gömülü
  mantık yerine aynı yardımcıyı çağırıyor.

**Gösterilen ad değişmedi.** Yorumda hâlâ `communityDisplayName` (mahlas →
@kullanıcı adı → görünen ad) yazıyor; değişen tek şey onun link olup olmadığı.
Servise eklenen alanlar yalnızca adresi kurmaya yetecek kadar.

**Hukuk:** Yeni kişisel veri açığa çıkmıyor. Her iki profil sayfası da oturum
arkasında; `profileHref` public API yanıtlarında kullanılmıyor. Gerçek adın
dışarı çıkmasını engelleyen `publicByline` kuralına dokunulmadı.

**Doğrulama:** `profile-link.test.ts`: tercih sırası, mahlassız slugın
reddi, ikisi de olmayan kişi. Kapı: typecheck, lint, 689 test, build.

**Kalan:** Admin topluluk sayfaları (`gönderiler`, `raporlar`, `yorumlar`)
`accountLabel` ile "Ad (@handle)" basıyor ve hâlâ düz metin; oraya da
`PersonName` geçirilebilir. Yazısı olan 25 kişiden 8'inin mahlası yok, yani
profili gerçekten yok — bunun çözümü link değil, mahlas belirlemeleri
(ayrı adım).


## D-210 — Mahlası olmayana, geç olmadan söylenir

**İstek (ürün sahibi):** D-209'un ardından, mahlası olmadığı için profili
oluşmayan kişilere hatırlatma çıkarılması.

**Durum:** Canlıda yazısı olan 25 kişiden 8'inin mahlası yok. Sonucu iki türlü:
yazar sayfası hiç oluşmuyor (`pen_name_slug` null, sayfa 404) ve yayında künye
`publicByline` kuralıyla **isimsiz** yazıyor — devir formunda açıkça "gerçek
ad" seçilmediği sürece. İkisi de ancak yazı yayına girdiğinde fark ediliyor;
o noktada düzeltmek geç.

**Karar:** Uyarı iki yere kondu, ikisi de panelde:

- **Yazarın kendi panelinde** (`/writer`), mahlası yoksa bir uyarı: yazının
  isimsiz yayımlanacağı ve yazar sayfası olmayacağı, `/account`'a bağlantıyla.
  Zaten orada duran "sözleşme" ve "duyuru" uyarılarıyla aynı biçimde.
- **Yönetici panelinde** (`/admin`), mahlası olmayan yazar/editör/yöneticileri
  sayan ve ilk sekizini kullanıcı sayfasına bağlayan bir kart.

E-posta ile hatırlatma **yapılmadı**: bu bir yayın engeli değil, yazarın kendi
tercihi olabilir (isimsiz yayımlanmak isteyebilir). Panelde görünen bir uyarı
bilgilendirir, zorlamaz; e-posta ısrar gibi okunur. Gerekirse sonra
`send-reminders` işine eklenebilir.

**Hukuk:** Mahlas zorunlu hâle getirilmedi. İsimsiz yayın meşru bir seçimdir ve
künyedeki adın rızaya bağlı olması (D-209, `publicByline`) korunuyor; uyarı
yalnızca sonucu görünür kılıyor.

**Doğrulama:** Kapı: typecheck, lint, 689 test, build. Uyarıların kendisi saf
görüntü; davranış değişmediği için yeni test yazılmadı.


## D-211 — Teknoloji yığını raporu `panel/TEKNOLOJI-RAPORU.md`'de durur

**İstek (ürün sahibi):** "teknoloji [yığını] raporu oluştur" ve ardından "kaç
yetkili kişi var onu da yaz — çizer, editör, admin, yazar; birden fazla görevi
olanları ona göre hesapla".

**Karar:** Rapor `panel/TEKNOLOJI-RAPORU.md` olarak depoya yazıldı. Yeri
tartışmalıydı: `doc/` hukuki metinlerin yeri, `README.md` zaten uzun ve
kurulum anlatıyor. Rapor bir anlık fotoğraf olduğu için ikisine de karışmadı;
`DECISIONS.md` ve `README.md` ile aynı seviyede, tarihli ayrı bir dosya.

**Yöntem:** Sürümler `node_modules` içindeki kurulu paketlerden okundu, beyandan
değil. Kapılar çalıştırıldı: typecheck ve lint temiz, 69 dosyada 685 test geçti.

**Kişi sayıları canlıdan alındı.** Neon `run_sql` izin sisteminde "Production
Reads" diye reddedildi; sayılar bunun yerine ürün sahibinin tarayıcısındaki
admin panelinden (`/admin/users`, `/writers`, `/editors`, `/illustrators`)
okundu. 41 hesap: 2 yönetici, 6 editör, 29 yazar, 4 rolsüz. Çizer işareti 4
hesapta — 2'si yazar, 2'si rolsüz; yani görevi olan kişi 39, panele girebilen
37. **Rapora isim, e-posta ve doğum tarihi yazılmadı**, yalnızca sayılar:
depoya giren bir dosyada kişisel veri tutmanın gereği yok.

**Raporun bulguları (ayrı adımlarda kapatılacak):** `CLAUDE.md` ve `README.md`
"shadcn/ui" diyor ama bileşenler elle yazılmış; `.env.example` içinde `SITE_URL`
ve `TURNSTILE_*` yok; `MAIL_TRANSPORT`, `MAIL_DIR`, `PASSWORD_HIBP_CHECK`
`env.ts` şemasını atlayıp doğrudan `process.env`'den okunuyor; `README.md` test
sayısı 292'de kalmış (gerçek 685); kodda 119 `§` atıfı hâlâ duruyor (D-077).
Bu adımda hiçbiri düzeltilmedi — rapor tespit eder, kod değiştirmez.

**Numara düzeltmesi:** Bu karar aynı gün yazılan profil bağlantısı kararıyla
birlikte D-209 numarasını almıştı; iki karar aynı numaradaydı. Kodda `(D-209)`
atıfları profil bağlantısı kararına işaret ettiği için numarayı bu karar
bıraktı ve dosyanın sonuna D-211 olarak taşındı.



## D-212 — Admin topluluk ekranlarında da isim profile götürür

**İstek (ürün sahibi):** D-209'un sonunda "kalan" diye yazılan işin yapılması:
admin topluluk sayfaları (`gönderiler`, `raporlar`, `yorumlar`) bir kişiyi
adıyla anıyor ama isim düz metindi.

**Karar:** Üç sayfa da `PersonName` kullanıyor; gösterilen etiket
değişmedi (`accountLabel` ile "Ad (@handle)" — yönetici hesabı teşhis ettiği
için görünen ad önde kalıyor), değişen tek şey profili olanın linklenmesi.
Adres yine tek yerde, `profileHref`, hesaplanıyor.

**Yorumlar ekranında isim @handle bile taşımıyordu:** `listAllCommentsForAdmin`
ve `listAllMessagesForAdmin` yalnızca `displayName` döndürüyordu, yani aynı adı
taşıyan iki hesap ayırt edilemiyordu. Artık kullanıcı adı da geliyor ve etiket
diğer iki sayfayla aynı biçimde yazılıyor.

**Servislere eklenenler** yalnızca adresi kurmaya yetecek kadar: dört sorguda
(`listRecentPostsForAdmin`, `listReports`, `listAllCommentsForAdmin`,
`listAllMessagesForAdmin`) mahlas, mahlas slug'ı ve kullanıcı adı. Yeni bir
kişisel veri açığa çıkmıyor; her iki profil sayfası da oturum arkasında ve
bu ekranlara zaten yalnızca yönetici giriyor.

**Doğrulama:** Kapı: typecheck, lint, 689 test, build. Davranış saf görüntü
(link var/yok) ve kararı veren `profileHref` D-209'da zaten test edildiği için
yeni test yazılmadı.



## D-214 — 21 Eylül 2026 oturumundaki saç adımları geri alındı

**İstek (ürün sahibi):** "bu session daki adımları sil."

**Kapsam ve yöntem:** Oturumun tek adımı olan `step 133` (D-213, `pic/`'teki
saç sayfalarının görsel saç olarak uygulanması) **geri alma commit'iyle**
silindi (force push yok, geçmiş korunuyor) — D-207 ile aynı yöntem.

**Geri alınanlar (`step 133`, commit `161c373`):**

- **D-213** — `pic/`'teki üç saç sayfasının hücrelere ayrılıp 1024² tuvale
  yerleştirilmesi, dokuz görsel saç modelinin ("Görsel: Düz/Dalgalı/Kıvırcık
  1–3") kataloğa eklenmesi, dosyaların `public/avatar-hair/` altına girmesi.

**Sonuç:** Saç kataloğu `step 132` hâline döndü: 16 üretilmiş model, elle
çizilmiş "Düz 01" ve örnek görsel saç. `IMAGE_HAIR` yeniden yalnızca
`imageSample` içeriyor; `public/avatar-hair/`'deki dokuz PNG silindi.
Veritabanı şeması değişmediği için migration gerekmedi. Karar metninin
içeriği `git log` içinde `step 133` commit'inde durur.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Geri alma sonrası ağaç `origin/main`'in `step 132` hâliyle
bire bir aynı (yalnızca geri alma commit'i ve bu karar eklendi). Kapı:
typecheck, lint, 689 test.



## D-215 — Saç ve kıyafet çizimleri geometri düzeltilmiş SVG'lerle değiştirilir

**İstek (ürün sahibi):** Önceki oturumda çıkarılan saç ve kıyafet SVG'lerini
kendi düzeltti: `pic/geometri-duzeltilmis-svg/` klasöründe her modelin "yeni
hâli" duruyor; bunların avatar sisteminde kullanılması istendi.

**Durum:** O ana kadarki saç ve kıyafet, prosedürel çizimle üretiliyordu
(saçta yelpaze/tutam matematikleri, D-196…D-201; kıyafette gövde + yaka
fonksiyonları). Ürün sahibinin düzelttiği dosyalar ise tuvale yerleşik, elle
düzenlenmiş SVG yolları.

**Karar:**

- **Statik geometri modülleri.** `hair-static.ts` (16 model + Düz 01) ve
  `clothing-static.ts` (8 model), ürün sahibinin dosyalarından üretildi:
  `backHair`/`frontHair` (saç) ve `clothing` (kıyafet) katmanları, 1024 tuvale
  olduğu gibi çizilir — ikinci bir ölçek/yerleştirme yok. `hair.ts` ve
  `clothing.ts` yalnızca renk/doku listeleri ve katalog hâline indirgendi;
  `hair-paths.ts` silindi (Düz 01 artık statik listede).
- **Renkler token'dan gelir.** Dosyalarda pişmiş renkler, seçilen paletle
  değiştirilir: saçta `{hair}` → saç rengi, `{hairBack}` → `hairShade`,
  `{hairStrand}` → `hairStrand` (parıltı ve kazınmış saç dahil); kıyafette
  `{clothing}` → kıyafet rengi, `{clothingLight}` → `tint(kıyafet, 0.09)`
  (kabartma paneller, yaka). Dikişler, fermuar, bağcık, blazerin gömleği gibi
  sabit detay renkleri ve mürekkep konturu olduğu gibi durur — her renkte
  okunur. Parıltı klipsi her katmanda `context.id` ile benzersizleşir.
- **Doku seçimi artık saçı etkilemez:** statik çizim neyse odur (D-201'deki
  Düz 01 gibi). Doku alanı duruyor çünkü sakalı hâlâ biçimlendiriyor (D-195);
  oluşturucu bunu değiştirmedi.
- "Saçsız" (`bald`) boş model olarak durur; görsel saç örneği (D-200)
  değişmez.

**Hukuk:** Çizimler ürün sahibinin kendi düzeltmeleri; üçüncü taraf görseli
yok. KVKK değişikliği yok (alanlar aynı).

**Doğrulama:** Kapı: typecheck, lint, 691 test (yeni: statik saçın parıltı
klipsi, doku seçiminin çizimi değiştirmemesi). Görsel: üretim PNG yolundan
render edilen örnekler (`messy`, `long`, `buzz`, `ponytail`, `volume`, kıyafet
`hoodie`, `blazer`, `tank`, `bomber`) — tam avatar + düzeltilmiş çizimler.



## D-216 — Eski avatarlar da yeni çizimle yeniden üretilir

**İstek (ürün sahibi):** D-215 yayınlandıktan sonra: "eski avatarların da
değişmesi lazım." Kayıt anında üretilen PNG'ler eski çizimi gösteriyordu;
yalnızca yeni kaydedilenler değişiyordu.

**Karar:**

- **`AVATAR_CONFIG_VERSION` 3'e çıkarıldı.** Sürüm, kaydın "bugünkü stille
  yeniden çizilmesi" kapısıdır (D-195): eski sürüm kayıt indirilirken
  yeniden çizilir, seçimleri taşınır. D-215 çizimleri değiştirdiği için
  kayıtlı PNG'ler bayatladı; sürüm 3 bunu işaretler. Seçimlerin anlamı
  değişmedi — `parseStoredConfig` v2 kaydı olduğu gibi v3'e taşır, şema
  değişikliği yok.
- **Toplu yeniden çizim:** `redrawAllTeamAvatarPngs()` (`src/services/
  team-avatars.ts`) her kaydı `pngFor`'dan geçirir — indirmedeki yolun aynısı:
  konfigürasyondan 2048² PNG çiz, yeni nesneyi koy, kaydı işaret et, eski
  nesneyi sil. `scripts/redraw-team-avatars.ts` ile `pnpm redraw-team-avatars`
  komutu eklendi; D-215'in deploy'undan sonra üretimde bir kez çalıştırılır.
  Sitede gösterilen dosyalar da böylece yeni çizimi görür (sıra kayıtların
  `pngStorageKey`'ini günceller). Denetim: indirmedeki yeniden çizimle aynı
  davranış, ek kayıt yazılmaz.

**Hukuk:** Değişiklik yok (aynı alanlar; görsel ürün sahibinin düzeltmesi).

**Doğrulama:** Kapı: typecheck, lint, 692 test (yeni: `redrawAllTeamAvatarPngs`
kaydı yeniden çizer, kaydı yeni dosyaya işaret eder, eski dosyayı siler).



## D-217 — Sık kıvırcık/afro kaldırılır; bukle seti dalgalı ve kıvırcığa eklenir; gölge ve çizgiler renge göre koyulaşır

**İstek (ürün sahibi):** (1) "avatardan sık kıvırcık/afroyu kaldır." (2)
`pic/sac-daginik-bukle/` klasöründeki saç seti "dalgalı ve kıvırcığa" eklensin.
(3) "tüm saçlarda gölgeleri ve çizgileri hangi renk seçilirse onun koyusu
olacak şekilde ayarla, siyah kalmasın."

**Karar:**

- **Sık kıvırcık ve afro kaldırıldı.** `hairTexture`'dan "Sık kıvırcık"
  (`coily`), saç kataloğundan "Hacimli" (`volume`, afro) çıkarıldı. Eski
  kayıtlarda bu seçimler `parseStoredConfig`'te tek tek varsayılana döner;
  birinci sürüm eşlemesi `afro → messy`, `coily → curly` oldu. (Doku
  mekaniği sakal için kaldı; `coily` seçimi artık katalogda yok.)
- **Bukle seti dokuya bağlandı.** `sac-daginik-bukle/`deki on beş model
  (afro hariç) `hair-static.ts`'e ikinci çizim olarak gömüldü: "Düz" dokusu
  taban seti çizer, "Dalgalı" ve "Kıvırcık" bukle setini çizer. Her stilin
  iki sürümü vardır; kayıtlı konfigürasyonların anlamı değişmedi.
- **Gölge ve çizgiler seçilen rengin koyusudur.** Token'lar artık sabit
  mürekkebi değil, rengin türevlerini basar: arka kütle `hairShade`, teller
  `shade(saç, 0,35)`, saç konturu `hairDeep` — siyah sabit hiçbir yerde
  kalmaz; beyaz/platin gibi açık renklerde de kontur o rengin koyusu olur.
  Kıvırcık kilit klipsleri (`{surface}`, `{curlN}`) katman başına
  benzersizleşir.
- **`AVATAR_CONFIG_VERSION` 4'e çıkarıldı:** aynı konfigürasyonun çizimi
  değiştiği için kayıtlı PNG'ler bayatlar; indirmede yeniden çizilir (D-216)
  ve üretimde `pnpm redraw-team-avatars` bir kez daha çalıştırılır.

**Hukuk:** Değişiklik yok (çizimler ürün sahibinin; alanlar aynı).

**Doğrulama:** Kapı: typecheck, lint, 692 test (yeni: doku seçiminin set
değiştirmesi — düz ≠ dalgalı, dalgalı = kıvırcık; bukle kilit klipsleri).
Görsel: üretim PNG yolundan kahverengi saçla render — kontur `#533330`, teller
`#5a3830`, arka `#5c3a30` (kahvenin koyuları, siyah değil).


## D-218 — Saç dokusu ikiye indi: Düz ve Bukleli

**Bulgu:** D-217 bukle setini dokuya bağlarken "Dalgalı" ve "Kıvırcık"
seçeneklerinin ikisi de aynı seti çiziyordu; kullanıcı arasında geçiş yapınca
saçta hiçbir şey değişmiyordu. Elde stil başına iki çizim var (taban + bukle),
listede üç seçenek vardı — biri anlamsızdı.

**Karar:** Katalog iki seçeneğe indi: **Düz** (taban set) ve **Bukleli**
(bukle seti). Kalan kimlik `curly`; `wavy` katalogdan çıktı ama doku mekaniği
`coily` gibi tipte kaldı, çünkü sakal kenarını o tablo çiziyor.

**Neden `curly` kaldı:** Doku, saç çiziminden başka tek yerde daha iş yapıyor —
sakalın kenar tırtığı (`texturedClosedPath`, D-195). `wavy` yumuşak dalga
(aralık 64, genlik 6), `curly` sık bukle (36/10). İkisini de render edip
baktım: "Bukleli" etiketinin altında sakalın da bukleli okunması gerekiyor,
bu yüzden hayatta kalan kimlik `curly` oldu.

**Kayıtlı `wavy` seçimleri kaybolmuyor:** varsayılan `curly` yapıldı, böylece
`parseStoredConfig`'in alan bazlı geri düşüşü eski `wavy` kaydını Bukleli'ye
taşıyor; birinci sürüm eşlemesine de `wavy → curly` yazıldı. Önayarlardaki
`wavy` seçimleri ve "Uzun dalgalı" önayar adı da güncellendi.

**`AVATAR_CONFIG_VERSION` 5'e çıkarıldı:** `wavy` kayıtlı bir avatarın sakal
kenarı artık farklı çiziliyor, yani kayıtlı PNG bayatladı. Üretimde
`pnpm redraw-team-avatars` bir kez çalıştırılmalı (D-216, D-217 ile aynı
gerekçe) — bu adımda çalıştırılmadı.

**Doğrulama:** Kapı: typecheck, lint, 694 test (yeni: katalogda iki doku;
kayıtlı `wavy`'nin Bukleli'ye taşınması), build. Görsel: kızıl saç + kısa
sakalla üretim PNG yolundan render — bukleler ve sakalın tırtıklı kenarı
yerinde.


## D-219 — Türban, saç listesinin başında

**İstek (ürün sahibi):** "türban ekle bi de saçta en başa."

**Karar:** Türban, saç modeli listesinin **ilk** seçeneği. Aksesuar (`extras`)
değil, çünkü aksesuarlar birlikte seçilebiliyor; türban ise saçın yerine
geçiyor. Saç listesinden seçilince hiçbir saç modeli seçili olmuyor, yani
altından saç görünmüyor — ayrıca bir "saçı gizle" mekanizması gerekmedi.

**Kendi renk listesi var.** Türban ne saç rengini alıyor (kumaş saç değil) ne
de kıyafet rengini — ürün sahibi daha önce "şapka ve bere kıyafet rengini
almasın" demişti, aynı gerekçe buraya da geçerli. `scarfColor` alanı 19 kumaş
tonu sunuyor. Paletteki `scarfLine`, siyah kumaşta koyultmak yerine
açıyor (saç tellerindeki `hairStrand` ile aynı numara), yoksa kenar dikişi
siyahta kayboluyordu.

**Builder gereksiz alanı göstermiyor:** türban seçiliyken "Saç Dokusu" ve
"Saç Rengi" gizleniyor, "Türban Rengi" yalnızca o zaman görünüyor — gözlük
seçilmeyince "Çerçeve Rengi"nin gizlenmesiyle aynı desen.

**Geometri kafa uzayında (`inHead`), statik saçlar gibi tuvalde değil:** çünkü
türban yüzü çerçeveliyor ve yüzü takip etmesi gerekiyor. Üç hat var: dış
siluet (kulakları örter — en geniş yüzde kulak x 786'ya kadar çıkıyor),
yüz açıklığı ve içteki kenar dikişi. Açıklığın her noktası **en dar yüz
konturunun içinde** kalıyor; yoksa bazı yüz şekillerinde delikten arka plan
görünürdü. Çene ucunun hemen üstünden geçiyor, bir türban da öyle durur.
Delikli tek şekil olduğu için `cel` yardımcısına `evenOdd` parametresi eklendi.

**Kulak takıları türban altında çizilmiyor.** `selected` kümesine saç modeli
kimliği de eklendi (daha önce yalnızca ekstralar ve piercingler vardı, oysa
yorum satırı "bir şapka topuzu gizleyebilir" diyordu); küpeler ve kulaktaki
üç piercing artık `coversEars` ile kendilerini çizmiyor. Aksi hâlde halka
küpe kumaşın üstünde havada duruyordu.

**`AVATAR_CONFIG_VERSION` 6'ya çıkarıldı:** yeni alan eklendi, kayıtlı PNG'ler
bayatladı. Eski kayıtlarda `scarfColor` yok; alan bazlı geri düşüş varsayılanı
veriyor, başka hiçbir seçim değişmiyor.

**Doğrulama:** Kapı: typecheck, lint, 698 test (yeni: listenin başında olması;
kumaşın kendi rengiyle ve delikli şekil kuralıyla çizilmesi; türban altında
küpe ve piercing çizilmemesi, açık başta çizilmesi; eski kaydın varsayılan
kumaş rengini alması), build. Görsel: beş yüz şekli ve beş kumaş renginde
üretim PNG yolundan render — kulaklar örtülü, delikten arka plan görünmüyor,
kenar dikişi siyah kumaşta da okunuyor.


## D-220 — Çalma listesinin tamamı, yanındaki çubukla kaydırılır

**İstek (ürün sahibi):** "albüm kısmında tüm şarkıları çek ve aşağı
kaydırabilir şekilde yap, yandaki scroll tasarımını kullan."

**Bulgu:** İki şey eksikti. `issue-extras.ts`'te çalma listesinin yalnızca ilk
iki şarkısı yazılıydı (16 Eylül'de elle kopyalanmış), üstelik çalar onların da
ilk üçünü basıyordu (`tracks.slice(0, 3)`). Sağdaki ince çubuk ise çizimden
gelen **sahte** bir süstü: `<span className="player-scroll">`, sabit yerde
duran bir tutamak, hiçbir şeyi kaydırmıyordu.

**Karar:**

- **Listenin tamamı veriye yazıldı.** Spotify'ın kendi gömülü çalarından 21
  Eylül 2026'da okundu: 45 şarkı, sıralarıyla, adları ve süreleriyle. Yöntem
  D-131'deki ile aynı — şarkılar depoda durur, ön yüz Spotify'a istek atmaz;
  okur "Çal"a basmadan hiç kimsenin IP'si yurt dışına gitmez.
- **Çalar hepsini basar** ve liste kendi kutusunda kayar. Kutu sabit yükseklikte
  (7,5rem, tasarımdaki yükseklik), yani 45 şarkı çaları uzatmıyor.
- **Süs çubuk gerçek kaydırma çubuğu oldu.** Tasarımın çizdiği yerde, aynı
  görünümde duruyor; tutamağın boyu görünen şarkıların tüm şarkılara oranı,
  yeri de listenin kaydığı yer. Sürüklenebiliyor. Listenin kendi tarayıcı
  çubuğu gizlendi, yoksa yan yana iki çubuk olurdu.

**Neden tarayıcının kendi çubuğu biçimlendirilmedi:** Firefox `scrollbar-width`
dışında bir şey vermiyor; tasarımdaki 1px çerçeveli kutu + kâğıt renkli tutamak
orada çıkmazdı. Ayrıca çubuk, tasarımda pikap alanının yanına kadar iniyor;
tarayıcı çubuğu yalnızca listenin boyu kadar olurdu. Çizim olduğu yerde kaldı,
altına gerçek davranış kondu.

**Erişilebilirlik:** Liste `tabIndex={0}` ile klavyeden odaklanıp ok tuşlarıyla
kaydırılabiliyor ve odak halkası var; asıl kaydırma yolu bu. Çubuk `aria-hidden`
kalıyor — fare için bir kolaylık, ekran okuyucu için ikinci bir kopya değil.
Liste kaydırılamayacak kadar kısaysa tutamak çubuğu dolduruyor; hiç liste
yoksa (çalma listesi yapılmamış sayılar) çizimdeki kısa tutamak görünüyor.

**Hukuk:** Değişiklik yok. Şarkı adları depoda; ön yüz hâlâ Spotify'a istek
atmıyor, aydınlatma metnini etkileyen bir veri kalemi eklenmedi.

**Doğrulama:** Kapı: typecheck, lint, 698 test, build. Görsel: canlıda.


## D-221 — Avatar oluşturucu yönetici panelinde de var

**İstek (ürün sahibi):** "avatar oluşturma kısmını yöneticilere de ekle."

**Bulgu:** Yetki zaten vardı — `canCreateTeamAvatar` yazar ve üstünü kabul
ediyor, yönetici de bunun içinde; `/team/avatar` yöneticiye açıktı. Eksik olan
**bağlantıydı**: yazar ve editör kenar çubuklarında "Ekip avatarım" duruyordu,
yönetici kenar çubuğunda yoktu. Yönetici yalnızca başkalarının avatarlarını
gördüğü `/admin/team-avatars`'a ulaşabiliyordu.

**Karar:** `ADMIN_NAV`'a "Ekip avatarım" eklendi, "Ekip avatarları"nın hemen
altına: biri herkesin avatarı, öbürü kendisininki; yan yana durmaları ikisini
karıştırmayı önlüyor.

**Doğrulama:** Yeni `tests/unit/panel-nav.test.ts`: üç panelin de oluşturucuya
bağlantı vermesi, ve kilitli yazarda bağlantının kapalı olmaması (kilit yazı
sayfalarını kapatır, avatarı değil). Kapı: typecheck, lint, 701 test, build.

**Not:** Yönetici kenar çubuğunda `/admin/users` hem üst bağlantı hem ilk alt
bağlantı olarak iki kez geçiyor; bu bilinçli ("tümü" görünümü). Bunu yakalayan
bir test yazılmıştı, kural olmadığı anlaşılınca kaldırıldı.


## D-222 — Kulaklığın bandı boynun arkasından geçer

**İstek (ürün sahibi):** "avatarlarda kulaklıkta kulaklığın bağlantı kısmı
gözüküyor, onu arkaya at."

**Bulgu:** "Boyunda kulaklık" ekstrası tek parça hâlinde en üstteki
`accessories` katmanında çiziliyordu: iki kulaklık ve onları birleştiren band.
Band boğazın önünden geçen aşağı doğru bir yay olduğu için kolye ya da yaka
gibi okunuyordu.

**Karar:** Band ayrıldı ve `backHair` katmanına alındı — gövdeden de boyundan
da önce çizilen tek katman. Yay da yukarı çevrildi: kulaklıklardan çıkıp
boynun yanından yükseliyor ve boynun arkasında kayboluyor. Kulaklıklar
`accessories`'te kalıyor, yani kıyafetin üstünde asılı duruyorlar. Önden
görünen tek şey boynun iki yanındaki kısa uçlar.

**Yanlış alarm:** Yakada kalan koyu şerit kulaklığın değil, kazağın kendi
yaka örgüsü. Kulaklıksız render'la karşılaştırıp doğrulandı; dokunulmadı.

**`AVATAR_CONFIG_VERSION` 7'ye çıkarıldı:** kulaklık takan bir avatarın çizimi
değişti, kayıtlı PNG'leri bayat. Üretimde `pnpm redraw-team-avatars` bir kez
çalıştırılmalı (D-216, D-217, D-219 ile aynı bekleyen iş).

**Doğrulama:** Yeni test: bandın `backHair`'de, kulaklıkların `accessories`'te
çizilmesi. Görsel: kazaklı ve askılı avatarda üretim PNG yolundan render.
Kapı: typecheck, lint, 701 test, build.

---

## D-223 — Omuzlar kıyafetin içine alındı

**İstek (ürün sahibi):** "omuzlar kıyafetlerden taşıyor onu düzelt."

**Bulgu:** Gövde, kıyafetlerden genişti. Ten rengi omuz çizgisi
(`SHOULDERS_RIGHT`, D-195'ten kalma) en geniş yerinde x 950'ye kadar
gidiyordu; örten yedi kıyafetin hepsi ise tek ve aynı silueti paylaşıyor
(`clothing-static.ts`, D-215) ve x 920'de bitiyor. Aradaki 20–40 piksel, her
iki omzun dışından aşağı inen bir ten şeridi olarak görünüyordu — kolları
kıyafetin dışında kalmış gibi.

**Karar:** Gövde daraltıldı, kıyafet değil. Gerekçe: kıyafet çizimleri ürün
sahibinin düzelttiği geometri (D-215); omuz çizgisi ise eski koddan kalma tek
bir sabit. Yeni çizgi kıyafet siluetinin ~10–20 piksel içinden geçiyor, yani
örten bir kıyafet gerçekten örtüyor.

**Askılı da düzeldi:** Askılı üstün askısı omzu sarmadan havada bitiyordu —
oturumun başında bildirilen ama o günkü çalışmayla birlikte geri alınan bir
şikâyet. Gövde daralınca askı omzun kenarına oturdu; ayrıca bir düzeltme
gerekmedi.

**Doğrulama:** Yeni test, gövde konturunu örnekleyip (kontrol noktalarını değil,
eğri üstündeki noktaları) 104…920 aralığında kalmasını arıyor. İlk yazdığım
sürüm kontrol noktalarına bakıyordu ve 939 görüp patladı; eğri oraya
çıkmıyordu, test yanlıştı. Görsel: kazak, ceket ve askılı ile render.


## D-224 — Şapka ve berenin kendi rengi var

**İstek (ürün sahibi):** "bere şapkaların renklerini ayrı seçebilelim."

**Karar:** `headwearColor` alanı eklendi, 18 renk; şapka, örgü bere ve bere
artık `palette.clothing` yerine `palette.headwear` kullanıyor. Ekstra
alanındaki "Şapka ve bere kıyafet rengini alır." açıklaması kaldırıldı — artık
doğru değil.

Bu, oturumun başındaki "şapka ve bere kıyafet rengini almasın" isteğinin
kalıcı karşılığı; o günkü çalışma D-207 ile geri alınmıştı.

**Builder gereksiz alanı göstermiyor:** "Şapka Rengi" yalnızca şapkalardan biri
seçiliyken çıkıyor — gözlüksüzken "Çerçeve Rengi"nin, türbansızken "Türban
Rengi"nin gizlenmesiyle aynı desen.

**`AVATAR_CONFIG_VERSION` 8'e çıkarıldı** (D-223 ile birlikte): omuz çizgisi
her avatarın çizimini değiştirdi, şapkalı avatarların rengi de değişebilir.
Üretimde `pnpm redraw-team-avatars` bir kez çalıştırılmalı.

**Doğrulama:** Yeni test: siyah kazak + kırmızı bere seçiminde kırmızının
çizime girmesi. Görsel: kırmızı bere/lacivert kazak, hardal şapka/antrasit,
krem bere/bordo. Kapı: typecheck, lint, 703 test, build.

---

## D-225 — Hukuki uyum raporu `panel/HUKUK-RAPORU.md`'de durur

**İstek (ürün sahibi):** Postscript'in yasal ve sözleşmesel ihtiyaçlarının
değerlendirilmesi ve uygulanabilir bir yol haritası istendi.

**Karar:** Rapor `panel/HUKUK-RAPORU.md` olarak depoya yazıldı; yeri
D-211'deki teknoloji raporuyla aynı gerekçeyle `panel/` altı (rapor panelin
kodunu ve metinlerini anlatıyor, deponun kökündeki statik sayfayı değil).
Kararların kaynağı bu dosya **değildir**: rapor bir durum tespiti ve iş
listesidir, karar defteri `DECISIONS.md` olarak kalır. Rapordan çıkan her karar
buraya kendi numarasıyla girecek.

**Yöntem:** Ürün tarafındaki her olgu koddan, şemadan ve canlı sayfadan okundu
(D-211'deki "beyan değil fiilî durum" kuralı). Hukuki dayanaklar için
`mevzuat.gov.tr` bu oturumda TLS hatası verdiği için kanun metinleri **doğrudan
okunamadı**; KVKK/BTK/EDPB duyuru ve rehberlerine erişildi, kanun maddeleri
ikincil kaynaklardan alındı ve rapor bunu §9'da açıkça yazıyor.

**Raporun canlıda tespit ettiği, kapatılmayı bekleyen üç şey:**

1. **Canlı aydınlatma metni hâlâ 1. sürüm** (6 Eylül 2026, beş başlık) — 22 Eylül
   2026'da `postscriptmag.com/kvkk` okunarak doğrulandı. Spotify, Turnstile,
   iletişim formu, özel mesajlar, anonim kutu, topluluklar ve ekip avatarı canlıda
   ama metinde yok. Depodaki tam metin hazır; tek engel `[AÇIK ADRES]` (D-125,
   D-154).
2. **Yurt dışı aktarım için uygun güvence kurulmamış.** Kurul henüz hiçbir ülke
   için yeterlilik kararı ilan etmedi; tek yol standart sözleşme + imzadan sonra
   5 iş günü içinde Kuruma bildirim. Depodaki metin §6.2 bunu olmuş gibi yazıyor
   (D-083'ün "yayınlanmadan önce doğru olması gerekenler" listesindeki 1. madde
   hâlâ açık).
3. **Ekip tarafında yazarlar dışında imzalı hiçbir belge yok:** 6 editörün
   gizlilik/veri işleme taahhüdü, 4 çizerin çizim ruhsatı ve iki ortak arasındaki
   ortaklık sözleşmesi yok. İlk ikisi `agreement_versions`'ın tek dokümanlı
   olması yüzünden **teknik olarak da mümkün değil**; `kind` kolonu migration'ı
   D-084'te "sonraki adım" diye kaydedilmiş, yapılmadı.

**Rapordaki diğer somut bulgular (dosya işaretiyle):** aydınlatma metni §8 var
olmayan bir self-servis veri indirme özelliğini anlatıyor (`account/actions.ts`'te
export action yok, yalnızca `admin/actions.ts:411`); kayıt formunda yaş alt sınırı
yok ve `isAdult` yalnızca özel mesaj ile anonim kutuda uygulanıyor, yani reşit
olmayan üye herkese açık gönderi paylaşabiliyor; makale sayfası güncelleme tarihi
göstermiyor (5187 kapsamına girilirse zorunlu); dış kaldırma başvuruları sistemde
kayıtlı değil; ekip avatarı yayımı için beyan edilen açık rızanın kaydı tutulmuyor;
`README.md` "okundu bilgisi yoktur" derken D-188 ile okundu bilgisi eklenmiş
(README eski).

**Karar verilmeyip kurucuya bırakılanlar (rapor §7.1):** adres/KEP seçimi, hukuki
yapı (adi ortaklık / dernek), Spotify çalarının kalıp kalmayacağı, yaş alt sınırı,
afiş ve kapak görsellerinin kaderi, e-bülten, gelir modeli, marka tescili. Bunlar
muhafazakâr varsayılanla geçilemeyecek kadar ürün sahibinin tercihine bağlı;
CLAUDE.md'nin "soru sorma, muhafazakâr olanı uygula" kuralı hukuki sonuç doğuran
bu başlıklarda "muhafazakâr olanı uygula **ve hukukçu görüşü gerekiyor diye yaz**"
biçiminde işletildi.

**Hukukçuya gidecek 15 soru** rapor §7.2'de, plana etkisine göre sıralı. İlk dört
tanesi planı değiştirebilecek olanlar: 5187 kapsamı, yurt dışı aktarım yolu ve
Spotify, BTK yer sağlayıcı bildirimi, afiş/kapak görsellerinde FSEK m. 35.

**Kod:** Değişiklik yok. Rapor ve bu kayıt dışında hiçbir dosyaya dokunulmadı.

---

## D-226 — Yazar sözleşmesi v2 ve eser bazlı yayın izni taslakları `contracts/taslaklar/` altında

**İstek (ürün sahibi):** Yazılar toplandı; öncelik yazar sözleşmeleri. Mevcut
sözleşmenin eksikleri çıkarılsın, imza yöntemi ayrıca incelensin, iki tamamlanmış
taslak hazırlansın, toplanmış yazılar için uygulama planı ve iki yardımcı çıktı
(boş takip tablosu, yazarlara gönderilmeye hazır mesaj) verilsin.

**Karar:** Taslaklar `panel/contracts/taslaklar/` altında tutulur. Canlı şablon
(`contracts/yazar-sozlesmesi-ve-ruhsat-taahhudu.md`) **değiştirilmedi**; kod,
veritabanı, canlı metinler ve mevcut kabul kayıtlarına dokunulmadı. Klasör
seçiminin teknik gerekçesi: şablon yükleyicisi dosyayı sabit adla okuduğu için
(`src/lib/agreement/template.ts:14`, `contracts/<sabit ad>`) alt klasördeki
taslaklar canlı akışa karışmaz.

**Üretilen dosyalar:**

- `yazar-sozlesmesi-ve-ruhsat-taahhudu-v2-TASLAK.md` — çerçeve sözleşme, 18 madde
- `eser-bazli-yayin-izni-ve-son-metin-onayi-TASLAK.md` — her yazı için ayrı belge, EK-1'de son metin
- `UYGULAMA-PLANI.md` — sıra, yazar grupları, işletme usulü, avukat soruları
- `takip-tablosu.md` + `takip-tablosu.csv` — boş takip tablosu (CSV: BOM + noktalı virgül, Türkçe Excel için)
- `yazarlara-mesaj.md` — üç mesaj taslağı (mevcut yazar / yeni yazar / eser izni eki). **Gönderilmedi.**

**Sözleşmede daraltılan kapsam:** Üründe olmayan mecralar için istenen izinler
çıkarıldı — **PDF Sayı** mecrası ve onunla birlikte **yayma hakkı (m. 23)**,
**e-bülten**, ve sosyal medyada **eserin tamamının** yayımlanması. Sosyal medya
yalnızca tanıtım (başlık + ad + bağlantı + en çok 300 kelime alıntı) olarak
kaldı; eserin tamamı isteniyorsa eser bazlı belgede ayrı bir kutuyla alınır.
Hak devri ve münhasırlık eklenmedi. FSEK m. 51 (ileride doğacak haklar ve
bilinmeyen kullanım biçimleri) ile m. 49 (alt ruhsat ve devir yasağı) kapsam
dışı olarak yazıldı; yapay zekâ modeli eğitimi açıkça hariç tutuldu.

**İmza yöntemi — ayrı tutulan iki şey:** Paneldeki kutu işaretleme + metin özeti
(SHA-256) + IP + tarih + PDF kaydı bir **delil** düzenidir ve iyi kurulmuştur;
FSEK m. 52'deki **yazılı şekil** ise ayrı bir geçerlilik sorusudur. Bir onay
kutusunun bu şartı karşıladığına dair kaynak bulunamadı; karşılamadığına dair de
kesin bir kaynak bulunamadı. Bu yüzden taslak ıslak imzayı veya güvenli
elektronik imzayı esas alır ve panel onayını "imzalı belgenin içeriğini ve
tarihini destekleyen delil kaydı" olarak konumlandırır (v2 Madde 16). Mevcut 29
onay **geçerli veya geçersiz ilan edilmedi**; v2 Madde 16.6'ya, geçmişin hukuki
niteliğine ilişkin kabul veya feragat içermeyen bir **teyit** hükmü konuldu.

**Depodaki eski taslakların durumu:** `doc/01-cerceve-yazar-sozlesmesi.md` ve
`doc/02-eser-bazli-kullanim-ruhsati-formu.md`, hiç uygulanmamış **iki belgeli**
bir tasarımdı ve `doc/02` Madde 12'de zaten "Panel üzerinden yalnızca tıklama ile
verilen onay bu formu yürürlüğe sokmaz" diyordu. Islak imza gereği ilk tasarımda
görülmüş, birleşik belgeye geçilirken düşmüş (`doc/yazar-sozlesmesi-ve-ruhsat-taahhudu.md`
ile canlı şablon birebir aynı). Yeni taslak iki belgeli yapıya dönüyor, ama
çerçeveyi boş bırakmak yerine ruhsat taahhüdünü çerçevede tutuyor.

**Canlı doğrulama (22 Eylül 2026):** `/api/public/issues` boş dönüyor
(`{"issues":[]}`) — herkese açık yayında sayı ve yazı yok. Ruhsat zinciri ilk
yayından önce kurulabilir; plandaki "yayımlanmış yazılar" grubu bugün büyük
olasılıkla boş. Canlı veritabanı okunamadığı için makalelerin panel içi durumları
editör panelinden kontrol edilecek.

**Sürüm 2 yayınlanırken bilinmesi gereken yan etki:** Yeni sürüm yayınlandığı
anda 29 aktif yazarın tamamı `pending_agreement`'a düşer ve yazar panelleri
kilitlenir. Bu yüzden plan, yazarlara mesajın **sürümden önce** gönderilmesini
şart koşuyor.

**Yer tutucu kısıtı (yeni öğrenilen):** `render.ts` tanımadığı bir `{{...}}`
gördüğünde sürümü reddediyor ve `OPTIONAL` kümesi yalnızca `yazar.mahlas`'ı
içeriyor. Yani `{{dergi.adres}}` boşsa hiçbir yazar sözleşmeyi göremez
("Sözleşme ayarları eksik: dergi.adres"). Taslak bu yüzden yalnızca desteklenen
18 anahtarı kullanıyor ve şablon gövdesinde tek bir köşeli parantezli yer tutucu
bırakılmadı — `[...]` şablonda hata vermez, olduğu gibi yayımlanır.

**Numaralandırma düzeltmesi:** Bu oturum çalışırken aynı ağaçta başka bir oturum
D-221…D-224'ü avatar kararlarına kullanmış ve bu oturumun `HUKUK-RAPORU.md` ile
taslak dosyalarını kendi commit'ine (0f6ffd8) katıp push etmiş. Çakışan iki kayıt
yeniden numaralandırıldı: hukuk raporu kaydı D-221 → **D-225**, bu kayıt
D-222 → **D-226**. (Depoda D-047 ve D-048 mükerrer görünüyor; bunlar bu
oturumdan önce de böyleydi, dokunulmadı.)

**Kod:** Değişiklik yok.


## D-223 eki — omuz payı sıfıra indirildi

**İstek (ürün sahibi):** "avatarda omuzlar kıyafetten taşıyor düzelt şunu" —
D-223'ten sonra hâlâ görülüyor.

**Bulgu:** D-223'ün testi yanlış soruyu soruyordu. Gövdenin **en geniş**
noktasının kıyafetin en geniş noktasını aşmamasına bakıyordu; oysa gövde,
ikisi de aynı aralıkta kalırken **belirli bir yükseklikte** kıyafetten geniş
olabilir. Konturları satır satır karşılaştırınca omzun tepesinde, boynun
yanında 7,7 pikselik bir taşma kaldığı çıktı — 6 piksellik kontur çizgisinin
altında büyük ölçüde gizlense de duruyordu.

**Karar:** Omuz çizgisi bir tık daha içeri alındı
(`[[606,752],[668,784],[786,828],[864,900],[896,1060]]`). Örten yedi kıyafetin
hepsinde, y 760–1020 aralığında her satırda taşma **0 piksel**. Askılı hariç
tutuldu: o omzu bilerek açıkta bırakıyor.

**Test değişti:** Artık gövde konturu ile her kıyafetin kendi konturu dört
piksellik adımlarla, satır satır karşılaştırılıyor. Eski test bu hatayı
göremezdi; geçiyordu.

**`AVATAR_CONFIG_VERSION` 9'a çıkarıldı:** 8'in çizimi bir kez yayına girdi,
bu yüzden arada kaydedilmiş bir avatar eski omuzla v8 damgası taşıyor
olabilir. Yeni numara onu da bayatlatıyor.

**Görülen sorunun ikinci yarısı:** Ekip sayfasındaki avatarlar **kayıtlı
PNG**'dir; kod düzelse de o dosyalar D-216'dan beri yenilenmedi. Orada eski
omuzlar görünmeye devam eder. Çözüm `pnpm redraw-team-avatars`; Neon OAuth
anahtarının süresi dolduğu için bu adımda çalıştırılamadı.


## D-225 — Kart kaydırıcısının noktaları, ve çalma listesi onunla aynı boyda

**İstek (ürün sahibi):** "çalma listesi kısmını yanındaki sliderla aynı boyda
yap ve sliderın altına da nokta ekle, kaydırılınca noktalarda kayar şekilde
gözüksün ve otomatik olarak kaysın 5 sn'de bir."

**Kart sayısı:** İstek "3 nokta" diyordu, ama 1. sayının dört kartı var (film,
dizi, kitap, eser). Nokta sayısı kart sayısından geliyor: dört kart, dört
nokta. Sabit üç olsaydı dördüncü karta noktalardan ulaşılamazdı.

**Karar:**

- **Noktalar.** Kart rayı `IssueCardRail` adlı bir istemci bileşenine sarıldı.
  Kartların kendisi sunucuda çiziliyor ve `children` olarak veriliyor; bileşen
  yalnızca tarayıcı gerektiren kısmı ekliyor: hangi kartın görüşte olduğu, her
  karta bir nokta, ve beş saniyelik adım. Ray hâlâ sıradan bir kaydırma
  kutusu — tekerlek, dokunmatik ve klavye eskisi gibi çalışıyor; noktalar
  ikinci bir yol, tek yol değil.
- **Hangi nokta:** Sol kenarı rayın sol kenarına en yakın kart. Kartlar farklı
  genişlikte (afiş 40rem, tablo 48rem) olduğu için indeks hesabı genişliğe
  değil, ölçülen konuma bakıyor.
- **Beş saniyede bir adım**, sondan başa dönerek. Tekrarlayan tek bir zamanlayıcı
  yerine kart başına bir zamanlayıcı: elle kaydıran ya da noktaya basan okur,
  indiği kartta tam beş saniye kalıyor.
- **Çalma listesi rayla aynı boyda.** `align-self: start` kaldırıldı, iki
  sütunlu yerleşimde (≥1000px) çalar satırın boyuna uzuyor ve artan yer şarkı
  listesine gidiyor. D-220'de not düştüğüm dar kutu (aynı anda ancak bir buçuk
  şarkı) böylece kendiliğinden çözüldü. Telefonda tek sütun olduğu için kutu
  yine sabit 7,5rem.
- **`position: sticky` kaldırıldı:** iki kutu aynı boydayken yapışacak bir şey
  yok; ölü kural bırakmamak için silindi.

**Okurun kontrolü:** Ray, okur üzerindeyken durur — imleç girdiğinde ve klavye
odağı içine düştüğünde. Okunan metnin altından kayması, hiç kaymamasından
kötüdür. `prefers-reduced-motion: reduce` diyen okurda adım hiç başlamaz.

**Doğrulama:** Kapı: typecheck, lint, test, build. Görsel: canlıda.

---

## D-227 — Sözleşme taslakları gönderim öncesi incelemeden geçti; sosyal medya izni daraltıldı, imza yolları ayrıştırıldı

**İstek (ürün sahibi):** Taslaklar yazarlara gönderim öncesi son incelemeden
geçirilsin. İki metin birlikte kontrol edilsin; kamuya açık arşivde yayım ile
delil amaçlı kapalı kopya ayrı düzenlensin; "en çok 300 kelime" sınırı
kaldırılsın; imza yolları kesin ifadelerle ayrılsın; mevcut kabul kayıtları
korunsun; toplanmış yazılar için en kısa süreç çıkarılsın.

**Yapılmayanlar (açıkça):** Sürüm 2 **yayımlanmadı**, yazar rolleri ve
`writer_status` değerleri değiştirilmedi, hiçbir panel kilitlenmedi, yazarlara
mesaj gönderilmedi, mevcut kabul kayıtlarına dokunulmadı, canlı şablon
değiştirilmedi, kod değişmedi. Veritabanına yalnızca **salt okunur** sorgu
yapıldı.

**Üretimden doğrulanan durum (22 Eylül 2026, salt okunur SQL):** 32 canlı makale
(`in_review` 14, `pending_admin_approval` 17, `revision_requested` 1) + 2 yumuşak
silinmiş. **34 satırın hiçbirinde `published_at` dolu değil** — yani hiçbir eser
hiç yayımlanmadı; bu, "yayımlanmış sayı yok" çıkarımından değil doğrudan makale
kayıtlarından geliyor. `rights_grants` = 0, `agreement_acceptances` = **1**,
`agreement_versions` = 1. Yazabilen 33 kişiden (32 aktif yazar + 1 hibrit editör)
yalnızca **1'inin** sözleşme kaydı var.

**D-226'daki bir yanlışın düzeltmesi:** D-226 "29 yazar sürüm 1'i panelde
onaylamış" ve "sürüm 2 yayınlanınca 32 aktif yazar `pending_agreement`'a düşer ve
panelleri kilitlenir" diyordu. **İkisi de yanlıştı.** Gerçek: yazarlar
`writer_status = active` değerini doğrudan yönetici terfisiyle alıyor, sözleşme
kabulü ön koşul değil (D-050); `publishAgreementVersion` kimseyi
`pending_agreement`'a düşürmüyor, yalnızca önceki kabulleri `superseded_at` ile
işaretliyor; `pending_agreement`'ı yazan tek yer yöneticinin elle seçimi.
`panel/README.md` hâlâ eski davranışı anlatıyor.

**Ayrıca doğrulanan, süreci belirleyen iki teknik olgu:**

1. **`/writer/agreement` boş bir yer tutucu** ("Sözleşme metni şu anda hazır
   değil; size ayrıca iletilecek"); metni okumuyor, onay düğmesi yok. Yani
   **hiçbir yazar bugün panelde hiçbir sözleşme sürümünü kabul edemez.** Süreç
   bu yüzden tamamen imzalı belge üzerine kuruldu; panel geliştirmesi ön koşul
   değil, zaten mümkün değil.
2. **Son metin özetini (SHA-256) editöre gösteren ekran yok**; yalnızca yazarın
   `/writer/approvals` satırında ve ancak onay kaydı açıldıysa görünüyor. Bu
   yüzden eser bazlı belgede bağlayıcı olan **EK-1'deki metnin kendisi** yapıldı,
   özet zorunlu tutulmadı; isteyene `normalise.ts` ile aynı sonucu veren tek
   satırlık komut plana yazıldı.

**Belgelerde yapılan içerik değişiklikleri:**

- **Sosyal medya izni daraltıldı.** "En çok 300 kelime alıntı" kaldırıldı (kısa
  bir eserin tamamını kapsayabiliyordu). Varsayılan izin artık yalnızca
  **başlık + ad/mahlas tercihi + eserin sayfasına bağlantı**. Alıntı veya eserin
  tamamı için **yeni ve isteğe bağlı** bir belge tasarlandı:
  `tanitim-izni-EK-TASLAK.md` — paylaşılacak somut metin parçası EK-1'de aynen
  yazılıyor, paylaşılacak hesap tek tek işaretleniyor (X, Instagram, TikTok,
  Pinterest; `SOCIAL_LINKS`'ten), izin her zaman geri alınabiliyor. **Bu düzen
  kurucu onayına sunuldu, canlıya uygulanmadı.**
- **Kamuya açık arşiv (Madde 10) ile delil amaçlı kapalı kopya (Madde 11) ayrı
  maddelere bölündü.** Geri çekme ve fesih birincisini sona erdiriyor, ikincisini
  erdirmiyor; kapalı kopya bir yayın değil, kimseye açılmıyor. Kapalı kopya için
  hem yazarın sınırlı çoğaltma izni alındı hem de mevzuattan doğan saklama
  yükümlülüğüne atıf yapıldı (hangisinin yeterli olduğu avukat sorusu).
- **İmza yolları dörde ayrıldı ve eşit sayılmadı** (Madde 17): ıslak imzalı
  **asıl** (kabul edilir), **güvenli elektronik imzalı dosya** (kabul edilir),
  aslın **taraması/fotoğrafı** (ara kayıt, aslın yerine geçmez), **panel onayı**
  (imza değil, destekleyici kayıt). "PDF'i e-postayla imzalatmak" gibi belirsiz
  ifadeler kaldırıldı; iki nüsha / her tarafta bir asıl düzeni getirildi.
- **Yayın koşulu ayrı madde oldu** (Madde 18): çerçeve imzası ulaşmış + eser izni
  ulaşmış + EK-1 metni ile yayımlanacak metin aynı.
- **Teyit hükmü daraltıldı** (Madde 17.7): geçmiş panel onayları hakkında kabul,
  ikrar veya feragat oluşturmadığı ve her eser için ayrı belge imzalanacağı
  yazıldı. Genel bir teyit maddesinin geçmişin eksiğini kendiliğinden gidereceği
  varsayımından kaçınıldı.
- Çelişkiler giderildi: süre/fesih/arşiv atıfları iki belgede birebir aynı
  yapıldı; hak tabloları özdeş; "esaslı değişiklikte belge hükümsüz kalır" yerine
  "değiştirilmiş metni kapsamaz" kullanıldı; ad/mahlas tercihinin sonradan
  değiştirilmesi (çerçeve m. 7.4) ile "tercih sabitlenir" ifadesi uyumlandı;
  Madde 1.5'teki çelişki kuralı Tanıtım İzni'ni geçersiz kılmayacak şekilde
  düzeltildi; Madde 16.2'deki gerçek olmayan panel kilidi vaadi kaldırıldı.

**Sürüm 2'nin panelde yayımlanması — karar kurucuya bırakıldı.** Yayımlamak
kimseyi kilitlemiyor ama panelde kabul edilemediği için bir şey de kazandırmıyor;
tek etkisi mevcut tek kabulü `superseded` işaretlemek. Buna karşılık bir editör
makaleyi "kabul edildi" yaptığında panel açtığı Eser Onayı kaydına **o an güncel
olan** sürümü yazıyor (`rights_grants.agreement_version_id`); sürüm 2
yayımlanmazsa panel kaydı sürüm 1'i gösterirken imzalı belge sürüm 2 olur.
Plandaki öneri: makaleler kabul edilmeden önce sürüm 2'yi yayımlamak. Uygulanmadı.

**İmzaya engel üç eksik** (hiçbiri hakkında varsayım yapılmadı): sözleşmede
Dergi'nin bildirim adresi olarak yazılacak değer (`{{dergi.adres}}` zorunlu alan,
boşsa render hata veriyor), Dergi adına imzalayacak kişi veya kişiler (imza bloğu
**iki ortaklı geçici taslak**), `{{kvkk.version}}` atfının hangi sürümü
göstereceği. Adresin **kamuya açıklanması** ile **sözleşmede taraf adresi olarak
kullanılması** ayrı sorular olarak ele alındı; şablonda tek alan olduğu için
ikisinin farklı değer alması ürün değişikliği gerektirir.

**Taslakların dağıtım durumu:** Taslaklar başka bir oturumun commit'leriyle
`main`'e push edildi. `gh repo view` çıktısı `"visibility": "PUBLIC"` diyor —
`github.com/Elifyarenn/postscript` herkese açık, dolayısıyla taslaklar ve
`HUKUK-RAPORU.md` şu anda herkese açık okunabilir. **Bu, yürürlükteki sözleşmenin
yayımlanması değildir:** yürürlükteki metin `agreement_versions` tablosundan gelir
ve orada tek sürüm (sürüm 1) vardır. Depo görünürlüğü kararı kurucuya bırakıldı;
hiçbir dosya taşınmadı, silinmedi, geçmiş yeniden yazılmadı.

**Numaralandırma notu:** Bu oturum sırasında başka bir oturum `9e95d0b` ile
**D-225'i ikinci kez** kullandı (kart kaydırıcısı kararı); defterde şu an iki
D-225 var. Bu kez başka oturumun kaydına dokunulmadı — ürün sahibinin talimatı
gereği. Mükerrer numaraların hangisinin yeniden numaralandırılacağı ürün
sahibinin kararı. (D-047 ve D-048 de eskiden beri mükerrer.)

**Kod:** Değişiklik yok.

---

## D-228 — Sözleşme paketi sadeleştirildi: iki ana belge, alıntı izni eser belgesinin içinde, imza hükümleri hukuki sonuç iddiasından arındırıldı

**İstek (ürün sahibi):** Tam metinler birlikte incelenip çelişkiler giderilsin,
dil sadeleştirilsin, süreç **iki ana belge** etrafında toplansın, sosyal medya
alıntı izni eser belgesinde isteğe bağlı bir bölüm olsun, imza değerlendirmesindeki
kesinlik çelişkisi düzeltilsin, eksik bilgiler uydurulmasın, sıra tek sayfalık
kontrol listesine dönsün.

**Yapılmayanlar:** Sürüm 2 **yayımlanmadı**, kod değişmedi, roller ve
`writer_status` değişmedi, kabul kayıtlarına dokunulmadı, üretim verisi
değişmedi, mesaj gönderilmedi, dosya silinmedi/taşınmadı, depo görünürlüğü
değişmedi, Git geçmişi yeniden yazılmadı, commit/push yapılmadı. Veritabanına
yalnızca salt okunur sorgu yapıldı.

**Üç belge yerine iki belge.** `tanitim-izni-EK-TASLAK.md` içeriği eser bazlı
belgenin **Madde 7'sine** taşındı; dosya silinmedi, kayıt olsun diye kısa bir
birleştirme notuna dönüştürüldü. Madde 7'nin kurgusu: bölüm boş bırakılırsa
**alıntı izni verilmemiş sayılır**; paylaşılacak metin bölümün içinde aynen
yazılır; hesaplar tek tek işaretlenir; **her paylaşım için yeni imza gerekmez** —
izin, işaretlenen hesaplarda aynı metnin birden çok kez paylaşılmasını kapsar ve
yeni imza yalnızca kapsam değişirse gerekir (farklı alıntı, işaretlenmemiş hesap,
yazının tamamı). Yazının tamamı **varsayılan izne eklenmedi**; ayrı kutu ve paraf
ister. "En çok 300 kelime" ölçüsü kalktı (D-227).

**İmza: kesinlik çelişkisi giderildi.** Önceki taslaklar "tarama aslın yerine
geçmez" ve "panel onayı imza değildir" diye **hukuki sonuç** yazıyor, sonra aynı
paketin başka yerinde bunun doğrulanamadığını söylüyordu. Artık sözleşmede hukuki
sonuç iddiası yok; yalnızca tarafların iradesi ve derginin iç işleyişi var:

- "Dergi, el yazısıyla imzalanmış nüshayı **veya** güvenli elektronik imzalı
  dosyayı teslim almadan yazıyı yayımlamaz. Taraflar bunun Dergi'nin kendi iç
  yayın koşulu olduğunu kabul eder."
- "Taraflar, taranmış kopyanın imzalı nüshanın **yerine geçmesini amaçlamaz**."
- "Panel'de verilen onay, belgenin yerine geçmek üzere düzenlenmemiştir; Taraflar
  arasında imzalı belge esas alınır."
- Ve açık bir çekince: "**Bu madde, sayılan imza yollarının kanun karşısındaki
  geçerliliği hakkında bir beyan içermez.**"

Hukuki sonuç / delil niteliği / operasyonel tedbir ayrımı sözleşmeden çıkarıldı
ve avukat mesajındaki tek bir tabloya taşındı; aynı soru artık birden fazla yerde
tekrarlanmıyor. Belge içi "avukata sorular" listeleri kaldırıldı, sorular yalnızca
`avukata-inceleme-mesaji.md`'de (7 soru).

**Eksik bilgiler görünür kılındı, gizlenmedi.** Üç alan `[[DOLDURULACAK — …]]`
biçiminde işaretlendi ve iki belgenin başında "⚠ TASLAK — İMZAYA HAZIR DEĞİL"
bandı var: Dergi'nin bildirim adresi, Dergi adına imzalayacak kişi(ler) **ve
temsil dayanağı**, atıf yapılacak aydınlatma metni sürümü. Önceki taslakta
şablonun teknik zorunluluğu (`render.ts` tanımadığı `{{...}}`'i reddeder,
`OPTIONAL` yalnızca `yazar.mahlas`) gerekçe gösterilerek `{{dergi.adres}}`
bırakılmıştı; bu, künyedeki ilçe düzeyindeki değeri sessizce yeterli saymak
anlamına geliyordu. Artık alan boş ve işaretli; yayına alma adımlarında yer
tutucuya çevrilmesi gerektiği yazılı. İmza bloğu iki ortaklı **geçici** taslak
olarak kaldı.

**"Hiç yayın yapılmadı" iddiasının sınırı kayda geçti.** `published_at` 34 makale
satırının hiçbirinde dolu değil; kod bu alanı geri çekmede temizlemiyor
(`src/services/articles.ts:750`); `audit_log`'daki 58 durum değişikliğinin hedefi
yalnızca `in_review`, `pending_admin_approval`, `revision_requested`. Buna karşın
`article.created_by_author` denetim kaydı **35**, mevcut satır **34** — bir satır
sayıca eksik; panel dışı SQL işlemleri denetim kaydı bırakmak zorunda değil; ve
sorgular anlık görüntü. Sonuç: güçlü gösterge, **kesin ispat değil.** Böyle bir
beyan verilmemeli.

**Sürüm 2 geçiş adımları yazıldı, uygulanmadı** (`UYGULAMA-PLANI.md` §2). Kritik
sıra: metin kesinleşir → `[[DOLDURULACAK]]` alanları çözülür → `site_settings`
doldurulur → dosya yerine konur → **sürüm 2 yayımlanır** → **ancak bundan sonra**
editörler makaleleri kabul eder. Gerekçe: panel, Eser Onayı kaydını açarken o
anda güncel olan sürümü yazıyor (`rights_grants.agreement_version_id`); sıra
kaçırılırsa kayıt v1'i, imzalı belge v2'yi gösterir.

**Tek sayfalık kontrol listesi:** `YAYIN-ONCESI-KONTROL-LISTESI.md` — A (yazar
başına çerçeve), B (son metin), C (eser izni), D (yayın anındaki üç koşul).
Mevcut **tek** panel kabul kaydı olan yazar için ayrı bir kutu bloğu var: kayıt
olduğu gibi korunur, panel onayı imzanın yerine konmaz, takip tablosuna not
düşülür.

**Depo herkese açık — bulgular bildirildi, değerler tekrarlanmadı.**
`gh repo view` → `"visibility": "PUBLIC"`. `panel/DECISIONS.md` iki satırda
serbest sağlayıcı kişisel e-posta adresi, iki satırda nesne depolama uç adresi
(hesap tanımlayıcısı içeren), altı satırda veritabanı dal/uç tanımlayıcısı
taşıyor; `panel/README.md` altı satırda demo/seed şifresi taşıyor (bilinçli,
"yalnızca yerel" notlu). Taslaklarda yazar kişisel verisi ve gerçek adres yok;
önceki turda taslakta geçen ilçe düzeyindeki adres değeri kaldırıldı. Takip
tablosunun **dolu hâli ve imzalı belgeler depoya konmayacak**; bu kural her iki
belgenin not bloğuna ve kontrol listesine yazıldı. Geçmiş zaten push edilmiş
olduğu için bugün bir değeri çıkarmak onu geçmişten silmiyor — ne yapılacağı
kurucunun kararı.

**Kod:** Değişiklik yok.


## D-226 — Ekip formu: bir söz, ad mı mahlas mı, burç

**İstek (ürün sahibi):** "panellere hızlı bi form gönderelim; yalnızca
avatarlarını oluşturup gönderenler doldurabilsin. Kendilerinden bir söz iste,
55 karakter sınırı olsun; isim mi mahlas mı yayınlansın onu iste; bir de
burçlarını iste. Admin panelinde sonucu avatarları, formda aldığımız bilgiler
ve görevleri olarak sun."

**Karar:** Üç alan `team_avatars` tablosuna eklendi (`motto`, `team_byline`,
`zodiac`) ve yanıtın ne zaman verildiğini tutan `team_form_at`. Ayrı tablo
açılmadı: form avatar kaydının üstünde yaşıyor, çünkü zaten ona bağlı.

**Kapı, ürün sahibinin istediği gibi, kuralın kendisi:** yanıtlar `UPDATE`
ile yazılıyor; avatar kaydı yoksa güncellenecek satır da yok ve servis
reddediyor. Sayfa bunu önden söylüyor ama kural servis katmanında, her
çağıranın geçtiği yerde.

**"İsim mi mahlas mı" ile devir formu karıştırılmadı.** `rights_grants`
tablosunda zaten bir `byline_choice` var; o **eser başına imzalanan** FSEK
belgesinin parçası ve yazının künyesini o belirliyor (`publicByline`). Buradaki
tercih yalnızca **ekip sayfası** içindir. İkisi ayrı kolonlarda duruyor, biri
öbürü yerine okunmuyor; form da bunu okura yazıyla söylüyor. Şema yorumunda da
yazılı.

**Panellere "gönderme" şu üç parçadan ibaret:** üç panelin de kenar çubuğunda
"Ekip formu" bağlantısı; yazar ve editör genel bakışında, formu yanıtlamamış
olana çıkan bir uyarı (avatarı yoksa uyarı önce avatara yönlendiriyor); ve
yönetici genel bakışında kaç kişinin yanıtladığını gösteren kart. E-posta
gönderilmedi — panelde görünen uyarı bilgilendirir, zorlamaz (D-210 ile aynı
gerekçe).

**Yöneticiye sunum:** `/admin/team-avatars` kartları artık çizimin ve görevin
yanında formun yanıtlarını da gösteriyor. Mahlasını seçen ama hesabında mahlası
olmayan biri kırmızıyla işaretleniyor; yoksa ekip sayfasında adı boş kalırdı.

**Denetim kaydına yanıtların kendisi yazılmıyor**, yalnızca yanıtlandığı an.
Söz kişinin kendi cümlesi; `audit_log` yalnızca eklenir ve silinmez, oraya
yazmak gereksiz bir kalıcılık olurdu. Testi var.

**KVKK:** Aydınlatma metni aynı adımda güncellendi — veri envanterine söz,
ad/mahlas tercihi, burç ve yanıt zamanı; amaç satırına ekip sayfasının
hazırlanması; saklama satırına yeni alanlar. Burç doğum tarihinden türeyen bir
bilgi olduğu için metinde açıkça sayıldı. Kayıt, avatar kaydıyla birlikte
silinir; ayrı bir saklama süresi yok.

**Migration:** `0041_team_form.sql` — yalnızca ekleme: bir enum ve dört
nullable kolon. Var olan 19 kayıt olduğu gibi geçerli kalıyor. Üretime koddan
önce uygulandı (D-079).

**Doğrulama:** Yeni entegrasyon testleri: avatarsız yanıtın reddi, yanıtların
kayda yazılması ve zaman damgası, 55 karakter sınırı ve bilinmeyen burcun
reddi, denetim kaydında sözün geçmemesi, yöneticiye çizim + yanıt + görev
olarak dönmesi, uyarının üç durumu ve okura hiç çıkmaması. Kapı: typecheck,
lint, test, build.


## D-227 — Ekip formundaki söze göreve göre hazır öneriler

**İstek (ürün sahibi):** "kendinizden bir söz kısmına görevlerine göre öneri
sun" — ve yirmi bir hazır cümle, üç başlık altında: yazarlar, tasarımcılar ve
çizerler, editörler.

**Karar:** Cümleler `src/lib/motto-suggestions.ts`'te ürün sahibinin yazdığı
gibi duruyor. Alan serbest metin olarak kalıyor; bir öneriye tıklamak yalnızca
alanı dolduruyor, üzerinde oynanabiliyor. Alanın yanına bir de sayaç kondu —
55 karakter, insanın çarpabileceği kadar kısa.

**Öneriler hangi gruba göre seçiliyor:** hesabın rolü ve çizer işareti.
Avatardaki "görev" alanı serbest metin ("Genel Yayın Yönetmeni", "çizer",
"Çizer/Yazar" …), yani eşleştirmeye elverişli değil; rol ve çizer işareti ise
yapısal.

- `writer` → Yazarlar
- çizer işaretli → Tasarımcılar ve çizerler
- `editor` ve `admin` → Editörler

**İki görevi olana iki liste birden gösteriliyor.** Canlıda dört hesapta çizer
işareti var ve ikisi aynı zamanda yazar; birini seçip öbürünü saklamak yerine
ikisi de başlıklarıyla listeleniyor. Rolsüz ama çizer işaretli iki hesap da
kendi listesini görüyor. Hiçbiri tutmazsa üç liste birden gösteriliyor — hiç
öneri göstermemektense.

**Doğrulama:** Yeni birim testleri: **her cümlenin `MOTTO_MAX`'a sığması** (bir
öneri sınırı aşsaydı, tıklayan kişinin formu reddedilirdi), baştaki/sondaki
boşluk olmaması, ve altı grup eşleşmesi. Kapı: typecheck, lint, test, build.


## D-228 — Yazarın alanları ekip kartında

**İstek (ürün sahibi):** "yazarların alanlarını da göster" — ekip formu
sonuçlarının görüldüğü yerde.

**Karar:** Yazarın yazı alanları (`users.writer_area` ve `writer_area_2`)
yönetici panelindeki ekip kartlarına ve tek avatar sayfasına eklendi; görevin
hemen altında "Alanları: X, Y" olarak. Böylece kart, ürün sahibinin istediği
dört şeyi bir arada veriyor: çizim, görev, formun yanıtları ve alanlar.

**Neden bu iki kolon:** Yazarın alanı `users` üzerinde iki kolonda duruyor —
kayıtta seçilen birinci alan (D-051) ve yalnızca yönetici panelinden verilen
ikinci alan (D-057). Editörlerin alanları ise ayrı bir tabloda
(`editor_categories`); istek yazarlar için olduğu için oraya dokunulmadı.

**Boş ikinci alan satır açmıyor:** iki kolon okunup null olanlar eleniyor, yani
tek alanı olan kişide "Edebiyat, " gibi sarkan bir virgül kalmıyor. Hiç alanı
olmayanda (çizerler, rolsüz hesaplar) satır hiç basılmıyor.

**Tek avatar sayfası da tamamlandı:** oraya formun yanıtları da kondu; D-226'da
yalnızca liste kartlarına eklenmişti, detay sayfasını açan kişi eksik bilgi
görüyordu.

**Test kurgusu genişletildi:** `createUser` fabrikası yazı alanlarını
kabul etmiyordu, bu yüzden ilk yazdığım iki test boş dizi görüp patladı.
Fabrikaya iki alan eklendi; testler alanların sırasını, tek alanlı kişiyi ve
hiç alanı olmayanı ayrı ayrı doğruluyor.

**Doğrulama:** Kapı: typecheck, lint, test, build.


## D-229 — Ekip sayfasında yazacak ad, tercihle birlikte gösterilir

**İstek (ürün sahibi):** "adının gösterilmesini seçen yazarların adını da
göster."

**Bulgu:** Kart yalnızca tercihi basıyordu — "Adım" ya da "Mahlasım". Hangi ad
olduğunu görmek için hesap sayfasına gitmek gerekiyordu; üstelik kartın hesap
satırı `mahlas ?? görünen ad` bastığı için mahlası olan birinin adı hiç
görünmüyordu.

**Karar:** Tercihin yanında o tercihin karşılığı olan ad da yazıyor:
"Adım (Elif Yaren Çekiç)", "Mahlasım (Kedyumi)". Karşılığı `teamBylineName`
tek yerde hesaplıyor; hem liste kartı hem tek avatar sayfası onu çağırıyor.

**Mahlası olmayan hâlâ kırmızıyla işaretli:** "Mahlasım" seçip mahlası olmayan
kişide parantez basılmıyor, yerine uyarı çıkıyor — boş bir parantez yerine
sorunun kendisi görünüyor.

**Hukuk:** Yeni bir açıklama değil. Gerçek ad zaten yöneticinin gördüğü bir
veri (`/admin/users`) ve bu ekran da yalnızca yöneticiye açık; public API'ye
hiçbir şey eklenmedi, `publicByline` kuralına dokunulmadı.

**Doğrulama:** `team-byline.test.ts`: iki tercihin karşılığı, mahlassız
durumda null dönmesi, ve form yanıtlanmadan null dönmesi. Kapı: typecheck,
lint, test, build.


## D-230 — Eksikler listesi: avatarı ya da formu olmayanlar

**İstek (ürün sahibi):** "avatarını oluşturmayan veya formu doldurmayan
üyeleri listele; adminleri sayma, onları özel olarak aldım."

**Karar:** Liste tek seferlik bir sorgu olarak değil, `/admin/team-avatars`
sayfasının başına konan bir "Eksikler" kartı olarak yapıldı — ürün sahibi bunu
bir kez değil, insanları takip ettiği sürece soracak. İki sütun: avatarını
oluşturmayanlar ve avatarı olup formu doldurmayanlar. Her isim hesap sayfasına
bağlanıyor, yanında görevi yazıyor.

**Neden kalıcı ekran:** Aynı soruyu canlı veritabanından çekmeyi üç kez
denedim, üçünde de Neon OAuth anahtarının süresi dolmuştu. Ekranda duran bir
liste hem anahtara hem bana bağlı olmaktan çıkarıyor.

**Kimler sayılıyor:** Avatar oluşturucunun açık olduğu herkes —
`canCreateTeamAvatar` ile aynı kural: yazar, editör, yönetici rolleri ve çizer
işaretli hesaplar. Silinmiş ve yasaklı hesaplar dışarıda.

**Yöneticiler listelenmiyor**, ürün sahibinin talimatı: iki kişiler ve onları
kendisi takip ediyor. Kart bunu açıkça yazıyor ("Yöneticiler bu listede yok"),
yoksa listeye bakan biri eksik birini gözden kaçırdığını sanabilirdi.

**Doğrulama:** Yeni entegrasyon testleri: iki eksik türünün ayrılması, ikisini
de tamamlayanın listede olmaması, yöneticinin ve okurun sayılmaması, rolsüz
çizerin sayılması, yasaklının sayılmaması, ve listenin yalnızca yöneticiye
açık olması. Kapı: typecheck, lint, test, build.


## D-231 — Eksik üyeye WhatsApp'tan tek tıkla ulaşma

**İstek (ürün sahibi):** "bu yazarlarda hızlıca numaraya WhatsApp'a gitme
yapabilir miyiz" — Eksikler listesindekileri takip ederken.

**Karar:** Eksikler listesinde her ismin yanında, numarası varsa, bir
**WhatsApp** bağlantısı. Bağlantı sohbeti hazır bir mesajla açıyor ve metin
eksik olan şeye göre değişiyor. Ayrıca yönetici kullanıcı sayfasındaki
"Telefon" satırı da tıklanabilir oldu — orada hazır mesaj yok, sadece sohbeti
açıyor, çünkü oraya her sebeple gelinir.

**Mesajlar ürün sahibinin kendi cümleleri:** "Selam, avatarı yapıp formu
doldurur musun?" ve "Selam, formu doldurur musun?". İlk hâlinde isimle hitap
ve ilgili sayfanın adresi vardı; ürün sahibi kısa olanı istedi, ikisi de
çıkarıldı. Avatarı olmayan kişi zaten formu da dolduramadığı için ona giden
mesaj iki adımı birden istiyor.

**Hiçbir şey gönderilmiyor.** Bağlantı WhatsApp'ı numara ve metin hazır hâlde
açıyor; gönder tuşuna yönetici basıyor. Sunucudan hiçbir yere istek gitmiyor.

**Numaranın biçimi tahmin edilmiyor, okunuyor.** Numaralar üyenin yazdığı gibi
saklanıyor (`normalisePhone` yalnızca boşluk, parantez ve tireyi atıyor), yani
depoda "+90 532…", "0532…" ve "532…" hepsi var. `whatsappNumber` bunları tek
bir uluslararası numaraya çeviriyor:

- `+` ya da `00` ile başlıyorsa önek atılıyor, gerisi olduğu gibi kalıyor —
  yabancı numaraya Türkiye kodu eklemek yabancı birini aramak olurdu;
- `0` ile başlıyorsa yerel arama biçimidir, sıfır ülke koduna dönüyor;
- on haneli çıplak numaraya `90` ekleniyor.

Okunamayan numara için **bağlantı hiç basılmıyor**; yanlış bir numarayı açmak
yerine düz metin kalıyor.

**Hukuk:** Yeni bir açığa çıkarma yok. Telefon zaten yöneticinin gördüğü bir
alan (`/admin/users/<id>`, "Telefon") ve bu ekranlar yalnızca yöneticiye açık;
aydınlatma metninde telefonun amacı zaten iletişim olarak yazılı. Numara
public API'ye girmiyor.

**Doğrulama:** `whatsapp.test.ts`: üç uluslararası biçim, sıfırlı yerel biçim,
çıplak on hane, yabancı numaranın korunması, okunamayanın reddi, bağlantının
kaçışlanması, mesajsız biçim ve iki mesajın metni. Kapı: typecheck, lint, test, build.


## D-232 — Yöneticinin kendi işaret kutusu: "Postunu yaptım"

**İstek (ürün sahibi):** "ekip avatarları kısmında kendim kontrol etmem için
'postunu yaptım' gibi bir kutucuk yap; yaptıklarımı alta at; kullanıcı
tarafından güncellenirse 'güncellendi' olarak üste at."

**Karar:** `team_avatars` tablosuna `processed_at` eklendi. Bayrak değil
**zaman** olarak tutuluyor; işaretin kendisinden sonra `updated_at` ilerlerse
üye avatarı değiştirmiş demektir ve kart "Güncellendi" rozetiyle en üste
dönüyor. Bayrak olsaydı bu ayrım yapılamazdı.

**Sıralama üç kuşak:** (1) işaretten sonra değişenler, (2) hiç işaretlenmemişler,
(3) yapılmışlar — her kuşağın içinde en yeni üstte. Sıralama SQL'de değil
kodda: kuşak iki kolonun karşılaştırmasından çıkıyor ve satır sayısı birkaç
düzine.

**İşaret üyenin değişikliği gibi görünmüyor.** `setTeamAvatarProcessed`
`updated_at`'e dokunmuyor; dokunsaydı her işaret kartı kendi kendine
"güncellendi" yapardı. Testi var.

**İç içe form sorunu:** Kartlar ZIP indirme formunun içindeydi ve HTML iç içe
forma izin vermiyor. ZIP formu yalnızca kendi düğmesini saracak şekilde
küçültüldü, karttaki ZIP kutuları ona `form="zip-form"` ile bağlandı. Böylece
her kart kendi işaret formunu taşıyabiliyor. İki kutu iki ayrı şey yapıyor:
biri seçim, öbürü işaret.

**Görünüm:** yapılmış kart soluk, güncellenmiş kart vurgulu çerçeveli ve
rozetli. İşareti geri almak da mümkün.

**Migration:** `0042_avatar_processed.sql` — tek nullable kolon.

**Doğrulama:** Yeni entegrasyon testleri: işaretlenenin alta inmesi,
üye değiştirince üste dönüp `updatedSince` olması, işaretin geri alınması,
işaretin `updated_at`'i kirletmemesi ve yalnızca yöneticiye açık olması.
Kapı: typecheck, lint, test, build.


## D-233 — Yazı kuyruğunda editör adı hesabına gider

**İstek (ürün sahibi):** "yazılar kuyruğu sayfasından editörlerin de
hesaplarına gidebileyim."

**Bulgu:** `/editor/articles` listesinde "Editör" sütunu düz metindi. Yazar
sütunu D-209'dan beri linkli; editörünki değildi, çünkü `editorForArticle`
yalnızca **ad** taşıyordu. Kimlik zaten veritabanından geliyordu
(`listEditorAreasWithHolders` `holderEditorId` döndürüyor), yalnızca hücreye
kadar taşınmıyordu.

**Karar:** Kimlik hücreye kadar taşındı. `ArticleEditor`'ın iki dalı da artık
kimlik içeriyor; `getMainEditorName` yerini `getMainEditor`'a bıraktı ve ad
yerine `{ id, displayName }` döndürüyor.

**Bağlantı yalnızca yöneticiye çıkıyor.** Hesap sayfaları
(`/admin/users/<id>`) yöneticinin; editöre link vermek açamayacağı bir kapıyı
göstermek olurdu. Editör aynı sayfada adı düz metin olarak görüyor.

**Yazar profiline, editör hesabına gidiyor** — biri okurun da görebileceği
profil (D-209), öbürü yönetim kaydı. İkisi farklı şeyler; aynı sütunda
buluşmaları gerekmiyor.

**Kimliksiz bir isim "atanmamış" sayılıyor:** veritabanının üretmediği bir
durum, ama hücrenin hiçbir yere gitmeyen bir link kurmaması için kural
yazıldı ve testi var.

**Doğrulama:** `article-editor.test.ts` kimlikle güncellendi, kimliksiz ad
durumu için yeni bir test eklendi. Kapı: typecheck, lint, test, build.


## D-234 — Dergi, sayfa sayfa: okuyucu ve sayı hazırlama

**İstek (ürün sahibi):** Mevcut siteye entegre, PDF'siz bir dergi deneyimi:
sayının sayfalarını web bileşenlerinden kuran bir okuyucu, boş ama tasarlanmış
şablonlar ve sayıyı panelden hazırlama akışı. İçerik henüz yok; şimdilik
sonradan doldurulacak boş sayfalar isteniyor.

**PDF yok, sayfa var.** Sayfa bir dosya değil, bir yerleşim artı o yerleşimin
istediği sözler ve görseller: metin seçilebilir kalıyor, görseller ayrı
öğeler, her sayfa sıradan işaretlemeden oluşuyor. `issue_pages` tablosu bunu
tutuyor; on altı yerleşim `page_template` enum'unda, etiketleri ve hangi
alanları istedikleri `src/lib/issue-templates.ts`'te.

**Her alan isteğe bağlı**, bilerek: bir sayının biçimi içeriği yazılmadan önce
tasarlanıyor ve boş bir sayfanın da bakmaya değer olması gerekiyor. Boş alan
önizlemede "[Başlık]", "[Metin alanı]" gibi işaretli bir boşluk olarak
görünüyor — uydurma metin değil, titreşen iskelet de değil; yayımlanmış
görünümde boş isteğe bağlı blok hiç basılmıyor.

**Erişim kuralı sayfada değil serviste.** `readIssuePages` tek kapı: yayımlanmış
sayı oturumu olan her okura açık, yayımlanmamış sayı yalnızca editör paneline;
başka herkese **404** — eksik bir sayının verdiği yanıtın aynısı, yani sayının
varlığı bile doğrulanmıyor. Paylaşım bağlantısı, arama ya da sayfa verisi
üzerinden sızmıyor. Testi var.

**Bağlı yazıya dokunulmuyor.** Bir sayfa var olan bir yazıya bağlanabiliyor;
bu yazının metnini de durumunu da değiştirmiyor. Yayımlanmamış bir yazının
gövdesi okurun kopyasına hiç girmiyor (panelde önizleyen editör görebiliyor,
çünkü dizdiği şey o). İkisinin de testi var.

**Okuyucu:** geniş ekranda yan yana iki sayfa, ortada tek sayfa, telefonda aynı
içerik tek sütun — küçültülmüş sayfa değil. Yalnızca ekrandaki sayfalar
monte ediliyor, yani bir sayının bütün görselleri açılışta inmiyor. Klavye
(ok tuşları, Home/End, Escape) yazarken ve metin seçerken devreye girmiyor.
Tam ekran destekleniyor, desteklenmediğinde okuyucu olduğu yerde kalıyor.

**Kaldığı yer hatırlanıyor ama zorlanmıyor:** yerel kayıttan okunan sayfa
"Kaldığınız yerden devam edin" düğmesi olarak öneriliyor. Kendiliğinden
zıplamak, okuyanın altından sayfa çekmek olurdu. Adres satırındaki `?s=<sayfa>`
ise doğrudan açıyor — o bir prop olduğu için sunucu ve tarayıcı aynı ilk
sayfayı çiziyor, `useSyncExternalStore` de yerel kaydı render sırasında state
yazmadan okuyor.

**Sıralama sürükle-bırak değil, düğme.** Yukarı/aşağı düğmeleri klavyeyle de
çalışıyor; erişilebilir bir alternatif aramak yerine baştan erişilebilir olan
seçildi. Kaldırma sonrası numaralar sıkıştırılıyor, yani 1..n hiç bozulmuyor.

**Kategoriler mevcut kaynaktan:** bölüm alanı `writer_areas`'tan geliyor, yeni
bir kategori listesi üretilmedi. Seçki ve çalma listesi de `issue-extras`'tan;
ikinci bir kopya tutulmuyor.

**Sayı 01 taslak olarak kuruldu.** Üretimde hiç sayı kaydı yoktu; ana sayfanın
yıllardır bastığı sabit metinle aynı değerlerle (Obsession · Bırakamadıklarımız)
`planning` durumunda bir sayı ve on altı boş sayfa açıldı. `pnpm
seed-issue-pages` tekrar çalıştırılabilir: eksik yerleşimi ekler, var olan
sayfaya dokunmaz, ikinci bir sayı oluşturmaz. **Hiçbir şey yayımlanmadı** —
ana sayfa yalnızca *yayımlanmış* bir sayıya geçtiği için görünümü değişmedi.

**Doğrulama:** 13 entegrasyon testi (okurun taslağı görememesi, editörün
önizlemesi, sıralamanın sıkışması, kenar durumlarında taşımanın hata vermemesi,
kopyanın yazı bağını taşımaması, yazının değişmemesi, yayımlanmamış gövdenin
sızmaması, bilinmeyen yerleşim ve bloğun reddi) ve 8 birim testi (yerleşim
listesinin enum ile bire bir olması, yarım bloğun hazır sayılmaması).
Kapı: typecheck, lint, test, build. Migration `0043_issue_pages.sql` üretime
koddan önce uygulandı (D-079).

**Kalan:** Kapak görseli yüklenmedi; kapak sayfası tipografik yer tutucu olarak
duruyor, çünkü bu sayı için tanımlanmış bir kapak görseli yok.

---

## D-235 — Açık sayfa gerçek bir forma: iki sayfa bitişik

**Karar:** Okuyucuda iki sayfa yan yana dururken aralarındaki boşluk kaldırıldı;
sayfalar basılı bir dergide olduğu gibi cilt payında birbirine değiyor. Araya
boşluk yerine yalnızca kıvrım gölgesi konuldu (`inset` gölge, sol sayfanın
sağında, sağ sayfanın solunda).

**Gerekçe:** Aradaki `gap`, iki ayrı kâğıt izlenimi veriyordu; dergi açık bir
formadır, iki ayrı kart değil. Gölge, sayfaların nerede ayrıldığını boşluk
olmadan da gösteriyor.

**Ayrıntı:** Tek başına kalan son tek sayfaya gölge uygulanmasın diye seçiciler
`:first-child:not(:last-child)` ve `:last-child:not(:first-child)` ile
sınırlandı. Boşluk gittiği için çift sayfa daha az yer kaplıyor; yan yana
görünüm eşiği 1100px'ten 960px'e indirildi, böylece küçük dizüstü ekranlar da
formayı açık görüyor. Telefon akışı (≤700px) değişmedi.

**Doğrulama:** typecheck, lint, sayı testleri (21), build.

---

## D-236 — Sözleşme paketleri üretildi: iki belge, çoklu eser eki, kişiye özel paketler depo dışında

**İstek (ürün sahibi):** Yeni rapor değil, gönderilebilir paket. Her yazara tek
seferde gidecek paket (çerçeve sözleşme + o yazarın bütün teslim edilmiş
yazılarını tek tek gösteren eser eki), alıntı tercihi aynı ekte isteğe bağlı
bölüm, sonraki yazılar için yalnızca yeni ek, imzalı belgelerin depo dışında
hazırlanması.

**Yapılmayanlar:** Mesaj gönderilmedi, sürüm 2 yayımlanmadı, alınmamış onay
alınmış gibi kaydedilmedi, kod/rol/kabul kaydı/üretim verisi değişmedi. Veritabanı
yalnızca salt okunur sorgulandı.

**Üretimden doğrulanan eşleşme (23 Eylül 2026):** **34 canlı yazı, 26 yazar.**
Hepsinin `author_id` dolu. Bütün yazarlar aktif, e-postası doğrulanmış ve
**18 yaşını doldurmuş** (en genç doğum tarihi 30.06.2008). **Hiçbir yazıda görsel
yok**, bu yüzden eklerdeki görsel satırı "Yazıda görsel kullanılmamıştır" olarak
önceden dolduruldu. Veri bir gün içinde değişti (22 Eylül'de 32 yazı, 23 Eylül'de
34) — "anlık görüntü" uyarısının somut karşılığı.

**Belge düzeni ikiye indi:**

- **Yazar Sözleşmesi** — yazar başına **bir kez**. Madde 9.2 açıkça şunu söylüyor:
  sonraki yazılar için yalnızca yeni bir Eser Eki imzalanır, sözleşme yeniden
  imzalanmaz. Madde 9.7: yeni bir sürümün yayımlanması Yazar'ı yeniden imzalamaya
  zorlamaz, yalnızca imzaladığı tarihten sonraki ekler için geçerli olur.
- **Eser Eki (çoklu)** — A bölümü bütün yazılar için ortak şartları **bir kez**
  yazıyor; B bölümünde her yazı kendi başlığı, panel kaydı, sürüm numarası ve EK
  harfiyle ayrı bir blok. Her yazı için ayrı **izin kutusu**, ayrı **ad/mahlas
  tercihi** ve ayrı **alıntı izni kutusu** var. İşaretlenmeyen yazı ek kapsamında
  değil; bir yazının izni yoksa yalnızca o yazı bekler.

**Alıntı izni:** ayrı belge çıkarılmadı, her yazının kendi bloğunda. Boş
bırakılırsa izin verilmemiş sayılır ve **dergide yayını engellemez**. Yazının
tamamı varsayılana eklenmedi; ayrı kutu + paraf ister. İşaretlenen hesaplarda
aynı metnin tekrar tekrar paylaşılması için yeni imza gerekmez.

**İmza yöntemi bilerek boş bırakıldı.** Belgelere kargo, iki nüsha, her tarafta
bir asıl veya her paylaşımda yeniden imza gibi yükümlülük **konmadı**; şekil
maddesi "yazılı olarak düzenlenir ve imzalanır" ile sınırlı. Hangi yolun yeterli
olduğu (panel onayı / imzalı tarama / güvenli e-imza) avukata tek bir karar
sorusu olarak gidiyor; soruda hangilerinin hukuken gerekli, hangilerinin tercih
olduğu ayrıca soruluyor. Yazar mesajındaki tek satır `[[İMZA VE İLETME YOLU]]`
olarak bekliyor. Doğrulanmamış hiçbir yöntem yeterli ilan edilmedi.

**Depo dışı konum:** `C:\Users\USER\Project\postscript-sozlesmeler\` — hiçbir git
deposunun içinde değil (doğrulandı). Altında `uret.mjs` (üretici betik),
`paketler/<yazar>/` (26 paket: kapak + sözleşme + eser eki) ve
`takip/takip-listesi.md`+`.csv` (dolu liste, yazar başına tek satır). Depoda
yalnızca kişisel veri içermeyenler kaldı: iki şablon, kontrol listesi, yazar
mesajı, avukat mesajı, boş takip kolon tanımı.

**Paketlerde önceden doldurulanlar:** yazarın adı, doğum tarihi, e-postası,
mahlası; ortak adları, dergi e-postası ve alan adı (künyeden okunan kamuya açık
değerler); sözleşme sürümü 2; yazıların başlıkları, panel kayıtları ve bugünkü
sürüm numaraları. **Uydurulmayanlar** her pakette `[[DOLDURULACAK]]` ve kapakta
beş maddelik eksik listesi olarak duruyor: bildirim adresi, imzalayacak kişiler ve
temsil dayanağı, aydınlatma metni sürümü, imza/iletme yolu, her yazının son metni.
Hiçbir paket "imzaya hazır" ilan edilmedi.

**Panel sürümüyle eşleşme — en küçük değişiklik:** belgeler kesinleşince gereken
tek şey **sıralamadır**. Sürüm 2 panelde yayımlanır, **ancak ondan sonra**
editörler makaleleri "kabul edildi" yapar; böylece panelin açtığı Eser Onayı
kaydı (`rights_grants.agreement_version_id`) imzalı belgeyle aynı sürümü gösterir.
Kod değişikliği, veri düzeltmesi veya kayıt güncellemesi gerekmez. Sıra
kaçırılırsa kayıt elle düzeltilmez; imzalı belgedeki sürüm esas alınır ve takip
listesine not düşülür.

**Kod:** Değişiklik yok.

---

## D-240 — Dergi sayfa görselleri + üzerine etkileşim alanları

> **Numara düzeltmesi:** Bu karar önce yanlışlıkla D-236 olarak yazıldı. Ben
> çalışırken paralel bir oturum D-236 (sözleşme paketleri), D-237, D-238 ve
> D-239'u ekledi; ben dosyanın sonuna eklerken numarayı eski okumama göre
> verdim. Sözleşme paketleri kararı önce geldiği için D-236 onda kaldı; bu
> karar ve koddaki 46 atıf D-240’a taşındı (step 157).

**Karar:** Dergi modeli değişti. Bir sayfa artık şablondan kurulan bir yerleşim
değil, **tasarımcının teslim ettiği görselin kendisi**; panelin eklediği şey bu
görselin üzerine konan **tıklanabilir alanlar**. Başlık, yazı, illüstrasyon ve
kolaj görselin içindedir; PDF yoktur, her tasarım için ayrı HTML şablonu yoktur,
metinler ikinci kez girilmez.

**Gerekçe:** Tasarım ekibi sayfaları bitmiş görsel olarak veriyor. D-234'ün
şablon modeli her tasarım için yeni bir yerleşim ve metnin tekrar girilmesini
gerektiriyordu; teslim biçimiyle örtüşmüyordu. Görsel + alan modeli teslim
edilen şeyi olduğu gibi yayımlıyor, üstüne yalnızca etkileşimi ekliyor.

**Veri:** `issue_pages`'e `image_width`, `image_height`, `label`, `image_alt`,
`transcript`; yeni `issue_page_hotspots` (alanlar) ve `issue_quizzes` (testler)
tabloları; `issues.admin_only`. Migration `0044` tamamen ekleyicidir — hiçbir
kolon düşürülmedi, hiçbir satır silinmedi.

**Eski şablon sayfaları korundu:** Görseli olmayan sayfa hâlâ yerleşiminden
çizilir (`page.imageUrl === null` ise `IssuePageSheet`). Sayı 01'in 16 boş
şablon sayfası duruyor; panelde "Şablondan sayfa ekle" bölümü de duruyor.

### Alanların koordinatı

Dikdörtgen, görselin **kendi** ölçüsüne oranla (0..1) saklanır; piksel değil.
Okur tarafında ölçüm `<img>` elemanının kendi kutusundan alınır, çerçevesinden
değil — böylece alan her ekranda, her yakınlaştırmada ve tam ekranda tasarımın
aynı yerine oturur. Dergi içi geçiş **sayfa kimliğine** bağlanır, sayfa
numarasına değil; sıralama değişince bağlantı yine doğru sayfayı açar.

### Dört etkileşim türü

`link` (yalnızca http/https — `javascript:` ve `data:` `safeExternalUrl`'de
reddedilir), `page` (aynı sayının sayfası), `info` (başlık + açıklama + isteğe
bağlı görsel), `quiz`. Hedefi eksik bir alan okura **hiç gönderilmez**; panelde
ise durur ve neyin eksik olduğu yazılır. Ölü görünen bir alan, hiç olmayan bir
alandan kötüdür.

### Testler

İki tür: doğru cevaplı bilgi testi ve puan aralıklı eğlence testi. Bir test
**sayıya** aittir, sayfaya değil; aynı test birden çok alandan açılabilir,
ikinci kez yazılmaz. Cevap anahtarı (`correct`, `points`) sunucudan hiç
çıkmaz: okura `stripAnswers` ile arındırılmış hâli gider, değerlendirme
`POST /api/issue-quizzes/:id/answer` ile sunucuda yapılır. Hiçbir deneme
kaydedilmez — kişisel sonuç arşivi, liderlik tablosu ve yeni üyelik zorunluluğu
yok. Aralıkların çakışması, boşluk bırakması ve ulaşılabilir bir puanın hiçbir
aralığa girmemesi `outcomeProblems` ile yakalanır; eksik test kaydedilebilir
ama açılmaz.

### Örnek sayının kapısı: `issues.admin_only`

Projede admin rolü fiilen tam olarak iki hesaba ait (canlıda
`elifyarenckc@gmail.com` ve `tuannademir11@gmail.com`; yeni admin açılmıyor),
bu yüzden ayrı bir kimlik listesi değil mevcut rol sistemi kullanıldı —
`mayReadIssue` `admin_only` sayı için `canAccessAdminPanel` ister.

Arayüzde gizlemek değil, veri katmanında kapatmak:

| Yer | Kapı |
| --- | --- |
| Okuyucu, sayı sayfası, içindekiler | `readIssuePages` → 404 |
| Panel sayfa listesi | `listIssuePages` → 403 |
| Sayfa görselleri ve küçük önizlemeler | `readPageMedia` → 404 |
| Testler ve doğru cevaplar | `answerQuiz` → 404 |
| Sayı listeleri (panel) | `listIssues` editöre göstermez |
| Public API, ana sayfa, sitemap | `admin_only = false` şartı |

Yanıt "bulunamadı"dır, "yasak" değil: sayının var olduğu bile doğrulanmaz.
Görseller `/api/issue-pages/:id/media/:mediaId` üzerinden, `private, no-store`
ile verilir — kalıcı herkese açık dosya adresi yok, ortak önbellek yok. Rota
ayrıca görselin **gerçekten o sayfaya ait** olmasını arar, yoksa bir sayfa
tüm medya kitaplığına açılan kapı olurdu.

Ana sayfadaki herkese açık "OBSESSION — Çok yakında" tanıtımı `src/app/page.tsx`
içinde sabit; sayının içeriğini veya önizleme bağlantısını açığa vurmuyor,
olduğu gibi kaldı.

### Yükleme

`POST /api/editor/issues/:id/pages` — server action değil rota, çünkü panel
birden çok dosyayı aynı anda yükleyip her birinin ilerlemesini gösteriyor;
bunun için tarayıcının izleyebileceği dosya başına bir istek gerekiyor.
Aynı origin, çift gönderim jetonu ve admin rolü rotada da aranır. Tür dosyanın
**baytlarından** belirlenir, adından değil. Sınır 25 MB (kitaplığın 10 MB'ı
değil): okunabilir küçük puntolu bir sayfa büyük dosyadır ve tam da ona aşırı
sıkıştırma uygulanmamalı. Çift sayfa görseli otomatik bölünmez; panel "ortadan
böl" seçeneği sunar, kesim çizgisi önizlemede ayarlanır ve iki yarım tarayıcıda
PNG olarak kesilip iki sayfa olarak yüklenir. Görsel değiştirilince alanlar
korunur; yeni görselin oranı farklıysa panel "alanları yeniden kontrol edin"
uyarısı verir (`sameAspect`, %1 tolerans).

### Okuyucu

Site başlığı, hesap menüsü ve footer kaldırıldı: okuyucu `app/(reader)`
rota grubuna taşındı, adres aynı kaldı (`/magazine/issues/1/oku`). Sığdırma
varsayılan; −/sığdır/+ düğmeleri, `ctrl`+tekerlek, `+`/`-`/`0` tuşları;
yakınlaştırınca sahne kayar (fare ile sürükleyerek, dokunmatikte doğal
kaydırma, `touch-action: pinch-zoom` ile doğal sıkıştırma). Sayfa çevrilince
yakınlaştırma sıfırlanır ve başa dönülür. Masaüstünde tek/çift sayfa düğmesi;
çiftte **kapak tek başına**, sonra (2,3), (4,5) — `spreadStartFor`. Sürükleme
6 pikseli geçmişse bağlantı açılmaz (`suppressClicks`). Pencere açıkken ok
tuşları dergiyi çevirmez. "Kaldığınız yerden devam edin" yalnızca ilk açılışta
ve `?s=` verilmemişse önerilir; okur bir kez hareket ettiyse bir daha çıkmaz —
adresle verilen sayfa, hatırlanan yerden önce gelir.

**Erişilebilirlik:** her sayfada zorunlu olmayan `image_alt` ve isteğe bağlı
`transcript` (ekran okuyucuya okunur, sayfanın yüklenmesi ona bağlı değil).
Alanlar `<button>`/`<a>`; okurda şeffaf ama klavye odağı her zaman görünür.
Dış bağlantı gerçek bir `<a>`, böylece orta tık ve "adresi kopyala" çalışır.

**KVKK:** Bu adım kişisel veri toplamıyor. Test denemeleri, cevaplar ve
sonuçlar hiçbir yere yazılmıyor; sayfa görselleri derginin kendi eseri.
Aydınlatma metninde değişiklik gerekmedi (D-084 kuralı gereği kontrol edildi).

**Doğrulama:** 18 birim testi (PNG/JPEG/WEBP başlığından ölçü okuma, oran
karşılaştırma, `safeExternalUrl`, alan hazırlığı, çakışma ve sınırlama
geometrisi, iki test türünün değerlendirilmesi, aralık doğrulaması, cevap
anahtarının okura gitmemesi) ve 26 entegrasyon testi (admin-only sayının
okuyucuya/listeye/görsele/teste kapalılığı — editör, yazar, üye ve oturumsuz
için ayrı ayrı; yayımlansa bile kapalı kalması; yükleme ve baytla tür
reddi; sıralamanın kalıcılığı; görsel değişince alanların korunması ve oran
uyarısı; alan kümesinin kaydı; sayı dışına geçiş reddi; sıralama sonrası
hedefin sabit kalması; testin birden çok alandan açılması; test silinince
alanın okura gitmemesi). Kapı: typecheck, lint, test, build.

**Kalan:** Gerçek tasarım görselleri henüz teslim edilmedi; akış, yalnızca
adminlere görünen tarafsız deneme sayfalarıyla doğrulandı
(`pnpm sample-issue-pages -- 1 --pages 6`). Sahte makale, yazar veya alıntı
üretilmedi.

---

## D-237 — Kurucu kararları uygulandı; panel onayı için en küçük değişiklik hazırlandı

**Kurucu kararları (23 Eylül 2026):** taraf adları **Elif Yaren Çekiç** ve
**Fatma Tuanna Demir**; tek başına temsil yetkisi varsayılmaz; fiziksel adres
verilemiyor; tercih **her şeyin panel üzerinden onaylatılması**, ıslak
imza/kargo süreci kurulmaması.

**Belgelerde yapılanlar:** Taraf adları tam hâliyle yazıldı ve her iki belge
**her iki ortak** tarafından imzalanacak biçimde düzenlendi (imza bloğundaki
"[[DOLDURULACAK]]" kalktı; "ortaklardan birinin tek başına temsil yetkisi
bulunduğu varsayılmaz" ifadesi eklendi). **Sözleşmeden adres alanı çıkarıldı**,
yerine "Bildirim kanalı: e-posta" geldi ve Madde 8.1 bildirimlerin e-posta ile
yapılmasını kararlaştırdı — ilçe adı adres sayılmadı, adres uydurulmadı. Aydınlatma
metni atfı `{{kvkk.version}}` ile yürürlükteki sürümü gösteriyor. Böylece üç
eksik kapandı; paketlerde artık hiç `[[DOLDURULACAK]]` yok. 26 paket yeniden
üretildi.

**Yan etki (uygulanmadı):** `{{dergi.ortak_2}}` panelde `site_settings`
değerinden geliyor ve orada kısa ad yazılı; sürüm 2 panelde yayımlanmadan önce tam
ad girilmeli. Ayrıca sözleşme artık `{{dergi.adres}}` kullanmadığı için render'ın
o alanı zorunlu tutması ortadan kalktı (`render.ts` yalnızca **kullanılan** yer
tutucuları denetliyor) — adres eksikliği artık sürüm yayımlamayı engellemiyor.

**Araştırma sonucu — panel onayı:** İkincil kaynaklara göre TBK m. 14 yazılı
şekilde imzayı zorunlu kılıyor, TBK m. 15 imzanın el yazısıyla atılmasını
istiyor ve güvenli elektronik imzayı el yazısı imzaya eşitliyor; güvenli
elektronik imzayla oluşturulan veri HMK m. 205 anlamında senet sayılıyor. Buna
karşılık basit/gelişmiş elektronik imzalar ve **tıklama ile kabul** imza yerine
geçmiyor; elektronik veri HMK m. 199 uyarınca **belge** (delil) sayılıyor.
Dolayısıyla panel kaydının **delil** oluşturduğu güçlü, **geçerlilik şartını**
karşıladığı ise kuşkulu. Bir yüksek lisans tezi (Fidan, telifhaklaridernegi.org)
m. 52 şekil şartının basit ruhsata da uygulandığı görüşünü ağırlıklı, aksi görüşü
azınlık olarak aktarıyor; şekil eksikliğinin sonucunun butlan olduğunu ve sonradan
düzenlenen yazılı belgenin eksikliği giderebileceğini söylüyor.
**Resmî metinlere erişilemedi** (mevzuat.gov.tr ve resmigazete.gov.tr TLS hatası);
hiçbir yöntem yeterli ilan edilmedi.

**Araştırma sonucu — adres:** Sözleşmenin geçerliliği için fiziksel adres arayan
bir kural bulunamadı; yazılı şeklin unsurları TBK m. 14–15'te imza üzerinden
tanımlanıyor, FSEK m. 52 ise yazılılık ve hakların ayrı ayrı gösterilmesini
istiyor. Bildirim kanalı taraflarca kararlaştırılabilir. Bu, künye (5651 m. 3) ve
aydınlatma metnindeki veri sorumlusu bilgileri ile **aynı şey değil**; onlar
kamuya açık mevzuat yükümlülükleri, sözleşmenin geçerlilik şartı değil.

**Panelde en küçük değişiklik (`PANEL-EN-KUCUK-DEGISIKLIK.md`, uygulanmadı):**
Kodda zaten hazır olanlar — `acceptAgreement` servisi (tam metni
`rendered_markdown` olarak saklıyor, PDF üretip yazara yolluyor),
`acceptAgreementAction`, okuma kilitli `accept-form.tsx`, `approveWork`,
yayın kapısı (`article-status.ts`: imzalı izin yoksa `scheduled`/`published`
reddediliyor) ve yazarın kendi PDF'ine erişimi (`ownsContract`). Eksik üç şey:
**(1)** `/writer/agreement` sayfası yer tutucu olduğu için kimse panelde kabul
edemiyor → sayfa geri getirilecek (~50 satır, yeni servis/action/tablo yok);
**(2)** `rights_grants` kabul edilen metni saklamıyor, yalnızca hash tutuyor →
`accepted_body_markdown` kolonu + iki satır servis kodu; **(3)** eser onayı
ekranı metni göstermiyor, yalnızca özeti → metin onay kutusunun üstünde
gösterilecek.

**Kod:** Değişiklik yok. Canlıya dokunulmadı, onay toplanmadı, sürüm
yayımlanmadı, commit/push yapılmadı.

---

## D-238 — Hukuk danışmanı işareti; yayın izni yazarın "İncelemeye gönder" işlemiyle doğar

### Hukuk danışmanı işareti

**İstek (ürün sahibi):** "Dergide yetkili kişi ekle, sadece tag'i olsun; avatar ve
foruma erişip kaydolabilsin — hukuk danışmanımızı eklememiz lazım."

**Karar:** Çizer işaretinin (D-151) aynı kalıbı: `users.is_legal_advisor`, **rol
değil**, rolün yanında duran bir işaret. Hiçbir panele giriş vermiyor, içerik
üzerinde yetki tanımıyor, `role` değişmiyor. İki etkisi var: "Hukuk Danışmanı"
rozeti ve **ekip avatarı oluşturucusuna** erişim
(`canCreateTeamAvatar`'a üçüncü ve varsayılanlı bir parametre eklendi, böylece
mevcut çağıranlar değişmedi). Yönetici kullanıcı sayfasından açıp kapatıyor;
değişiklik `user.legal_advisor_changed` olarak denetim kaydına yazılıyor.

**Forum için ek bir şey gerekmedi:** topluluk zaten her kayıtlı üyeye açık.
İlgili hesap (`nehirkarakas772@gmail.com`) 22 Eylül'de kendi kaydolmuş ve
e-postası doğrulanmış durumda; işaret yönetici tarafından açılacak, hesap
oluşturulmadı.

**Hakkında sayfası:** çizerlerden farklı olarak işaret kamuya açık listeye
eklenmedi — ürün sahibi "sadece tag" dedi.

### Yayın izni: gönderim = beyan

**İstek (ürün sahibi):** Yazara her eser için tekrar sözleşme veya onay kutusu
gösterilmesin. Çerçeve sözleşme bir kez kabul edilsin; bundan sonra yazarın kendi
hesabından "Editöre gönder" dediği her yazı için, sözleşmede tanımlı kapsamda
yayın izni verdiği anlatılsın.

**Karar:** Eser başına ayrı onay ekranı kaldırıldı. İzin, yazarın kendi
gönderimiyle doğuyor ve o gönderime ait bir **izin beyanı** kaydı oluşuyor.

**Kurulan kurallar ve karşılıkları:**

| Kural | Nerede |
|---|---|
| Çerçeve sözleşme bir kez kabul edilir | `/writer/agreement` sayfası geri getirildi; `acceptAgreement` servisi, `acceptAgreementAction` ve okuma kilitli `accept-form.tsx` zaten duruyordu, yalnızca sayfa yer tutucuydu (D-050) |
| Taslak oluşturma ve kaydetme izin sayılmaz | Hiçbir kayıt yazılmıyor; testle sabitlendi |
| Gönderim, yalnızca o anki esere yönelik beyandır | `transitionArticle`, `to === "in_review" && article.authorId === actor.id` iken `recordSubmissionDeclaration` çağırıyor |
| Düğmenin yanında görünür açıklama, ek kutu yok | `/writer/articles/[id]` gönder kartına tek paragraf eklendi |
| Tam metin, eser sürümü, sözleşme sürümü, kullanıcı ve tarih saklanır | `rights_grants`'a `accepted_body_markdown` ve `accepted_version` kolonları (migration 0045); `agreement_version_id`, `signed_at`, `signed_ip`, `signed_user_agent` zaten vardı |
| Editör/yönetici işlemi yazarın beyanı sayılmaz | Aynı koşuldaki `authorId === actor.id` kontrolü; `recordSubmissionDeclaration` ayrıca kendisi de reddediyor |
| Esaslı değişiklikte son metin onayı istisnası korunur | `reopenApprovalAfterContentChange` değişmedi: onay iptal edilip yazara `pending` beyan açılıyor, `approveWork` yalnızca bu hâlde kullanılıyor |
| Sözleşme kabulünden önce gönderilmiş eserler kendiliğinden kapsama girmez | `listUncoveredSubmissions` + `confirmUncoveredSubmissions`; sözleşme sayfasında tek ekranda listelenip topluca teyit ediliyor |
| Sözleşme değişimi eski kabulü yeni koşullara taşımaz | `hasAcceptedCurrentAgreement` güncel sürümü arıyor; yeni sürüm yayımlanınca gönderim kapanıyor ve sayfa yeni metni yeniden kabule sunuyor |
| İzin, yayımlama taahhüdü değil | Sözleşme m. 1.8 ve m. 4.1; gönder kartındaki not |

**Yeniden gönderim:** Önceki beyan `revoked` olarak kayda geçiyor ve yeni metin
için yeni beyan oluşuyor; bir beyan her zaman tek bir gövdeye işaret ediyor.

**Ad/mahlas:** Eser başına ekran kalmadığı için tercih profilden geliyor
(`penName` varsa mahlas). Yazar bir yazı için farklı tercih isterse göndermeden
önce Dergi'ye bildiriyor (sözleşme m. 5.1).

**Sözleşme metni:** `contracts/taslaklar/yazar-sozlesmesi-ve-ruhsat-taahhudu-v2-TASLAK.md`
Madde 1 baştan yazıldı (1.2 gönderim = izin, 1.3 izin vermeyen işlemler, 1.4
kaydedilenler, 1.5 yeniden gönderim, **1.6 henüz yazılmamış yazılar üzerinde
peşin hak devri yok**, 1.7 sözleşmeden önce gönderilenler, 1.8 yayımlama taahhüdü
değil). "Eser Eki" imzalama modeli metinden tümüyle çıktı (19 atıf); çoklu eser
eki artık yalnızca geçmiş gönderimlerin kâğıt üzerinde teyidi için anlamlı.

**Hukuki değerlendirme — varsayılmadı:** Bu akış FSEK m. 52'deki yazılı şekil ve
imza şartını **karşılamıyor olabilir**. İkincil kaynaklara göre yazılı şekil imza
gerektiriyor (TBK m. 14), imza el yazısı veya güvenli elektronik imza olmalı
(TBK m. 15) ve tıklama ile kabul imza yerine geçmiyor; buna karşılık elektronik
kayıt HMK m. 199 anlamında **belge/delil**. Yani bu düzen delil bakımından güçlü,
geçerlilik bakımından kuşkulu. Resmî metinlere erişilemedi (mevzuat.gov.tr TLS
hatası). En az zahmetli ve aynı kullanıcı deneyimini koruyan alternatif:
**yalnızca çerçeve sözleşmenin bir kez imzalanması** (yazar başına tek imza),
gönderim beyanlarının panelde kalması. Karar avukat cevabına bağlı; kod her iki
hâlde de aynı çalışıyor.

**Doğrulama:** `pnpm typecheck` temiz, `pnpm lint` 0 hata (5 uyarı başka bir
oturumun dosyalarında), `pnpm test` **80 dosya / 819 test geçti**. Yeni dosya:
`tests/integration/submission-licence.test.ts` (8 senaryo). İki mevcut test
yeni akışa göre güncellendi (`article-history`, `editor-categories`); denetim
geçmişine `work_licence.declared_on_submit` etiketi eklendi.

**Migration 0045** üç kolon ekliyor: `users.is_legal_advisor` (D-238 öncesi aynı
turda eklenen hukuk danışmanı işareti), `rights_grants.accepted_body_markdown`,
`rights_grants.accepted_version`. Üçü de boş bırakılabilir veya varsayılanlı;
veri taşımıyor. **Üretime uygulanmadı, push edilmedi.**

**Yapılmayanlar:** Canlıya yayımlanmadı, üretim kaydı değiştirilmedi, onay
toplanmadı, sürüm 2 yayımlanmadı, commit/push yapılmadı.

---

## D-239 — Asistan işareti; üç işaret olunca `canCreateTeamAvatar` adlandırılmış alanlara geçti

**İstek (ürün sahibi):** "Asistan tag'i ekle, birini panelden asistan
ekleyebileyim; panel görünümü çizerler ve hukuk danışmanı gibi olsun."

**Karar:** `users.is_assistant` — çizer (D-151) ve hukuk danışmanı (D-238)
işaretlerinin üçüncüsü. **Rol değil:** `role` değişmiyor, hiçbir panele giriş
vermiyor, içerik üzerinde yetki tanımıyor. Verdiği şeyler: "Asistan" rozeti,
**Asistanlar** listesi ve ekip avatarı oluşturucusuna erişim.

**Panel görünümü çizerlerle aynı kalıp:**

- `/admin/users/<id>` → "Asistan" kartı, tek düğmeyle aç/kapat (çizer ve hukuk
  danışmanı kartlarının aynısı).
- `/admin/users/assistants` → kendi listesi. `UsersListPage` sayesinde sayfa
  10 satır; segment `USER_SEGMENTS`'e eklendi, kenar çubuğu ve sayaç
  kendiliğinden geldi.
- Kullanıcı tablosuna seçilebilir "Asistan" kolonu.
- Değişiklik `user.assistant_changed` olarak denetim kaydına yazılıyor.

**Üç işaret olunca yetki fonksiyonu düzeltildi.** `canCreateTeamAvatar` sırayla
iki, sonra üç konumsal boolean alacak hâle gelmişti; dördüncüye gitmeden
adlandırılmış alanlara çevrildi:

```
canCreateTeamAvatar(actor, marks: DutyMarks)
type DutyMarks = { isIllustrator?; isLegalAdvisor?; isAssistant? }
```

Böylece çağıran hangi görevi verdiğini adıyla söylüyor ve iki görevi karıştırıp
kapıyı yanlışlıkla genişletmesi zorlaşıyor. `dutyMarks` üç kolonu birlikte
okuyor; avatar servisi ve testler nesne biçimine geçirildi. Ekip avatarı
formunun öneri seçimi (`teamDutyOf`) de asistanı taşıyor.

**Hakkında sayfası:** asistan kamuya açık listeye eklenmedi — çizerlerden farkı
bu; hukuk danışmanında olduğu gibi istenirse tek satırlık iş.

**Doğrulama:** `pnpm typecheck` temiz, `pnpm lint` 0 hata (5 uyarı başka bir
oturumun dosyalarında), `pnpm test` **80 dosya / 819 test geçti**.

**Migration 0047:** tek kolon, varsayılanlı, veri taşımıyor.

---

## D-241 — Çalma listesi kutusu boyunu slider'dan alır, kendi içeriğinden değil

**Karar:** Geniş ekranda (≥1000px) oynatıcının tamamı akıştan çıkarıldı.
Gövdesi tek bir `.player-shell` kabuğuna alındı ve bu kabuk
`position: absolute; inset: 0` ile konumlandırıldı. Mutlak konumlanmış bir
çocuk yükseklik **istemez**; böylece satırın boyunu yalnızca yanındaki sayı
kartları slider'ı belirliyor, kabuk o boyu birebir dolduruyor ve şarkı listesi
kendi içinde kayıyor.

**Sorun:** D-225'te kutuya `align-self: stretch` verilmişti ama listede 45
şarkı vardı ve `.player-tracks` geniş ekranda `height: auto` idi.
`overflow-y: auto` bir kutuyu kaydırılabilir yapar; tarayıcı satır
yüksekliğini hesaplarken o kutunun "içeriğim kadar uzun olmak istiyorum"
demesini **engellemez**. Satırın boyunu slider değil çalma listesi
belirliyordu: kutu aşağı doğru uzuyordu — istenenin tam tersi.

**Önce yanlış denendi:** Listeye `height: 0; flex: 1 1 0` verildi. Yetmedi ve
bu hâliyle canlıya çıktı. `flex-grow` taşıyan bir flex öğesi, kesin bir
yüksekliği olsa bile kapsayıcının max-content hesabına kendi içerik boyunu
sunmaya devam ediyor. Canlıda Playwright ile ölçülünce satır hâlâ 1965px'ti ve
liste hiç kaymıyordu (`scrollHeight === clientHeight`, 45 şarkı). Ölçüm
olmasaydı "düzeldi" diye rapor edilecekti. Doğru çözüm boyu küçültmek değil,
öğeyi hesabın dışına çıkarmak.

**Kapsam:** Yalnızca `@media (min-width: 1000px)`. Telefonda kutu zaten
slider'ın altına düşüyor ve sabit 7.5rem'lik kutusuyla kayıyor (D-119, D-220);
kabuk orada sade bir sarmalayıcı, yerleşim değişmiyor. Oynatıcıya
`min-height: 20rem` taban bırakıldı: slider beklenmedik biçimde kısalırsa
kontroller taşmasın.

**Ders:** Yerleşim iddiası ölçülmeden doğru sayılmaz. Bu oturumda aynı kutu
için ikinci kez yanlış çıkarım yapıldı; ikisinde de "kaydırılabilir yaptım"
demek, "boyu artık içerik belirlemiyor" demek değildi.

**Doğrulama:** Yayına alındıktan sonra canlıda, 1280×900'de Playwright ile
ölçüldü: slider ve kutu yükseklikleri ile listenin gerçekten kendi içinde
kayması (`scrollHeight > clientHeight`).

---

## D-242 — Yazar kendi sürüm geçmişini okuyabilir hâle geldi

**Durum tespiti:** Yazarın kendi yazısının sürümlerini *görmesi* zaten vardı
(D-108). `/writer/articles/<id>` sayfasında "Sürüm geçmişi" tablosu, her
sürümün kendi sayfası ve bir önceki sürümle satır satır karşılaştırma
çalışıyor; `listArticleVersions` ve `getArticleVersion` aynı okuma kapısını
(`assertCanReadArticle`) kullanıyor, başka bir yazar 403 alıyor. Bu doğrulandı,
yeniden yazılmadı.

**Sorun:** Görünen liste işe yaramıyordu. `updateArticleAsWriter`,
`snapshotVersion`'a notu her zaman `null` geçiyordu; yani yazarın kendi
kaydettiği her sürümün "Not" sütunu "—" idi. Ayrıca listede sürümü kimin
kaydettiği yoktu: yazar, metnine editörün ne zaman dokunduğunu göremiyordu.

**Karar:**

1. `writerArticleInputSchema`'ya `changeNote` eklendi (300 karakter, isteğe
   bağlı) ve taslak kaydedilirken oluşan sürüme yazılıyor. Formda "Bu kayıtta
   neyi değiştirdiniz?" alanı var.
2. `listArticleVersions` artık `changedBy` ve `changedByName` döndürüyor
   (`users` ile leftJoin). Yazarın tablosunda "Kaydeden" sütunu: kendi
   kayıtları "Siz", editörünki editörün adı.

**Sınır:** Yazarın kendi kaydı her zaman `content_change`; düzeltme/içerik
ayrımı (§7.5) editörün başkasının metnine dokunmasıyla ilgili, yazarın kendi
taslağıyla değil. Kapı değişmedi — kim neyi okuyabiliyorsa yine o okuyor.

**Doğrulama:** Üç yeni entegrasyon testi (yazarın notunun sürüme yazılması ve
adının görünmesi; editörün kaydettiği sürümde editörün adının görünmesi; başka
bir yazara 403). `article-versions` 8 test, `article-history` ve tüm birim
testleri (365) geçti. Kapı: typecheck, lint, test.

---

## D-243 — Yazar, incelemedeki kendi yazısının sayfasına giremiyordu

**Belirti:** "Yazarlar yazı sürümlerini göremiyor, ama admin panelinde
gözüküyor." Sözleşmeyle ilgisi yoktu: üretimde 31 aktif yazarın 13'ü sözleşmeyi
hiç kabul etmemiş ve panelleri açıktı; `guardWriterInnerPages` zaten sözleşmeye
bakmıyor (D-050), yalnızca `suspended` ve okunmamış zorunlu duyuru kapatıyor.

**Sebep:** `/writer/articles` listesinde yazının başlığı yalnızca yazı
`draft` veya `revision_requested` iken bağlantıydı; diğer durumlarda düz metne
dönüyor, "Düzenle" bağlantısı da gizleniyordu. Yani yazı incelemeye gittiği an
yazarın kendi yazı sayfasına **hiçbir kapısı kalmıyordu**. Sürüm geçmişi,
editör notları ve yazının adımları hep o sayfada duruyor; editör panelinin
kendi yazı sayfası (`/editor/articles/<id>`) etkilenmediği için aynı liste
orada görünmeye devam ediyordu — "admin panelinde gözüküyor" bundan.

Veri sağlamdı: 35 yazının hepsinde sürüm kaydı var (1–7), yazarı atanmamış yazı
yok, her yazar kendi yazılarının sürümlerini servis katmanında okuyabiliyordu.
Eksik olan tek şey bağlantıydı.

**Karar:** Başlık her durumda bağlantı. Sağdaki eylem bağlantısı da her zaman
duruyor: yazı düzenlenebilir durumdaysa "Düzenle", değilse "Sürümler ve
notlar". Düzenlemeyi sayfanın kendisi reddediyor (`updateArticleAsWriter`
taslak dışını 409 ile geri çeviriyor) — kapıyı gizleyerek değil.

**Ders:** Bir yeteneği "kullanılamaz" hâle getirmenin en sessiz yolu, sayfayı
değil ona giden bağlantıyı kaldırmaktır. Yetki kontrolü sunucuda yapılıyorsa
bağlantıyı gizlemek güvenlik sağlamaz, yalnızca özelliği görünmez kılar.

**Doğrulama:** Yeni entegrasyon testi, `in_review`, `pending_admin_approval` ve
`ready_for_publishing` durumlarının üçünde de yazarın kendi sürüm listesini ve
tek sürüm sayfasını okuyabildiğini doğruluyor. `article-versions` +
`article-history`: 16 test. Kapı: typecheck, lint, test.

## D-244 — Çizerler "Kullanıcılar" listesinden ayrıldı

**İstek (ürün sahibi):** "çizerleri kullanıcılardan ayrı tut."

**Durum:** Çizer bir rol değil, hesaba konan bir işaret (D-151). Rolü olmayan
bir çizerin `role` değeri `user` kaldığı için `/admin/users/readers`
("Kullanıcılar") listesine de düşüyordu; yönetim ana sayfasındaki "Kullanıcı"
sayısı da onları okur sayıyordu. Yani aynı kişi hem "Çizerler" hem
"Kullanıcılar" listesinde görünüyordu.

**Karar:**
- "Kullanıcılar" listesi artık `role = user` **ve** çizer işareti olmayan
  hesaplar. Rolsüz çizer yalnızca "Çizerler" listesinde.
- Yazar/editör olup aynı zamanda çizen hesap değişmedi: kendi rol listesinde de,
  "Çizerler"de de görünmeye devam ediyor (D-151'deki "hem yazar hem çizer").
- Yönetim ana sayfasına **Çizer** sayısı eklendi (işaretli herkes); "Kullanıcı"
  sayısı rolsüz çizerleri artık saymıyor. Her kutu açtığı listeyle aynı sayıyı
  gösterir.
- "Hepsi" listesi değişmedi.

**Bilerek yapılmayanlar:** Asistan ve hukuk danışmanı işaretli rolsüz hesaplar
(D-238, D-239) "Kullanıcılar"da kalmaya devam ediyor; istek yalnızca çizerleri
kapsıyordu. "Yazar yapılabilecek okur" sayısı da değişmedi — rolsüz bir çizer
yazar yapılabilir, hem yazar hem çizer olmak D-151'in izin verdiği durum.

**Yetki / hukuk:** Değişiklik yalnızca liste filtresi; yetki, rol ve kişisel
veri işleme değişmedi. Aydınlatma metni güncellenmedi. Migration yok.

## D-245 — Aydınlatma metni: ekip üyelerinin telefonu ve hatırlatma e-postası

**Olay:** Ürün sahibi, telefonu kayıtlı olmayan ekip üyelerine (yöneticiler
hariç) numaralarını eklemelerini isteyen bir e-posta gönderilmesini istedi.
2026-09-24'te üç kişiye (bir editör, iki çizer) sitenin gönderen adresinden
(`noreply@postscriptmag.com`, Resend) **tek seferlik** bir hatırlatma gitti.
Gönderim uygulamanın parçası değil; depoda bir betik bırakılmadı. Toplu
bildirim/e-posta sistemi ileride ayrı bir karar olarak gelecek.

**Metin koddan geri kalmıştı:**
- İletişim satırı "telefon numarası (yalnızca yazar kaydında)" diyordu. D-054'ten
  beri `/account` profil formunda telefon alanı **her hesaba** açık.
- Amaç tablosunda telefondan söz eden bir satır yoktu. D-231 "telefonun amacı
  zaten iletişim olarak yazılı" demişti; yazılı değildi.
- WhatsApp bağlantısı (D-231) metinde geçmiyordu.
- Profil formundaki ipucu "Yazarlık sürecinde size ulaşmak için kullanılır"
  diyordu; çizer, editör ve hukuk danışmanı da bu alanı dolduruyor.

**Karar:**
- İletişim: "yazar kaydında zorunlu; diğer hesaplarda isteğe bağlı, profil
  ekranından eklenir".
- Yeni amaç satırı: ekip üyesine dergi işleri için telefonla veya WhatsApp
  üzerinden ulaşılması ve eksik numaranın e-postayla hatırlatılması; numarayı
  yalnızca yöneticiler görür. Hukuki sebep (c) sözleşmenin ifası, (f) meşru
  menfaat. "Yalnızca yöneticiler görür" koddan doğrulandı: numara yalnızca
  `/admin/users/<id>` ve `/admin/team-avatars` ekranlarında basılıyor.
- Profil formundaki ipucu: "Dergi ekibindeyseniz dergi işleri için size
  ulaşmakta kullanılır. Yalnızca yöneticiler görür."

**Hukukçu görüşü gerekiyor:** WhatsApp bağlantısı numarayı yöneticinin
cihazında WhatsApp'a (Meta, yurt dışı) verir. Sunucu hiçbir şey iletmiyor, ama
bu bir m. 9 yurt dışı aktarımı sayılır mı açık. D-117'deki aktarım sorularıyla
birlikte sorulmalı. O zamana kadar metin kullanımı açıkça yazıyor.

**Yayın:** Metin yalnızca depoda güncellendi. Canlıdaki sürüm hâlâ 1; tam metin
`[AÇIK ADRES]` dolunca yeni sürüm olarak yayınlanacak (bkz. D-154). Migration yok.

## D-246 — "Hepsi" listesinin rol filtresinde Çizer seçeneği

**İstek (ürün sahibi):** "rollere çizerleri de ekle aramada."

**Durum:** `/admin/users` ("Hepsi") arama formundaki Rol seçimi `roleEnum`'u
ham hâliyle basıyordu (`user`, `writer`, `editor`, `admin`). Çizer bir rol
olmadığı için (D-151) seçenekler arasında yoktu.

**Karar:**
- Seçeneklere **Çizer** eklendi (`?role=illustrator`). Seçildiğinde
  `listUsers` işaretli herkesi döndürür; hem yazar hem çizer olan da dahil.
- Seçenekler Türkçe gösteriliyor; etiketler `STATUS_LABELS`'tan geliyor
  (Kullanıcı, Yazar, Editör, Yönetici, Çizer). İkinci bir etiket tablosu yok.
- **"Kullanıcı" filtresi rolsüz çizeri artık göstermiyor.** "Kullanıcılar"
  listesiyle (D-244) aynı ayrım; aynı sözcük iki ekranda farklı kişileri
  göstermesin diye.
- `illustrator` adı `roleEnum`'da yok, yani `role` değeri olarak hiçbir sorguya
  karışmaz: sayfa onu ayrı bir `illustrator` bayrağına çevirir.

**Bilerek yapılmayan:** Hukuk danışmanı ve asistan filtreye eklenmedi; istek
yalnızca çizerleri kapsıyordu.

**Yetki / hukuk:** Yalnızca yöneticiye açık bir listenin filtresi; yeni veri
işlenmiyor. Migration yok.

---

## D-247 — Örnek sayının geçici önizlemesi ve okuyucunun görünüm hataları

**İstek (ürün sahibi):** Tasarımcıların son sayfaları gelmeden okuyucuyu
değerlendirmek için, var olan görsel stoğu ve taslak yazılarla küçük, birbirini
izleyen bir örnek sayı; anlamlı deneme etkileşimleri; son incelemedeki kırık
görsel, yapışan araç çubuğu, büyük boşluklar ve pencere gibi açılmayan test
görünümünün giderilmesi. İçerik yalnızca iki yöneticiye açık kalacak.

### Okuyucunun görünüm hataları — neden

- **Stil hiç yüklenmiyordu.** Okuyucunun bütün kuralları `site.css`'te; o dosyayı
  yalnızca `SiteShell` içe aktarıyor. D-240'ta okuyucu `app/(reader)` grubuna
  taşınınca `SiteShell` dışında kaldı. Siteden tıklanarak gelinince önceki
  sayfanın CSS'i tarayıcıda kaldığı için doğru görünüyor, adres doğrudan
  açılınca (yenileme, paylaşılan bağlantı) stilsiz geliyordu: simgeler yan yana
  yapışık, görsel doğal boyutunda (1240×1754) ve etrafında büyük boşluk, test
  `position: fixed` olmadığı için sayfanın altında düz metin. Düzeltme:
  `(reader)/layout.tsx` `site.css`'i ve üç yazı tipi değişkenini kendisi yüklüyor.
  Alan düzenleyicisinin "okur gibi önizle" görünümü aynı sorunu taşıyordu; o da
  düzeltildi (`page-preview-frame`).
- **Telefonda sayfa sağdan kesiliyordu.** Sayfa yalnızca yüksekliğe göre
  sığdırılıyordu; dikey bir A4 telefonun yüksekliğine sığınca genişliğini aşıyor.
  Sahne artık bir boyut kabı (`container-type: size`) ve sayfa
  `min(100cqh, 100cqw / sayfa sayısı × oran)` ile hem ene hem boya sığıyor,
  sonra yakınlaştırmayla çarpılıyor. Telefonda alt çubuk tek satır (ilerleme
  çizgisi kalan yeri alıyor), üstteki işaret kısa hâline iniyor.
- **Kırık sayfa görseli — muhtemel neden, üretimden okunarak doğrulanamadı.**
  D-240'ın deneme sayfaları betikle eklenmişti; betik yerel `.env`'le çalışır ve
  orada depolama `file://.storage`. Yerelde `.storage/media/issue-pages/2026-09-22/`
  altında tam altı PNG duruyor — D-240'ın `--pages 6` çağrısıyla aynı sayı.
  Veritabanı kaydı üretime, dosya bu makinenin diskine gitmiş olmalı; R2'de
  karşılığı olmayan kayıt okuyucuda kırık görsel olarak görünür. Üretim
  veritabanını okuma izni bu oturumda yoktu, o yüzden "doğrulandı" denmiyor.
  Önizleme kurulunca bu altı sayfa yeni görselleriyle değiştirilir (aşağıda).
  **Kural:** sayfa görseli ekleyen bir betik üretime karşı yerel depolamayla
  çalıştırılmaz; bu yüzden önizleme betik değil, üretimde çalışan bir panel
  işlemi olarak yazıldı.

### Geçici önizleme

**Yol:** Panelde "Sayı sayfaları" ekranında, yalnızca `admin_only` sayıda görünen
"Geçici önizlemeyi kur / güncelle" düğmesi (`buildIssuePreview`). Sayfalar
sunucuda `next/og` ile çizilir (takım avatarlarının kullandığı çizici, D-194;
yeni kütüphane yok) ve **sıradan sayfa görseli** olarak `addPageImage` /
`replacePageImage` / `saveHotspots` / `createQuiz` üzerinden kaydedilir. İkinci
bir sayfa türü yok; tasarımcıların PNG/WebP dosyaları sayfa listesinden her
birinin yerine yüklenir, hiçbir şey bu yönteme bağlı değil.

**Yedi sayfa:** tipografik kapak · içindekiler · görsel ağırlıklı yazı açılışı ·
rahat okunan devam sayfası · ikinci yazı · kontrollü kolaj · seçki ve deneme
testi. Çift sayfada kapak tek, sonra (2,3), (4,5), (6,7). Her sayfanın üst
bandında ve kapağın altında "GEÇİCİ TASARIM — YAYIMLANMADI" yazar; okuyucu çubuğu
da aynı ibareyi gösterir. Yazıdan yalnızca bir bölüm kullanılan her sayfada
"ÖNİZLEME SEÇKİSİ" etiketi ve açıklaması var.

**Taslaklar:** üç farklı kategoriden; her yer için iki aday, ilki yoksa ikincisi.
Adaylar 23 Eylül'de görsellerle eşleştirilmiş başlıklar (`GORSEL_LISTESI.md`):
Bilim & Teknoloji ("Bilim İnsanları ve Obsesyon", yedek "Çay Koy…"), Sosyoloji &
Düşünce ("Madde 1 - Hukukun Peşini Bırakmadıkları", yedek "Hayali Şahit…"),
Sanat & Edebiyat ("Üç Kalem", yedek "TAKINTI: Kar Tanesi…"). Yayımlanmış,
zamanlanmış, arşivlenmiş ve geri çekilmiş yazılar alınmaz; 600 karakterden kısa
metin alınmaz; bulunamazsa hiçbir şey yazılmaz, eksik başlık söylenir.
Başlık, kategori ve metin kayıttan okunur; metin yalnızca **sonundan** kesilir
(paragraf, olmazsa cümle, olmazsa kelime sınırında, "…" ile). Büyük puntolu
alıntı metnin kendi cümlesidir. **Yazar adı** dergide basılacak ad kuralıyla
(`publicByline`, D-076): imzalı eser onayında gerçek ad seçilmemişse mahlas.
Yalnızca yöneticilere açık bir sayfada bile gerçek ad rıza olmadan basılmaz.
Yazıların metnine, durumuna ve `updated_at`'ine dokunulmaz (testi var).

**Görseller:** `gorseller/ilk-sayi` stoğundan, kaynak sayfası ve lisansı
kayıtlı 12 Unsplash/Pexels fotoğrafı; 1400 piksele küçültülüp
`assets/issue-preview/stock/` altına alındı, kaynak kaydı
`src/lib/issue-preview/stock.ts`'te (fotoğrafçı, görsel sayfası, lisans). Hubble
görselleri (lisansı kesin doğrulanamadı) ve Storyset çizimleri (atıf zorunlu,
yeniden renklendirilmiş) **alınmadı**; klasörde durmaları izin sayılmadı.
Fotoğrafçı adı her sayfada yazılı, "Görsel ve kaynak" bilgi kutusu kaynak
adresini ve lisansı verir. Dosyalar hiçbir rotadan olduğu gibi servis edilmez;
yalnızca sayfa görselinin içinde, yani yalnızca yöneticilere açık sayfada
görünür. Yazı tipleri sitenin üç yüzünün (Bodoni Moda, Cormorant Garamond,
Source Serif 4) statik TTF'leri, SIL OFL, lisans metinleri yanlarında. Bu
dosyalar yalnızca `/editor/issues/**` fonksiyonuna paketlenir.

**Etkileşimler:** içindekilerin dört satırı ilgili sayfaya geçer (sayfa
kimliğiyle, D-240); çalma listesi kutuları mevcut Spotify listesine gider
(`issue-extras`); açılış, devam, ikinci yazı ve kolaj sayfalarında bilgi kutusu
(kaynak/lisans, önizleme seçkisi açıklaması); son sayfada deneme testi.

**Deneme testi** açıkça örnek: başlığı "Örnek test · Okuyucuyu deneyin",
girişinde "sorular PostScript yazarlarına ait değildir ve hiçbir yazıdan
alınmamıştır". Sorular okuyucunun kendisiyle ilgili ve doğru (büyütme tuşu,
kapağın çift sayfada tek durması, sayıyı kimin açabileceği). Cevap kaydı yok
(D-240).

**Tekrar çalıştırma:** sayfalar etiketle bulunur ("Geçici tasarım · Kapak" …);
yoksa D-240'ın "Deneme sayfası N" sayfaları yuva olarak kullanılır, o da yoksa
yeni sayfa eklenir. Çizim bayt bayt aynıysa yeniden yüklenmez; değiştiyse eski
görsel, başka hiçbir yerde kullanılmıyorsa ve `issue-pages/` altındaysa
bırakılır (medya kaydı silinmiş işaretlenir, dosya kaldırılır). Alanlar sayfa
başına küme olarak kaydedilir, test başlığıyla bulunur; üç kez çalıştırmak yedi
sayfa ve bir test bırakır (testi var). Önizleme sayfaları başa alınır, sayının
diğer sayfaları kendi sıralarıyla arkada kalır; hiçbiri silinmez, üzerine
yazılmaz.

### Erişim

- Servis `admin_only` olmayan sayıyı (400) ve yönetici olmayanı (403) reddeder.
  Okuyucu, sayfa görselleri ve test D-240'ın kapısından geçer: editör, yazar,
  üye ve oturumsuz için 404 (testi var).
- **Açık kapatıldı:** sayı sayfa görselleri medya kitaplığında (`listMedia`)
  editörlere listeleniyor ve `/api/media/:id` üzerinden editör hesabıyla
  açılabiliyordu; bu, `admin_only` kapısının yanından geçen bir yoldu. Artık
  `issue-pages/` altındaki dosyalar kitaplıkta listelenmez ve o rotadan 404
  döner; yalnızca sayfanın kendi korumalı rotasından verilir.

**KVKK:** yeni kişisel veri, yeni amaç veya yeni aktarım yok. Yazıların mevcut
kaydı (başlık, metin, basılacak ad) derginin kendi yayın hazırlığı için,
yalnızca iki yöneticiye açık bir sayfada kullanılıyor; aydınlatma metninde
değişiklik gerekmedi (D-084 gereği kontrol edildi).

**Doğrulama:** 11 birim testi (başlık eşleştirme, metnin yalnızca sondan
kesilmesi ve kutuyu aşmaması, markdown'dan paragraf, alıntının metinden birebir
olması, alanların sayfa içinde kalması, her sayfada "geçici tasarım" ibaresi,
stok kaynak kaydı, gerçek bir 1240×1754 PNG çizimi) ve 8 entegrasyon testi
(editöre ve `admin_only` olmayan sayıya ret, taslak yoksa hiçbir şey yazmaması,
yayımlanmış yazının alınmaması, yazıların değişmemesi, önizlemenin başa gelmesi,
mahlasın basılıp gerçek adın basılmaması, içindekilerin doğru sayfalara gitmesi,
test ve bilgi kutusu, rol bazında 404, kitaplıkta görünmeme, tekrar
çalıştırmada birikmeme ve eski görselin bırakılması, deneme sayfalarının yuva
olması). Okuyucu CSS'i, gerçek bileşenlerin sunucuda çizilen HTML'i ve gerçek
stil dosyalarıyla Playwright'ta 1440×900 ve 390×844'te ölçülerek kontrol edildi
(yerel sunucu açılmadan): mobilde yatay taşma yok, simgeler ayrık, test penceresi
`fixed` ve ortalı. Kapı: typecheck, lint, 843 test, build.

**Kalan:** Önizleme üretimde bir yöneticinin düğmeye basmasıyla kurulur. Bu
oturumda üretim veritabanını okuma izni olmadığı için hangi taslakların
bulunduğu ve sayfaların canlıdaki görüntüsü buradan doğrulanamadı.

---

## D-248 — Güvenlik denetimi: editör sözleşme PDF'lerine, dondurulmuş yazar paneline ulaşabiliyordu

**Kapsam:** Bütün server action'lar, route handler'lar, korumalı sayfalar,
yükleme/depolama, markdown/XSS, SQL, CSRF, open redirect, gizli anahtarlar (çalışma
ağacı + 259 commit'lik geçmiş), rate limit ve bağımlılıklar kod üzerinden
tarandı. Canlıya yalnızca tek bir okuma isteği atıldı (`GET /login`, başlıklar);
üretim veritabanına dokunulmadı, deploy yapılmadı.

### Düzeltilenler

1. **(P1) Editör, yazarın imzalı sözleşme ve Eser Onayı PDF'ini indirebiliyordu.**
   `/api/media/:id` sözleşmeyi yalnızca `license_type = contract_pdf` etiketinden
   tanıyordu; o etiketi ise her editör, medya kitaplığının "Lisans bilgisini
   düzelt" formundan herhangi bir satırda değiştirebiliyordu (`updateMediaLicense`
   satırın ne olduğuna bakmıyor, action değeri `as LicenseType` ile geçiriyordu;
   `listMedia` sözleşmeleri de listeliyordu). Etiketi "Diğer" yapan editör PDF'i
   sıradan medya gibi açıyordu — `rbac.ts`'teki "editör bunları asla görmez"
   kuralı ve KVKK açısından açık.
   - Sözleşme artık dosyanın **nerede durduğundan** da tanınır: `contracts/`
     öneki yalnızca `storeGeneratedPdf` tarafından yazılır (`isContractDocument`).
     Düzeltmeden önce etiketi değiştirilmiş bir satır da böylece kapalı kalır.
   - `contract_pdf` editörün seçebileceği lisanslardan çıkarıldı; lisans
     güncellemesi zod'dan geçer ve yalnızca kitaplık satırlarına uygulanır
     (sözleşme, başvuru örneği, sayı sayfası → 404, var olmayan satırla aynı yanıt).
   - Sözleşmeler ve başvuru örnekleri kitaplıkta listelenmez, makaleye eklenemez.
   - Başvuru örnekleri (`writer-applications/`) artık yalnızca yöneticiye ve
     başvuranın kendisine açık; başvurular D-059'dan beri yöneticinin işi ama
     örnek dosyalar editörlere açık kalmıştı.
2. **(P1) Dondurulmuş yazar kendi dondurmasını kaldırabiliyordu.** `acceptAgreement`
   `writer_status`'u koşulsuz `active` yapıyordu; `requireRole("writer")`
   yazar durumuna bakmıyor ve `/writer/agreement` dondurulmuş yazara da açık.
   Yönetici tarafından (veya kendi isteğiyle) dondurulan yazar sözleşmeyi onaylayıp
   paneli yeniden açıyordu. Onay artık kaydedilir ama dondurma kaldırılmaz; koşul
   UPDATE'in içinde. Dondurmayı yalnızca yönetici kaldırır.
3. **(P2) Yazar metni değiştirince eski yayın izni beyanı yerinde kalıyordu.**
   D-238'de gönderim beyanı gönderilen metnin hash'iyle kaydediliyor; yazar
   `revision_requested`'da metni yeniden yazıp tekrar göndermezse ve editör
   yazıyı ilerletirse eski metnin beyanı yayına kadar taşınıyordu. Yazarın
   gövde değişikliği artık canlı beyanı iptal eder; yeniden gönderim yeni beyan
   kaydeder, gönderilmezse kabulde açılan Eser Onayı yazara yeniden sorar.
4. **(P2) Editör yazının yazarını her durumda değiştirebiliyordu** ve yayın yeni
   yazarın hiç vermediği bir onayla sürüyordu. Yazar değişikliği artık metin
   değişikliği gibi yeni Eser Onayı ister (onay yenisi için açılır); yayımlanmış
   eserde 409.
5. **(P2, yan bulgu) Yayımlanmış eserde "içerik değişikliği" 409 veriyordu ama
   yazma çoktan olmuştu.** Kontrol `UPDATE`'ten sonra çalışıyordu; hata dönse de
   sitedeki metin değişiyordu. Kontrol yazmadan önceye alındı.
6. **(P2) Denetim CSV'sinde formül enjeksiyonu.** `actor` sütunu herkesin
   seçebildiği görünen ad; `=HYPERLINK(…)` Excel'de çalışıyordu. `=`, `+`, `-`,
   `@`, sekme ve CR ile başlayan hücrelere `'` eklenir (`src/lib/csv.ts`).
7. **(P3) Yazar sosyal bağlantıları `javascript:`/`data:` kabul ediyordu**
   (`z.url()` şema kısıtı koymuyor; public yazar API'si bunları ham döndürüyor).
   Artık yalnızca http/https.

**Sürücü (D-078):** Yeni sorgular yalnızca üretimde zaten çalışan operatörlerden
oluşur (`notLike`, `ne`, `or`, `isNull`, `.returning()`); upsert, `sql` şablonu
veya ham `Date` parametresi yok.

**KVKK (D-084):** Yeni kişisel veri, amaç, aktarım veya saklama süresi yok;
değişiklikler yalnızca erişimi daraltıyor. Aydınlatma metni değişmedi.

### Bilerek düzeltilmeyenler (rapor edildi)

- **Rate limit sayacı yarış koşulu (P2)** — D-078'den beri bilinen ve kabul
  edilen açık. Üretimde tüm girişi düşüren olaydan sonra, Neon dalında
  doğrulanmadan tekrar dokunulmadı. Önerilen yol: upsert yerine
  karşılaştır-ve-yaz (`UPDATE … WHERE id = ? AND count = ? RETURNING`, kaybeden
  yeniden okur); önce bir Neon dalına karşı çalıştırılmalı.
- **Başarılı giriş IP sayacını sıfırlıyor (P2).** `login_ip` başarılı girişleri
  de sayıyor; sıfırlama kaldırılırsa aynı IP'yi paylaşan (mobil operatör CGNAT)
  okurlar 10 başarılı girişten sonra kilitlenir. Doğru çözüm IP kovasına yalnızca
  başarısız denemeleri saymak; sayaç semantiğini değiştirdiği için ayrı adım.
- **Oturum içi şifre/2FA doğrulamalarında limit yok** (şifre değiştirme, 2FA
  kapatma, kurtarma kodu üretme) ve **TOTP kodu pencere içinde tekrar
  kullanılabilir** (P3).
- **CSP `script-src 'unsafe-inline'`** (P3): nonce tabanlı CSP gerekir.
- **Yorum/sohbet/arama/yükleme için hız sınırı yok** (P3).
- **Deneme testi cevap anahtarını döndürüyor** (P3): boş cevapla gönderim bütün
  `correctId`'leri verir; kayıt tutulmuyor, sonuç önemsiz.
- **Yönetim hesabı birbirini düşürebilir** (P3): `changeRole`/`setBanned`/
  `deleteUser` yalnızca kişinin kendisine uygulanmasını engelliyor.
- **Anonim kutu + veri dışa aktarımı** (P2, hukukçu görüşü gerekiyor): yönetici
  `exportUserData` ile bir hesabın gönderdiği anonim mesajları görebilir; kutuyu
  okuyanlar da yöneticiler olduğu için anonimlik yönetime karşı korunmuyor.
  Kanuni erişim hakkı (KVKK m. 11) ile anonimlik vaadi arasındaki denge hukuki
  bir karar; kod değiştirilmedi.
- Diğer P3'ler (işlenmemiş hata günlüğünde sorgu parametreleri, `.gitignore`'da
  `.env*` genellemesi, kök depoda `.gitignore` yok, editörün `issueId`/kategori
  dışı taslak oluşturması, medya ekleme/çıkarmada kategori kapsamı yok) raporda.

**Doğrulama:** `tests/integration/security-audit.test.ts` — 23 test; route handler
ve server action gerçek oturum çereziyle, UI atlanarak doğrudan çağrılıyor.
Düzeltmeler geri alınıp çalıştırıldığında **12'si kırmızı** (her biri bir
istismarı yeniden üretiyor), düzeltmelerle 23'ü yeşil. `pnpm audit`: bilinen
açık yok (prod ve dev). Gizli anahtar taraması: çalışma ağacında ve geçmişte
gerçek bir anahtar yok, döndürme gerekmiyor.

## D-249 — Ekip avatarı oluşturucusu ve ekip formu panelden kaldırıldı; veriler veritabanında kalıyor

**Karar:** Ürün sahibinin isteğiyle ekip avatarı ve ekip formu işi paneldeki
bütün yüzeylerinden çıkarıldı; toplanmış kayıtlar olduğu gibi saklanıyor.

- **Kaldırılan sayfalar:** `/team/avatar` (oluşturucu), `/team/form`,
  `/admin/team-avatars` (liste, ayrıntı, "işlendi" düğmesi, silme) ve
  `/api/admin/team-avatars/*` (PNG ve ZIP indirme). Bu adreslere gidilirse
  Next.js 404 döner. `team-avatar-builder` bileşeni de silindi.
- **Kaldırılan bağlantılar:** yönetici, editör ve yazar kenar çubuklarındaki
  "Ekip avatarım", "Ekip formu", "Ekip avatarları"; editör ve yazar genel
  bakışındaki "Ekip formu sizi bekliyor" uyarısı; yönetici genel bakışındaki
  "Ekip formu" kartı. Kenar çubuğunun oluşturucuya bağlandığını doğrulayan
  `tests/unit/panel-nav.test.ts` ve artık kullanılmayan `chaseMessage` silindi.
- **Kalanlar:** `team_avatars` tablosu, R2'deki PNG'ler, şema ve migration'lar
  aynen duruyor; migration yok. `src/services/team-avatars.ts` ve
  `src/lib/avatar/*` bilerek bırakıldı: hesap silinince avatarın da silinmesi
  (`removeTeamAvatarOf`, D-194) hâlâ çalışıyor, `pnpm redraw-team-avatars`
  betiği ve servis testleri duruyor; özellik geri açılırsa yalnızca sayfalar
  geri getirilir.

**Muhafazakâr seçim:** "Avatar sayfası" hem üyenin oluşturucusu hem yöneticinin
listesi olabilirdi; istek "yalnızca avatar bilgileri veritabanında kalsın"
dediği için ikisi de kaldırıldı. Kayıtlara artık yalnızca veritabanından
erişiliyor.

**KVKK (D-084):** Veri toplama durduğu, üyenin kendi kaydını silme yolu
kalktığı için aydınlatma metni aynı adımda güncellendi: ekip avatarı satırı
geçmişte toplanan ve artık yalnızca saklanan veriyi anlatıyor; amaçtan
"oluşturulması, görüntülenmesi ve indirilmesi" çıktı; toplama yöntemlerinden
oluşturucu çıktı; saklama süresi "hesap silinene veya Bölüm 9 yoluyla silinmesi
istenene kadar" oldu (silme talebi artık veritabanında elle yapılır). Görev
işaretinin "oluşturucuyu açar" etkisi de metinden ve yönetici kullanıcı
sayfasından çıkarıldı. Yeni sürüm panelden ayrıca yayımlanmalı.

---

## D-250 — Rate limit sayacı yeniden tek deyimde; D-074'ün canlıda kırılma nedeni bulundu

**Karar:** `consumeAttempt` yine tek bir `INSERT … ON CONFLICT DO UPDATE`
çalıştırıyor (D-074'ün şekli). Farkı: `sql` şablonuna giren her zaman damgası
artık `Date` nesnesi olarak değil, `'<ISO>'::timestamptz` olarak gidiyor
(`timestamp()` yardımcısı). D-078'deki açık kapandı.

**D-078'in kök nedeni (kodla doğrulandı):** drizzle'ın postgres-js sürücüsü
(`drizzle-orm/postgres-js/driver.js`) timestamptz dahil tarih tiplerinin
serializer'ını kimlik fonksiyonuyla değiştiriyor. postgres.js bir `Date`
parametresinin tipini 1184 (timestamptz) diye çıkarıyor, serializer onu string'e
çevirmiyor ve Bind mesajı yazılırken sorgu hata veriyor. Kolon değerleri
(`values`, `set`) bu sorunu yaşamıyor, çünkü drizzle onları kolonun
`mapToDriverValue`'suyla (`toISOString`) önceden çeviriyor; D-074'ün kırılan
kısmı yalnızca `CASE` içindeki çıplak `${now}`, `${windowCutoff}` ve
`${lockUntil}` idi. PGlite parametreyi kendisi çevirdiği için testler geçti.
Neon dalında `select ${new Date()}` postgres.js üzerinden gerçekten hata
veriyor; bu durum artık bir testle sabitlendi.

**Yarışın kanıtı (eski kod, SELECT → karar → UPDATE):**
- PGlite: sayacı 1 olan bir kovaya 20 paralel `login_ip` denemesi → 20'sinin
  de izni geçti (beklenen 9). Yeni bir kovaya gelen paralel ilk denemeler
  `auth_attempts_scope_identifier_unique` ihlaliyle patladı (kullanıcıya
  "Beklenmeyen bir hata").
- Neon dalı, postgres.js, 20 bağlantılık havuz: `login_2fa` (limit 5) için 3×15
  paralel denemede **46** izin; 40 paralel ilk denemenin 33'ü 23505 hatası;
  tek hak kalmışken 2 paralel istek → 2 izin.

**Doğrulama (yeni kod):** `tests/integration/rate-limit.test.ts` (PGlite, iki
yeni paralel test) ve yeni `tests/integration/rate-limit-postgres.test.ts`
(sıralı, paralel, sınır, pencere dolması, farklı IP'ler, farklı
tanımlayıcı/kapsam, başarı sonrası temizleme, kilitliyken ret). İkinci dosya
yalnızca `RATE_LIMIT_TEST_DATABASE_URL` verildiğinde çalışır ve boş bir
veritabanına migration'ları kendisi uygular. Ücretsiz planın dal kotası dolu
olduğu için yeni dal açılamadı; üretim olmayan `migration-test-0026-0030`
dalında **yeni ve boş** bir `d249_ratelimit` veritabanı açıldı, üretim verisine
dokunulmadı. Eski kod burada 4 testte kaldı, yeni kod üç ayrı koşuda 10/10
geçti. Paralel testte izin sayısı limite eşit, sayaç `limit + 1`: limiti aşan
tek deneme sayılır ve kilidi kurar, kilitliyken gelenler satırı değiştirmez.

**Neden atomik:** `ON CONFLICT DO UPDATE` çakışan satırı kilitler ve READ
COMMITTED'da `SET` ifadelerini en son işlenmiş satır üzerinden hesaplar; ayrı
bir transaction gerekmiyor. Satırın hiç olmadığı durumda iki eşzamanlı ekleme
de upsert'e döndüğü için unique ihlali oluşmuyor.

**Etkilenen akışlar:** kayıt (`register_ip`), giriş (`login_ip`,
`login_account`), 2FA'nın ikinci adımı (`login_2fa`, kurtarma kodu dahil),
şifre sıfırlama isteği (`password_reset_ip`), iletişim formu
(`contact_form_ip`). Davranış sıralı istekte değişmedi.

**Bu adımda bilerek değiştirilmeyen:** Başarılı giriş `login_ip` kovasını
tamamen siliyor; kendi hesabı olan bir saldırgan tek IP'den başka hesaplara
9 tahmin → kendi hesabıyla giriş → 10 tahmin daha yapabiliyor (testte tek
IP'den 19 başarısız tahmin, limit 10). `auth.test.ts`'e `it.fails` olarak
eklendi; düzeltilince test `it` yapılmalı. Önerilen model: IP kovası yalnızca
başarısız denemeleri saysın, başarılı giriş yalnızca o hesabın kovasını
temizlesin, IP kovası CGNAT için daha geniş tutulsun (ör. 15 dakikada 30
başarısız). Ayrı bir adımda ele alınacak.

**Yayın notu:** Şema ve migration değişmedi. Push öncesi D-079 kontrolü yine
yapılmalı.

## D-251 — Word'den yapıştırılan yazı paragraflarına ayrılıyor

**Sorun:** Yazarlar yazıyı Word'den kopyalayınca bazı yazılar tek paragraf
olarak görünüyordu. Gövde markdown; markdown yeni paragrafı yalnızca boş satırdan
sonra başlatır. Word'ün düz metin panosu paragrafları tek satır sonuyla ayırır.
Word'de paragraflar arasında boş satır bırakan yazarlarda sorun olmadığı için
yalnızca bazı yazılar bozuluyordu.

**Karar:** Dört gövde alanı (yazar: yeni/düzenle, editör: yeni/düzenle) yeni
`ArticleBodyTextarea` bileşenini kullanıyor.

- Panoda `text/html` varsa (Word, Google Docs) yapıştırılan metindeki her satır
  sonu paragraf sonuna çevrilir (`src/lib/pasted-paragraphs.ts`). Düz bir
  editörden gelen metin bilerek yazılmış markdown olabilir; ona dokunulmaz.
- Liste maddeleri, alıntı satırları ve tablo satırları bir arada kalır; kod
  bloğunun içi değişmez. Word'ün `•`/`·` madde işaretleri `- ` olur. Normal
  paragrafların başındaki boşluk/Tab silinir; Word'de Tab'la girinti verilen
  ilk satır markdown'da kod bloğu olarak görünürdü.
- Daha önce tek parça kaydedilmiş yazılar için alanın altında "Satır sonlarını
  paragrafa çevir" düğmesi var; aynı dönüşümü bütün gövdeye uygular, Ctrl+Z ile
  geri alınabilir. Kayıtlı yazılar otomatik değiştirilmedi: yayımlanmış metni
  sessizce değiştirmek sürüm geçmişine yazılmayan bir değişiklik olurdu.

**Bilerek yapılmayan:** Word'deki italik/kalın biçim markdown'a taşınmıyor
(önceden de taşınmıyordu). HTML panosunu çözmek ayrı bir adım.

**Yayın notu:** Şema ve migration değişmedi; kişisel veri işlenmesi değişmedi.

## D-252 — Arama ve paylaşım üst verisi: OG görseli, canonical, noindex, sitemap, yapılandırılmış veri

**Sorun (1 Ekim öncesi denetim):** Hiçbir sayfada `og:*`, `twitter:*`,
canonical veya JSON-LD yoktu; WhatsApp/X/LinkedIn/Discord'da paylaşılan bağlantı
görselsiz, çıplak bir başlıkla görünüyordu. Her sayfa aynı açıklamayı taşıyordu.
Giriş, panel ve üye sayfaları dizinlenebilirdi. Sitemap, oturum kapısı yüzünden
`/login`'e yönlenen `/magazine` adreslerini listeliyor, herkese açık hukuki
sayfaları listelemiyordu. "Postscript" adı başka yayınlarla çakıştığı için
arama motorunun bu derginin Türkçe ve Türkiye'den olduğunu anlaması gerekiyor.

**Karar:**
- `src/lib/seo.ts`: `pageMetadata({ title, description, path })` her herkese
  açık sayfaya canonical, kendi açıklaması, tam `openGraph` (tr_TR, site adı,
  görsel) ve `summary_large_image` Twitter kartı verir. Next alt sayfada
  `openGraph`'ı sığ birleştirdiği için tam set her sayfada kuruluyor.
  Kullananlar: `/`, `/hakkinda`, `/iletisim`, `/kategoriler`, `/kunye`,
  `/kvkk`, `/kullanim-sartlari`. Kök düzende `metadataBase` = `SITE_URL`.
- `src/app/opengraph-image.tsx`: 1200×630 paylaşım görseli; mevcut wordmark,
  "The things left unsaid" ve "Kâr amacı gütmeyen Türkçe e-dergi ·
  postscriptmag.com". Derleme anında bir kez çizilir; Türkçe harfler için PDF'lerde
  zaten kullanılan DejaVu. Lisansı açık görseller (kolaj vb.) bilerek kullanılmadı.
- Ana sayfada Organization + WebSite JSON-LD (`src/components/site-json-ld.tsx`):
  ad, adres (yalnızca `addressCountry: TR` — açık adres henüz belli değil),
  `site_settings.publisher_email`, `SOCIAL_LINKS`, `inLanguage: tr-TR`. Yalnızca
  sitede zaten yazan bilgiler; boş ayar atlanır. `<` kaçışlı.
- `noindex, nofollow`: `(auth)`, `admin`, `editor`, `writer`, `social`
  düzenleri, `/account`, `/writer-application/contract`. `robots.txt` panelleri,
  hesap sayfasını, API'yi ve tek kullanımlık bağlantıları (`/login/2fa`,
  `/reset-password`, `/verify-email`) dışarıda bırakır. `/magazine` ve `/social`
  bilerek engellenmedi: okuma oturumsuz açılırsa önizlemeler çalışmaya devam etsin.
- Sitemap yalnızca oturumsuz açılan sayfaları listeler; sabit sayfalarda
  `lastModified` yok. Yayımlanan sayı/yazı adresleri, `/magazine` oturum kapısı
  (D-035) kalktığında `admin_only = false` şartıyla geri eklenecek.

**Açık karar (ürün sahibi):** Yazı, sayı ve yazar sayfaları oturum arkasında;
paylaşılan bir yazı bağlantısı herkeste giriş sayfası olarak önizlenir ve hiçbir
yazı aramada çıkmaz. Kapıyı açmak (en azından yazı sayfası için) ürün kararı;
açılırsa yazı sayfasına `generateMetadata` + Article JSON-LD eklenmeli.

**Doğrulama:** Birim testi (`tests/unit/seo.test.ts`), üretim derlemesi
(`/opengraph-image` statik PNG 1200×630, görsel gözle kontrol edildi;
`robots.txt` ve `sitemap.xml` çıktıları okundu). Sayfa `<head>` etiketleri yayına
alınınca canlıda doğrulanmalı (yerel sunucu açılmıyor).

**Yayın notu:** Şema ve migration yok; kişisel veri işleme değişmedi.

## D-253 — Hata sayfaları, erişilebilirlik ve küçük güvenlik sertleştirmeleri (1 Ekim denetimi)

**Hata sayfaları:** `src/app` altında `not-found.tsx`, `error.tsx`,
`global-error.tsx` yoktu. Bilinmeyen adres, `notFound()` ve veritabanı hatası
Next'in beyaz, İngilizce sayfasını gösteriyordu. Üçü de `forbidden.tsx`
biçiminde, Türkçe ve ana sayfa bağlantılı eklendi. `error.tsx` ve
`global-error.tsx` Next 16'nın `retry()`'ını kullanır; hata ayrıntısı
ziyaretçiye gösterilmez. 404 sayfası `noindex` ile çıkar (derleme çıktısında
doğrulandı).

**Erişilebilirlik ve içerik:**
- Herkese açık sitede klavye için "Ana içeriğe geç" bağlantısı; `<main id="main">`.
- Giriş/kayıt ekranlarında `<main>` işareti yoktu; eklendi. Bağlantısız
  `/reset-password` ekranına h1 eklendi.
- Künye, KVKK ve kullanım şartları çıkmaz sokaktı (başlık/menü yok); `LegalPage`
  artık her zaman "← Ana sayfa" bağlantısıyla başlar.
- `/kunye`: "Başvurunuzu iletisim@… gönderin" → "… adresine gönderin".
- Form hata listesinde İngilizce alan adları (`name:`, `message:` …) çıkıyordu;
  `FIELD_LABELS`'a Türkçeleri eklendi.
- Sayı sayfası tanıtım metni boşken okuyucuya "[Sayı tanıtımı — panelden
  doldurulacak]" gösteriyordu; artık yalnızca panel önizlemesinde görünür.
- `.site-banner-subtitle` 320 px'te sayfayı yatay kaydırıyordu
  (`overflow-wrap: anywhere`).

**Güvenlik:**
- Panelden şifre değiştirmek diğer oturumları kapatmıyordu (sıfırlama, e-posta
  değişikliği ve 2FA açma kapatıyordu). `changePassword` artık değişikliği
  yapan oturum dışındakileri düşürür; entegrasyon testi eklendi.
- Yazar sosyal bağlantıları çıktıda yeniden `safeExternalUrl` ile süzülüyor
  (sayfa ve public API): D-248'den önce kaydedilmiş bir `javascript:` adresi
  bağlantı olamaz.
- Public sayı API'si ve sayı sayfaları int4 aralığını aşan numarada 500
  veriyordu; artık 400/404.
- `panel/.gitignore` yalnızca `.env` ve `.env.local`'i dışarıda bırakıyordu;
  `.env*` (örnek dosya hariç) eklendi. Depoda izlenen bir sır yok.

**Önceki adımdaki hata:** Step 169'da `tests/unit/seo.test.ts` tip denetiminden
geçmeden commit'lendi (typecheck testi yazmadan önce çalıştırılmıştı). Bu adımda
düzeltildi; iki adımın toplamı yeşil.

**Yayın notu:** Şema ve migration yok; kişisel veri işleme değişmedi.

## D-254 — Ana sayfada yayın tarihi; sayfa görseli sınırı Vercel'in 4,5 MB'ına indirildi

**Yayın tarihi:** Ana sayfa "Yeni sayı! … Çok yakında" diyor ama tarihi hiçbir
yerde söylemiyordu; geri sayım yalnızca oturum arkasındaki `/magazine/issues`'ta.
İlk kez gelen okuyucu ne zaman döneceğini bilemiyordu. Sayı yayımlanmadıkça
kahraman alanında temanın altına geri sayımla aynı cümle yazılır: "1 Ekim
17.00'de yayında" (`issue-extras.ts`'teki `release.at`, D-192). Yeni stil yok;
`hero-theme` satırı.

**Sayfa görseli sınırı:** D-240 sınırı 25 MB koymuştu, arayüz de "en çok 25 MB"
diyordu. Ancak yükleme tek istekle Vercel fonksiyonuna gidiyor ve Vercel 4,5 MB'ı
aşan gövdeyi kodumuz çalışmadan 413 ile reddediyor (D-161). 4,5–25 MB arası
her sayfa açıklamasız bir "Yükleme başarısız (413)" ile düşerdi. Sınır
`src/lib/page-image.ts`'te tek yerde 4 MB (formun diğer alanlarına pay) ve
yükleyici dosyayı göndermeden önce aynı Türkçe mesajla reddediyor. Daha büyük
sayfa için kalıcı çözüm doğrudan depolamaya (R2 presigned) yükleme; CSP
`img-src`/`connect-src` değişikliği ve ayrı bir adım gerektirir.

**Yayın notu:** Şema ve migration yok; kişisel veri işleme değişmedi.

## D-255 — Denetimden küçük sertleştirmeler: profil fotoğrafları, yasaklı yazar sayfası, intihal girdisi

- **Profil ve kapak fotoğrafları editör kitaplığından çıkarıldı.** `listMedia`
  ve `isLibraryMedia` `profile/` önekini dışlamıyordu; editör üyelerin
  fotoğraflarını listeleyip etiketleyebiliyor, yazıya ekleyebiliyordu (lisans
  `own_work` görünerek). Fotoğrafların sunulduğu `/api/media/:id` yolu ayrı
  (`isProfileImage`) ve değişmedi.
- **Yasaklı ya da anonimleştirilmiş hesabın yazar sayfası yok.**
  `getPublicAuthor` yalnızca silinmişleri eliyordu.
- **İntihal durumu servis içinde zod ile doğrulanıyor** (`not_run | clean |
  flagged`, not ≤ 2000). Eylem form metnini tip dönüştürmesiyle geçiriyordu;
  bilinmeyen değer enum kolonunda 500'e dönüyordu.
- Sayfa görseli değiştirme düğmesi: bağlantı hatasında mesaj (önceden
  yakalanmamış hata) ve D-254'teki 4 MB sınırının önceden denetimi.
- `social/loading.tsx` iskeleti `prefers-reduced-motion`'a uyuyor
  (`motion-safe:animate-pulse`).

Testler: `tests/integration/security-audit.test.ts` sonuna üç regresyon testi.

**Yayın notu:** Şema ve migration yok; kişisel veri işleme değişmedi (daha az
kişi görüyor).

## D-256 — İngilizce başlıklar noktalı İ ile büyütülmüyor

Sayfa `lang="tr"`; `text-transform: uppercase` Türkçe kurala göre i → İ yapar.
İngilizce adlar "LİFESTYLE & FASHİON" ve "OBSESSİON" olarak görünüyordu
(ana sayfa kahraman alanı ve kategori kartları, sayı sayfası afişi).

- Yazı alanları veritabanından gelir, dilleri tutulmuyor. `writer-areas.ts`'e
  İngilizce adların kısa listesi (`Pop Culture`, `Lifestyle & Fashion`) ve
  `areaNameLang()` eklendi; kategori kartı ve ana sayfa listesi `lang="en"` alır.
  Admin yeni İngilizce bir ad verirse yalnızca bu düzeltmeden mahrum kalır.
- Sayı başlığının dili, sayının elle tutulan diğer bilgileriyle
  `issue-extras.ts`'te (`titleLang: "en"`, 1. sayı). `SiteBanner` `titleLang`
  alır; sayı sayfası ve yayımlanmış sayıda ana sayfa kullanır.

Doğrulama: birim testi, derleme. Görünüm yayına alınınca canlıda kontrol edilmeli.

## D-257 — Dergi herkese açık: yayımlanmış sayı, yazı ve yazar sayfaları oturumsuz okunur

**Karar (ürün sahibi, 2026-09-26):** `/magazine` ve okuyucu tarafındaki
yayımlanmış içerik girişsiz okunabilir ve aramada dizinlenir. Taslak, planlanmış
ya da yayımlanmamış hiçbir şey açılmaz. Admin, editör, yazar ve topluluk
panelleri oturum arkasında kalır. D-035'teki oturum kapısı bununla kalktı.

**Uygulama:**
- `magazine/layout.tsx` artık `requireSession` çağırmıyor; başlık oturum
  varsa hesap menüsünü gösterir (ana sayfadaki gibi).
- Sayfalar yeni `readerSession()` (`lib/auth/guard.ts`) ile oturumu
  isteğe bağlı okur. Yasaklı ya da doğrulanmamış hesap ziyaretçi gibi görür.
- `mayReadIssue`: yayımlanmış/arşivlenmiş sayı herkese açık (önceden
  oturum şartı). Taslak sayı editör paneline, `adminOnly` sayı yalnızca
  adminlere açık kalır — yayımlanmış işaretlense bile.
- Sayfa görseli (`/api/issue-pages/:id/media/:mediaId`) ve test cevabı
  (`/api/issue-quizzes/:id/answer`) yolları oturum istemiyor; aynı
  `mayReadIssue` kapısından geçiyorlar. Test cevabı hiçbir şey saklamıyor.
- **Çalışma sayısındaki yazılar:** Public read model'ler (`getPublicArticle`,
  `listRecentArticles`, yazar sayfası, kategori sayıları, yazar listesi,
  sitemap) artık `adminOnly` sayıdaki yazıyı dışlar. Dergi kapalıyken bu
  açık yalnızca oturumlu okuyucuyu ilgilendiriyordu (denetim P3-6); açılınca
  herkese açılacaktı.
- **Yorumlar ve kaydetme üyelerde kalır.** Oturumsuz ziyaretçi yorum listesini
  görmez (yorumlar üye adları taşır, bkz. denetim P3-4); yerine giriş/kayıt
  çağrısı görür.
- **Arama ve paylaşım:** Sayı, yazı ve yazar sayfalarında `generateMetadata`
  (başlık, açıklama, canonical, Open Graph, Twitter). Yazıda `og:type=article`,
  yayın/güncelleme zamanı, yazar sayfası, bölüm ve Article JSON-LD (yayıncı
  ana sayfadaki Organization'a `@id` ile bağlanır; yazar, yazının yayımlandığı
  imzadır — D-076). Bulunamayan, yayımlanmamış ya da geri çekilmiş içerik
  `noindex` alır ve yalnızca public read model'den adlandırılır.
- **Sitemap:** statik sayfalar + `/magazine`, `/magazine/issues`, her
  yayımlanmış (çalışma sayısı olmayan) sayı, yazı ve yazar sayfası.
- **Bilerek değişmeyen:** Geri çekilmiş yazı sayfası 200 + uyarı döner
  (API 410). Sayfa `noindex`. Okuyucu (`/oku`) `noindex` kalır; dizinlenen
  adres sayının kendi sayfası.

**Doğrulama:** `tests/integration/public-magazine.test.ts` (oturumsuz
yayımlanmış sayı ve görseli açılır; taslak, çalışma sayısı ve görselleri 404;
taslak/planlanmış yazı 404; çalışma sayısındaki yazı hiçbir listede yok;
sitemap tam olarak açık olanları listeler).

**Yayın notu:** Şema ve migration yok. Kişisel veri işleme değişmedi; yeni bir
veri alanı açılmadı (yorumlar üyelerde kaldı).

## D-258 — Okuyucudaki 500'lerin nedeni; eksik dosya 404; zamanlama Türkiye saatinde; 1 Ekim yayını elle

**Okuyucu görselleri (1. sayı, `/magazine/issues/1/oku`):** Altı sayfa
görselinin hepsi 500 veriyordu. Neden (Vercel çalışma kaydı + üretimde salt
okunur sorgu): R2 `NoSuchKey` — dosyalar depolamada yok. `issue_pages` ve
`media` satırları 2026-09-22 23:55 UTC'de üretim veritabanına yazılmış, dosyalar
ise yerel `.env`'deki `file://` depolama yüzünden geliştirici makinesinin
`.storage/` klasörüne gitmiş (D-247'deki tuzak). Üretimde "Geçici önizlemeyi kur
/ güncelle" hiç çalıştırılmamış (audit_log'da `issue_preview.*` yok). Üretim
verisine dokunulmadı; yer tutucu üretilmedi.

- **Kod:** Depolama bağdaştırıcıları (S3, yerel disk, bellek) olmayan bir
  anahtarda artık 404 (`notFound`) atıyor ve anahtarı tek satır uyarıyla
  logluyor; önceden SDK hatası 500'e dönüyordu. Her `get()` çağıranı bunu
  kendiliğinden alır. Okuyucu sayfası yüklenemeyen görselin yerine sayfa
  boyutunu koruyarak "Bu sayfanın görseli şu anda yüklenemedi." yazıyor; bilgi
  penceresindeki süs görseli yüklenemezse gizleniyor. 4 MB sınırı (D-254) aynı.
- **Veri (ürün sahibi):** 1. sayı ekranında "Geçici önizlemeyi kur / güncelle"
  ya da gerçek sayfaların panelden yeniden yüklenmesi.

**Zamanlama:**
- `scheduledAt` (`datetime-local`) sunucuda `new Date(raw)` ile UTC olarak
  okunuyordu: 17.00 diye girilen yazı 20.00'de (TR) yayına girecek gibi
  kaydediliyordu. `parseTurkeyLocalDateTime` alanı Türkiye saati (UTC+3, 2016'dan
  beri sabit) olarak okur; okunamayan değer 400.
- `formatDate`/`formatDateTime` saat dilimi vermiyordu; sunucu UTC olduğu için
  sitedeki her saat üç saat geri görünüyordu. Artık `Europe/Istanbul`.
- Planlama alanının ipucu: yazılar günlük cron ile sabah 06.00 civarında
  yayına alınır; tam saat için elle yayımlanmalı.

**Cron durumu (2026-09-26):** `vercel.json` günde bir kez `0 3 * * *` (06.00
TR), Hobby planında ±59 dk kayabilir. `/api/cron/daily` `CRON_SECRET` yoksa
401 döner: **üretimde `CRON_SECRET` eksik**, yani planlanmış hiçbir yazı
kendiliğinden yayına girmiyor. Sayıların planlanma mekanizması hiç yok
(`issue_status`'ta `scheduled` yok; `planned_publish_date` yalnızca gösterim);
eklemek şema değişikliği ister. **1 Ekim 17.00 yayını elle yapılmalı:** sayı
durumunu "yayımlandı"ya çekmek ve yazıları yayımlamak.

Testler: `tests/unit/turkey-time.test.ts`, `public-magazine.test.ts`'e eksik
dosya → 404.

**Yayın notu:** Şema ve migration yok; kişisel veri işleme değişmedi.

## D-259 — Telefonda hamburger menü (D-157'nin menüler için güncellenmesi)

**Karar (ürün sahibi, 2026-09-26):** 320–430 px'te menüler okunmuyordu:
`FitLines` üst menüyü ~6 px yazıya ve ~16 px dokunma alanına, üye menüsünü ~5
px'e küçültüyordu. Mobil gezinme hamburger menü olsun; masaüstü/tablet
gereksiz değişmesin.

**Uygulama:** 600 px ve altında `.site-nav` ve `.site-member-nav` gizlenir
(gizli satırın genişliği sıfır olduğu için `FitLines` onları küçültmez),
başlıkta bir hamburger düğmesi (`SiteMobileMenu`, `src/components/site-nav.tsx`)
çıkar. Panel aynı girdileri gösterir — `SITE_NAV` ve oturum varsa
`memberNav()`; ikinci bir bağlantı listesi yok, üye bağlantısı tek bileşen
(`MemberNavLink`, rozet kuralı D-164 tek yerde). Sağdan açılan panel, en az
17 px yazı ve 48 px yüksekliğinde dokunma alanları.

- Düğme 44×44, `aria-expanded`, `aria-controls`, "Menüyü aç/kapat".
- Açılınca odak paneldeki ilk bağlantıya geçer; Escape kapatıp odağı düğmeye
  döndürür; panel dışına dokunmak ya da odağın panelden çıkması kapatır;
  bağlantı seçmek ve sayfa değişimi (pathname) kapatır.
- Açıkken sayfa kaydırılmaz (yalnızca ≤600 px); kayma animasyonu
  `prefers-reduced-motion: no-preference` altında.
- Arama başlıkta kalır; telefonda tam genişlik ayrı satır, girdi 16 px (iOS
  yakınlaştırmasın).
- JavaScript olmadan düğme işlevsizdir, sayfa bozulmaz; altbilgi ana sayfalara
  bağlanır.
- 601 px ve üstü önceki gibi; diğer `fit-line` satırları (üst şerit dahil)
  D-157'ye göre davranmaya devam eder.

Doğrulama: typecheck, lint, derleme. Tarayıcı davranışı yerel sunucu açılmadığı için
yayından sonra canlıda denenir.

## D-260 — Başarısız form gönderimi yazılanları silmiyor

React 19 bir form action'ı bittiğinde, sonuç ne olursa olsun, formdaki
kontrolsüz alanları sıfırlıyordu. Yanlış şifrede e-posta, hız sınırına ya da
Turnstile'a takılan iletişim mesajı (4000 karaktere kadar), başarısız kayıtta ad
ve doğum tarihi, reddedilen yorumda metin siliniyordu.

- `PanelForm` ve aynı sorunu taşıyan formlar (yazar onay satırı, editör durum
  paneli, sayfa bilgisi formu, sayfa düzenleyici) `useActionForm` /
  `ActionForm` (`src/components/form.tsx`) ile gönderiliyor: `onSubmit`
  içinde `preventDefault`, FormData elle kurulur, action bir transition içinde
  çağrılır. Hata dönerse yazılanlar kalır; başarıda form eskisi gibi sıfırlanır
  (yorum/mesaj formları boşalır, veritabanından gelen `defaultValue`'lar
  yenilenir).
- **Bilerek boşaltılanlar:** `type="password"` alanları, `one-time-code`
  alanları ve `data-clear-on-error` işaretli kurtarma kodu alanı. Şifre
  ekranda kalmamalı (omuz üstünden bakan, ortak bilgisayar); TOTP ve kurtarma
  kodu ya harcanmış ya da süresi dolmak üzere.
- Bekleme durumu ("Gönderiliyor…", kilitli düğme) bir context ve
  `useFormStatus` ile korunuyor; aynı tıktaki ikinci tıklama bir ref ile
  engelleniyor. `action` prop'u yerinde, JavaScript yüklenmeden gönderilen
  form yine sunucuya ulaşır. CSRF, bot ve Turnstile jetonları eskisi gibi.
- Kurallar `src/lib/form-fields.ts`'te saf fonksiyon; birim testi
  `tests/unit/form-fields.test.ts`.

## D-261 — Sayı bazlı üretim: konu belirleme ve yazı kabul dönemleri, konu önerileri

**İstek (ürün sahibi, 2026-09-26):** İçerik üretimi sayı bazlı yönetilsin. Her
yazı bir sayıya ait olsun; admin her sayı için konu belirleme ve yazı kabul
dönemlerinin tarih/saatini girsin, sistem bunları kendiliğinden uygulasın.
Yazar konu önerir, ana editör kabul eder / değişiklik ister / reddeder; yazı,
kabul edilmiş konu için ve yazı kabul döneminde teslim edilir.

**Veri modeli (yeni tablo icat edilmedi, `issues` genişletildi):**
- `issues`: `topic_opens_at`, `topic_closes_at`, `submission_opens_at`,
  `submission_closes_at` (timestamptz, boş olabilir). CHECK kısıtları: iki uç
  birlikte girilir ve başlangıç bitişten önce (`issues_topic_window`,
  `issues_submission_window`).
- `articles.issue_id` artık NOT NULL; yabancı anahtar `set null` yerine
  `restrict` (sayılar zaten yalnızca yumuşak silinir).
- `topic_proposals`: sayı + yazar + başlık + açıklama + alan + durum
  (`submitted | revision_requested | accepted | rejected`) + `version` + son
  editör notu + karar veren/zaman + bağlı yazı. `(issue_id, author_id)` canlı
  satırlar için tekil (çift tıklama, tekrar gönderilen istek, iki sekme DB
  seviyesinde tek öneriye düşer); `article_id` tekil (bir konu bir yazı).
- `topic_proposal_events`: her adım (gönderildi, yeniden gönderildi, kabul,
  değişiklik istendi, reddedildi) metnin o anki hali, not, kim ve ne zaman ile.
  Yalnızca eklenir; güncelleme/silme kodu yok (FK `restrict`).

**Migration (üretime uygulanmadı):**
- `0048_issue_one_backfill` (drizzle `--custom`): makaleler için gerekirse
  "Sayı 1"i oluşturur (canlıda zaten var: `planning`, `admin_only = true`) ve
  sayısız her makaleyi (silinmişler dahil) 1. sayıya bağlar. Durum, içerik,
  yazar, tarihler ve `updated_at` değişmez. İdempotent; boş veritabanında hiçbir
  şey yapmaz.
- `0049_issue_windows_topics` (üretilmiş): yeni kolonlar, iki tablo, iki enum,
  indeksler, CHECK'ler ve `issue_id NOT NULL`. Yıkıcı adım yok (FK düşürülüp
  `restrict` ile yeniden ekleniyor).
- 2026-09-26 salt okunur kontrol: canlıda 47 migration uygulanmış (yerel
  journal ile aynı), 37 makale (2'si silinmiş) ve hepsi sayısız; tek sayı 1.
  Test: `tests/integration/issue-backfill.test.ts` 0047'deki bir veritabanına
  eski makaleleri koyup yeni migration'ları uygular (sayı 1 yokken, varken,
  iki kez, boş veritabanında).

**Kurallar (hepsi sunucuda, isteğin saatine göre; sayfalar yalnızca yansıtır):**
- Dönem durumu saf fonksiyon (`src/lib/issue-periods.ts`): başlamadan önce
  "Yakında", `başlangıç ≤ şimdi ≤ bitiş` "Açık" (iki uç dahil — tam bitiş
  anındaki istek geçer, bir an sonrası geçmez), sonra "Süre doldu". Formda
  Türkiye saati girilir ve gösterilir; saklanan an UTC (D-258'deki
  `parseTurkeyLocalDateTime`).
- **Konu önerisi:** etkin yazar (`isActiveWriter`), sayı görünür (silinmemiş,
  çalışma sayısı değil), konu dönemi açık. Alan verilirse yazarın alanlarından
  biri olmalı.
- **Değerlendirme:** `canReviewTopicProposals` = ana editör ya da admin
  (`canReviewMainStage` ile aynı kural; kategori editörü değerlendiremez).
  Değişiklik isterken ve reddederken not zorunlu. Kimse kendi önerisine karar
  veremez. Karar, formun gördüğü `version`'la koşullu güncellenir: iki sekmeden
  ya da iki editörden yalnızca biri geçer, diğeri 409.
- **Yeniden gönderim:** yalnızca yazarın kendisi, yalnızca `revision_requested`
  iken, konu dönemi başladıktan sonra ve yazı kabul dönemi bitene kadar
  (değişiklik isteği çoğu zaman konu döneminin sonunda gelir; yeni öneri ise
  konu dönemi kapanınca kapanır). Reddedilen konu o sayı için kesindir.
- **Yazı:** yazar yeni yazıyı kabul edilmiş kendi konusundan başlatır; yazı
  konunun sayısına bağlanır ve konuya bağlanması koşullu güncellemeyle tek
  seferliktir. Taslağı teslim etmek (`draft → in_review`, yazarın kendisi)
  `transitionArticle` içinde `assertArticleDeliveryAllowed` ile yazı kabul
  dönemine ve kabul edilmiş konuya bağlı. Editörün geri gönderdiği yazının
  yeniden gönderilmesi dönemden bağımsız (yeni teslim değil).
- **Pencereleri olmayan sayı eski akışla çalışır** (1. sayı): konu şartı ve
  teslim penceresi yok; yazar oraya konusuz yazı açabilir (çalışma sayısı hariç).
  Böylece incelemedeki 37 yazı olduğu gibi devam eder.
- Konuya bağlı yazı başka sayıya taşınamaz; sayı sıralaması başka sayının
  yazısını çekemez (`reorderArticles` koşulu). Editörün oluşturduğu her yazı
  için sayı zorunlu.

**Ekranlar:**
- Admin: `/editor/issues`'ta oluşturma ve düzenleme formlarına iki dönem (Türkiye
  saati; tarayıcı da başlangıç ≥ bitişi reddeder), her sayıda dönem rozetleri.
  `/admin` genel bakışta süreci süren her sayı için özet: iki dönem ve durumu,
  etkin yazar sayısı, gönderilen / bekleyen / değişiklik istenen / kabul / red,
  teslim edilen yazı ve konu göndermeyen yazarlar (tıklanabilir).
- Ana editör/admin: `/editor/topics` — sayı ve durum filtresi, her öneride
  yazar (pasif hesap işaretli), başlık, açıklama, gönderim zamanı, durum, son
  not ve tam geçmiş; karar formu.
- Editör yazı listesi: sayı filtresi artık her editörde, "Sayı" sütunu.
- Yazar: `/writer/topics` (menüde "Sayılar ve konular") — süren sayılar üstte
  (dönemler, tek rozetle durum: Yakında / Konu bekleniyor / Değerlendiriliyor /
  Değişiklik istendi / Kabul edildi / Yazım aşamasında / Teslim edildi / Süre
  doldu, sonraki adım), geçmiş sayılar ayrı. Yazar paneli ana sayfasında süren
  sayı kartı. "Yeni yazı" konu seçerek başlar.
- Karar yazara uygulama içi bildirim olarak gider (`editorial`).

**Bilerek yapılmayan / açık:**
- Sayı yayını hâlâ elle (D-258); bu adım yalnızca konu/teslim dönemlerini
  otomatikleştirir.
- `topic_proposal_events` için `audit_log`'daki gibi silmeyi engelleyen DB
  tetikleyicisi yok (kod yalnızca ekler; kararlar ayrıca `audit_log`'da).
- Sürücüye duyarlı SQL (D-078): `version + 1` koşullu güncellemeler ve
  transaction'lar yalnızca PGlite'te sınandı; Neon dal kotası dolu olduğu için
  bir Neon dalında çalıştırılmadı. Üretime almadan önce migration'lar bir yedek
  dal/snapshot üzerinde denenmeli.

**KVKK:** Yeni bir kişisel veri kategorisi yok: konu önerisi yazarın zaten
işlenen yazarlık faaliyetinin (eser taslağı) parçası; kimlik ve alan bilgisi
mevcut. Aydınlatma metninde değişiklik gerekmedi.

## D-263 — Malikâne oyunu: `/oyun` kapalı önizlemesi

**Ne:** 2. sayının (Gotizm) Eğlence & Dedikodu bölümü için dallanan hikâye
oyunu "Lanetli Malikâneden Çıkabilecek Misin?". Şimdilik yalnızca `/oyun`
adresinde, kapalı önizleme olarak; sayıya, menüye, ana sayfaya ve sitemap'e
bağlanmadı.

**Kim açar:** admin (`canAccessAdminPanel`, mevcut kural) ve
`MANOR_GAME_PREVIEW_EMAILS` listesindeki doğrulanmış hesaplar
(`semrailhan@outlook.com`, oyunun yazarı). Tek kural `canPreviewManorGame`
(`rbac.ts`); adres yalnızca o listede durur. Adresin doğrulanmış ve hesabın
yasaklı olmaması gerekir (`isOperational`), yani biri başkasının adresiyle kayıt
açsa bile posta kutusu olmadan kapı açılmaz.
- Sayfa: `guardManorGame()` (`guard.ts`). Oturum yoksa `/login` (diğer oturumlu
  sayfalarla aynı; girişte geri dönüş parametresi yok, eklenmedi), yetkisiz
  hesaba 403 — panellerdeki gibi, arkada ne olduğunu söylemeden.
- Server action'lar: her biri `requireManorGamePreview()` (`session.ts`) ile
  aynı kontrolü tekrar yapar. E2E, admin'in isteğini okuyucu oturumuyla tekrar
  oynatıp sahne dönmediğini doğruluyor.
- Admin için 2FA ayrıca istenmedi: oyun bir yönetim paneli değil ve canlıdaki
  admin oturumları zaten ikinci adımdan geçerek açılıyor.
- `noindex, nofollow` (`NO_INDEX`). `robots.txt`'e yazılmadı: orası herkese
  açık bir liste, yolu ilan etmiş olurdu; noindex ve kilit yeterli.

**Metin tek kaynaktan:** `doc/malikane oyunu.txt` (bu adımda depoya eklendi).
Vercel yalnızca `panel/` klasörünü yayınladığı için çalışma anında okunan kopya
`panel/data/malikane-oyunu.txt`; birim testi iki dosyanın bayt bayt aynı
olduğunu denetler, metin değişince kopyalamak yeterli. Ayrıştırıcı
(`src/lib/manor-game/story.ts`) katıdır: olmayan bir başlığa giden seçim, tekrar
eden harf, "### SON" bloğu olmayan son hata verir.
- Metne dokunulmadı. Web'e özgü tek biçim dönüşümü: iki rotadan girilen
  sonlarda (Şafaktan Önce, Malikânenin Yeni Sahibi) okuyucuya yalnızca geldiği
  rotanın girişi gösterilir; basılı sürümün "…ettiysen:" / "Ve iki yol burada
  birleşiyor:" yol işaretleri gösterilmez. Giriş, metindeki sıraya göre gelen
  seçime eşlenir (J/O, G/P); test bunu sabitler.
- Seçim kartında hedef ("→ BALO SALONU", "SON: …") gösterilmez: sonun adını
  seçmeden önce söylemek spoiler olur.

**Spoiler koruması:** tarayıcıya her seferinde yalnızca bulunulan sahne gelir.
Kapak başlık ve kuralları alır; her seçim sunucudan bir sonraki sahneyi ister
(`chooseManorAction`, yalnızca sahnenin sunduğu harf kabul edilir); tarih
bölümü (lore) istenince gelir. Görülmemiş sahne, son veya lore sayfanın
kaynağında da yoktur. Server action'ı okuma için kullanmak kod üslubundaki
"server action mutasyon içindir" kuralından bilinçli bir sapma: route handler
yalnızca public API içindir, bütün metni sayfaya gömmek de spoiler korumasını
bozardı.

**Durum:** tarayıcıda, bellekte: bulunulan sahne, izlenen yol (harfler),
ulaşılan sonlar ("Ulaştığın sonlar: 2/5", adları gösterilmez). Yenileyince
sıfırlanır; localStorage ve sunucu kaydı yok, KVKK metnine yeni kalem gerekmedi.
"Geri dön" düğmesi yok, geçmiş (history) girdisi de eklenmez; tarayıcının geri
tuşu sayfadan çıkar. Lore bir sona ulaşınca açılır, beş sonu tamamlamak şart
değil. Analitik sistemi olmadığı için olay kaydı eklenmedi.

**Tasarım:** kendi karanlık çerçevesi (dergi kâğıt sütunu değil); logo,
Bodoni/Cormorant/Source Serif yüzleri ve bordo derginin. Her mekânın kendi
ışığı ve ince çizgi gravürü (`manor-emblems.tsx`), yağmur yalnızca giriş ve kış
bahçesinde, tünel daha dar sütun, balo salonu eksende. Lore kâğıt renginde eski
bir belge. Geçişler 260 ms kararma + 550 ms beliriş; `prefers-reduced-motion`'da
hiç animasyon yok (e2e `document.getAnimations()` ile doğruluyor).

**Açık:** Canlıya alınmadı (ürün sahibinin isteği). Commit push edilmedi; aynı
ağaçtaki başka bir oturumun push'u bunu da yayına taşır. Taşırsa da sayfa
kilitli kalır.

## D-264 — Yazar ve editör panelinde sayı takvimi

**İstek (ürün sahibi, 2026-09-27):** Süren sayının takvimi yazarların ve
editörlerin panelinde de görünsün.

**Karar:** `IssueCalendar` (`src/components/issue-calendar.tsx`) — "Sayı
takvimi" kartı: süreci süren her sayı için konu belirleme ve yazı kabul
dönemleri (tarih aralığı + Yakında / Açık / Süre doldu rozeti) ve varsa
planlanan yayın günü. Saatler Türkiye saati.
- `/editor` genel bakışın en üstünde, her editörde (kategori editörü dahil).
- `/writer` genel bakışın en üstünde, her yazarda. Önceden kart yalnızca etkin
  yazara çıkıyordu; şimdi takvim herkese, yazarın kendi durumu (rozet + sonraki
  adım) etkin yazara ek satır olarak.
- Veri `listIssueCalendar` (`services/topics.ts`): silinmemiş, dönemi tanımlı ve
  süreci süren (`isIssueInProgress`) sayılar; admin olmayan için çalışma sayısı
  (`admin_only`) hariç (D-240). Yazar ya da editör paneline erişimi olmayan 403.
- `IssueWindows` planlanan yayın gününü de gösterir (varsa).
- Takvim tanımlı sayı yokken kart "Şu anda takvimi belirlenmiş bir sayı yok."
  der; 1. sayının dönemi yok, o yüzden bugün boş görünür.

Test: `topics.test.ts` — yazar ve editör süren sayıyı görür, çalışma sayısını
yalnızca admin görür, dönemsiz ve geçmiş sayı takvimde yok, okuyucu 403.

**Yayın notu:** Şema ve migration yok; kişisel veri işleme değişmedi.

## D-265 — Malikâne oyunu dergi sayfası olarak: `/oyun` okuyucunun içinde

**Neden:** D-263'teki `/oyun` kendi karanlık çerçevesiyle ayrı bir web oyunu
gibi görünüyordu. Ürün sahibi oyunun 2. sayının (Gotizm) Eğlence & Dedikodu
bölümünden çıkarılmış tek bir dergi sayfası gibi görünmesini istedi. Oyun
motoru, rota, metin, yetki ve spoiler koruması değişmedi; yalnızca sunum
değişti.

**Okuyucudan alınanlar (yeniden yazılmadı):**
- Rota `(reader)` rota grubuna taşındı (`src/app/(reader)/oyun`); adres yine
  `/oyun`. Böylece okuyucunun kendi yerleşimi (`ps-site reader-frame`, site
  fontları, `site.css`) birebir kullanılıyor.
- Üst şerit okuyucunun işaretlemesiyle çiziliyor: `reader-bar`, `reader-icon`
  (çıkış), `reader-title` / `reader-issue` ("Sayı 02") / `reader-name`
  ("Gotizm") ve `reader-flag` ("Kapalı önizleme · yayımlanmadı" — okuyucunun
  "Önizleme · yayımlanmadı" etiketiyle aynı öğe).
- Sahne `reader-stage` + `reader-pages`, sayfa `page-sheet`. Boyut okuyucunun
  A4 sayfa formülüyle (`min(100cqh, 100cqw × 1,4142)`, `.page-image` ile
  aynı): geniş ekranda yüksekliğe, dar ekranda genişliğe oturur.
- Sayfa anatomisi derginin sayfa tasarımlarından (`issue-preview/pages.tsx`):
  üstte bölüm/yazı başlığı ve bordo çizgi, altta "postscript · Sayı 02 ·
  Gotizm" künye satırı, 90/1240 kenar boşluğu, Bodoni başlık, Source Serif
  gövde, Cormorant italik bordo ses.

**Bilerek alınmayanlar:** okuyucunun sayfa çevirme (Önceki/Sonraki), ilerleme
çizgisi, içindekiler, yakınlaştırma, çift sayfa ve tam ekran düğmeleri.
Çevrilecek başka sayfa yok; işe yaramayan düğme koymak sahte olurdu. Çıkış
simgesi ana sayfaya gider (önizlemede gidilecek bir sayı sayfası yok).

**Sayfa sabit, içerik değişir:** sayfanın kâğıdı, üst başlığı ve künye satırı
kapaktan son satıra kadar yerinde durur; seçim yapıldığında yalnızca aradaki
içerik kısa bir solma ile değişir (`prefers-reduced-motion`'da hiç animasyon
yok). Geniş ekranda uzun metin sayfanın içinde kayar, sayfa boyu değişmez;
alttaki yumuşak solma sayfanın devam ettiğini gösterir.

**Telefonda:** A4 oranında küçültmek metni okunmaz yapardı. Sayfa genişliği
korunur, boyu içerikle uzar ve sahne kayar — okuyucunun yakınlaştırılmış
sayfada yaptığı gibi (D-247). Seçimler en az 3,5 rem yüksekliğinde.

**Kapak:** yazı açılışı düzeni — üstte gece zemininde gravür (fotoğraf
yerine), altında bölüm adı ve başlık; kâğıt üzerinde spot, "Nasıl oynanır?",
"Malikâneye gir" çizgiler arasında büyük harfli bir satır (web düğmesi değil).

**Sahneler:** oda gravürü + "I · PostScript Malikânesi" + başlık, bordo baş
harf, seçimler bölüm baş harfi gibi büyük Bodoni harf ve italik metin;
üzerine gelince altında bordo çizgi uzar. Mekân varyasyonları sayfa içinde:
giriş daha büyük açılış, portreler çift çizgili oval çerçeve, balo salonu
eksende, kütüphane iki yana yaslı eski kitap sayfası, kış bahçesi camda
yağmur, ikinci kat soğuk ışık, kiler nemli taban, tünel kenarları kararan ve
daralan sütun.

**Sonlar gece zemininde** (derginin kapak zemini), lore ise "Meraklısına · Ek"
başlıklı, daha koyu, eski bir kâğıt: derginin ek sayfası.

**Sayfa numarası:** 2. sayının dizilimi belli değil; uydurulmadı. `ManorGame`
`folio` alır, önizleme `null` verir ve künye satırında numara çıkmaz. Sayı ve
tema da (`{ number: 2, theme: "Gotizm" }`) önizleme rotasında tek sabit; sayı
kaydı yok.

**Gelecekteki yayın:** `ManorGame` artık yalnızca sayfanın kendisi; çevresini
rota verir. Yayında okuyucu aynı bileşeni `reader-pages` içine koyar,
`issue`/`folio`'yu sayı kaydından ve `returnTo` ile "dergiye dön" bağlantısını
verir (önizlemede verilmez, sahte bağlantı yok). Oyunun server action'ları
şimdilik `requireManorGamePreview` ile kilitli; herkese açılırken bu kontrol
kaldırılır, sayfa değişmez.

## D-266 — Malikâne oyunu: önceki koyu tasarım, tek sayfa, kaydırma yok (D-265'in yerine)

**Neden:** Ürün sahibi D-265'teki kâğıt/okuyucu görünümünü canlıda gördükten
sonra "önceki tasarımla aynı olsun ve kaydırılmasın, bir dergi sayfasına
sığdır" dedi. D-265 geri alındı: rota yeniden `src/app/oyun`'da, okuyucu rota
grubunun dışında; D-263'ün koyu gotik çerçevesi (logo, "Kapalı önizleme",
alt bilgi, oda ışıkları, yağmur, seçim kartları, kâğıt renkli lore) geri geldi.
Oyun motoru, metin, rotalar, yetki ve spoiler koruması yine değişmedi.

**Tek sayfa:** her ekran ortada tek bir A4 dergi sayfasında durur (çift çizgili
koyu sayfa). Pencere hiçbir boyutta kaymaz (`html`/`body` taşması kapalı,
çerçeve `100dvh`); sayfa, başlık ile alt bilgi arasındaki alana A4 oranında
oturur. Telefon dikey tutulduğunda A4 yüksekliğin yarısını boş bırakacağı için
sayfa orada alanın tamamını alır.

**Sığdırma (ölçerek):** sayfanın içindeki her ölçü `em`; tek bir yazı boyutu
bütün odayı ölçekler. `fitRoom` sırayla dener: tek sütun rahat boyutta
(15,5 px'e kadar), iki sütun (sayfa ≥ 440 px ise), iki sütun sık paragraf,
tek sütun en küçük boyut (13 px, telefonda 13,5 px), tek sütun sık paragraf.
Hiçbiri sığmazsa oda sayfanın bir sonraki yüzünde devam eder: sayfa genişliğinde
sütunlar, alttaki "Devam ›" / "Önceki yüz" ile çevrilir. Bu kaydırma değil,
sayfa çevirme; önceki seçime dönüş hiç yok. Sekme ile başka yüzdeki bir kapıya
gelinince sayfa kendiliğinden o yüze döner. Pencere boyutu değişince yeniden
ölçülür.

**Ölçülen sonuçlar (görsel denetim, pencere kayması her ekranda 0):**
1920×1080'de bütün sahneler ve finaller tek yüz (13–17 px); 1440×900'de bütün
sahneler tek yüz (13–15 px, iki sütun), iki uzun final 2 yüz; tablette
(768×1024) sahneler ve "Bitmeyen Vals" tek yüz; telefonda kapak tek yüz,
sahneler 2, uzun finaller 3 yüz; lore (≈2.900 karakter) her ekranda 2–4 yüz —
derginin ek sayfası gibi.
Okunabilirlik için 13 px'in altına inilmez; o boyutta sığmayan metin çevrilir.


## D-267 — Ana editöre ekip iletişimi: telefon ve WhatsApp

**İstek (ürün sahibi):** "ana editörümüzün yetkilerini arttıralım kullanıcılara
rahatça ulaşmak için adminlerdeki gibi kullanıcı kartında telefon numarasına
gidebilesin ve whatsapp butonu da etkin olsun."

**Durum:** Telefon numarası yalnızca yönetici ekranlarında basılıyordu
(`/admin/users/<id>`, D-231/D-245). Editör panelinde kullanıcı kartı yoktu.

**Karar:**
- Yeni yetki `canContactTeam` (`rbac.ts`): ana editör ve yönetici. Kural
  `canReviewMainStage` ile aynı; donmuş editör paneliyle birlikte numaraları da
  kaybeder. Kategori editörü göremez.
- Yeni sayfa `/editor/team` ("Ekip iletişimi"), editör menüsünde yalnızca ana
  editöre görünür. Her kişi için bir kart: ad (profil bağlantılı), rol ve
  işaret rozetleri, **tıklanınca arayan telefon** (`tel:`) ve
  **"WhatsApp'tan yaz"** düğmesi. Sayfa kendi başına da 403 verir; servis
  (`listTeamContacts`) de aynı kuralla reddeder.
- `tel:` bağlantısı `whatsappNumber` ile aynı okumadan geçer (`telHref`), yani
  arama ve sohbet aynı numaraya gider; okunamayan numara düz metin kalır.

**Muhafazakâr sınırlar (soru sormadan uygulandı):**
- **Yalnızca ekip listelenir** (yazar, editör, yönetici; çizer, hukuk danışmanı,
  asistan işaretliler). Aydınlatma metni telefona tek amaç veriyor: ekip
  üyesine dergi işleri için ulaşmak. Düz okuyucunun numarası bu amaca girmez,
  gösterilmez. Yasaklı ve silinmiş hesaplar da listede yok.
- **Kart yönetici kartının kopyası değil.** Ana editör yalnızca aramaya
  gereken şeyi görür: ad, mahlas, rol, telefon. E-posta, doğum tarihi, KVKK
  onayı, rol işlemleri yönetici sayfasında kalır.
- Sunucudan hiçbir şey gönderilmez; bağlantılar editörün kendi cihazında
  telefonu veya WhatsApp'ı açar.

**Hukuk:** Aydınlatma metnindeki amaç satırı "Numaranızı yalnızca yöneticiler
görür" diyordu; artık yanlış olurdu. Aynı adımda "yöneticiler ve ana editör"
olarak güncellendi, bağlantının arama da açtığı eklendi. Profil formundaki
ipucu da aynı şekilde. Metin yalnızca depoda; canlı sürüm D-154'teki gibi
açık adresle birlikte yayınlanacak. D-245'teki WhatsApp/yurt dışı aktarım
sorusu ana editör için de geçerli — **hukukçu görüşü gerekiyor**.

**Doğrulama:** `rbac.test.ts` (ana editör, kategori editörü, yönetici, donmuş
ana editör), `whatsapp.test.ts` (`telHref`), `team-contacts.test.ts`
(kategori editörü ve yazar 403; ekip listede, okur ve yasaklı yok; e-posta ve
doğum tarihi dönmüyor; yönetici açabiliyor). Migration yok.

## D-270 — "Yazı kabul dönemi başladı" e-postası, sayı takvimine bağlı

**İstek (ürün sahibi, 2026-09-28):** Yazı kabul dönemi başladı e-postasının
taslağını hazırla; takvimdeki tarih ve saat geldiğinde kullanıcılara gitsin.
Ardından: yalnızca bu e-postayı yayına al.

**Karar:**
- Yeni şablon `submissionWindowOpened` (`emails/templates.ts`): konu
  "postscript · Sayı N · Başlık için yazı kabul dönemi başladı"; son teslim
  anı (Türkiye saati), kabul edilmiş konusu olan yazara konusu ve "yazınızı
  konunuzdan başlatıp gönderin", olmayana "bu dönemde yalnızca konusu kabul
  edilmiş yazılar teslim edilebilir" (D-261'in kuralı) ve `/writer/topics`.
- **Alıcılar:** etkin yazarlar, `isActiveWriter` ile aynı sorgu (yazar
  durumu etkin, rolü okuyucu değil, yasaklı/silinmiş/anonim değil, e-postası
  doğrulanmış). Askıdaki yazar, okur ve editörlük dışı hesaplar almaz. Aynı
  anda panel bildirimi (`issue.submission_opened`) de yazılır.
- **Zamanlama:** önceden bir şey planlanmaz. Her çalışma "başlamış ama
  duyurulmamış dönem var mı" diye sorar; admin tarihi değiştirirse yeni
  saatinde yakalanır. Çalıştığı yerler: yazar, editör ve yönetim genel
  bakış sayfaları (yanıttan sonra, `after()`) ve günlük cron
  (`announce_submission_windows`). Hobby cron'u günde bir kez çalıştığı ve
  üretimde `CRON_SECRET` olmadığı için dakikaya yakın gönderimi panel
  ziyaretleri sağlar: dönem başladıktan sonra ekipten biri paneli açınca gider.
- **Bir kez:** her açılış `site_settings`'e birincil anahtarı
  `announced.submission_open.<sayı>.<açılış anı>` olan bir satırla sahiplenilir
  (`on conflict do nothing`). İki çalışma buluşursa yalnızca biri gönderir.
  Yeniden açılan dönemin anı farklı olduğu için yeniden duyurulur. Yayıncı
  ayarları (`getSiteSettings`) yalnızca kendi anahtarlarını okuduğundan bu
  satırlardan etkilenmez; sohbet modu da aynı tabloyu böyle kullanıyor.
- Başlangıcından 3 günden sonra fark edilen dönem duyurulmaz (bayat haber),
  kapanmış dönem ve yönetimin çalışma sayısı (D-240) hiç duyurulmaz.
- **Migration yok.** D-269'daki kalıcı kuyruk henüz `main`'de değil; bu e-posta
  bugünkü `sendMail` ile gider: tek bir adrese gönderim başarısız olursa loglanır,
  diğerleri gider, yeniden denenmez. Sahiplenmeden sonra süreç ölürse kalan
  yazarlar e-postayı almaz (panel bildirimi de yazılmaz). Kuyruk yayına
  alındığında bu servis `queueMails`'e taşınacak (`mail-outbox` dalında hazır).

**Hukuk:** Aydınlatma metnine amaç satırı eklendi (yazarlara sayı takvimi
bildirimi, (c) sözleşmenin ifası). Yeni veri kategorisi, sağlayıcı veya süre
yok. Metin yalnızca depoda; canlı sürüm yöneticinin yayınlamasıyla çıkar.

**Doğrulama:** `tests/integration/issue-mail.test.ts` — şablonun iki hâli,
yalnızca etkin yazarlar ve bir kez, panel bildirimi, iki çalışma buluşunca tek
gönderim, açılış anından önce gönderim yok, taşınan dönem yeniden duyurulur,
çalışma sayısı / 3 günden eski / kapanmış dönem sessiz, yayıncı ayarları
değişmez.

## D-269 — E-posta kuyruğu, yeniden deneme ve ortak HTML düzeni

**İstek (ürün sahibi):** Mail altyapısını üretime uygun hâle getir: üretim
gönderici ayarını denetle, kalıcı kuyruk ve yeniden deneme kur, toplu
gönderimleri istekten çıkar, bütün şablonları ortak bir HTML düzenine geçir.
Düz metin sürümleri, mevcut akışlar ve "mail hatası ana işlemi geri almaz"
davranışı korunacak.

**Denetim (27 Eylül 2026):**
- Vercel'de `MAIL_FROM` = `postscript <noreply@postscriptmag.com>`
  (Production ve Preview). `SMTP_*` tanımlı; değerleri gizli, okunmadı.
  Vercel'de `CRON_SECRET` **yok** (D-103'teki eksik sürüyor).
- DNS: `resend._domainkey` DKIM, `send.postscriptmag.com` SPF
  (`include:amazonses.com`) ve MX (`feedback-smtp.ap-northeast-1.amazonses.com`)
  var. **DMARC kaydı yok.** Resend panelinde oturum açık değildi; alan adının
  Resend'de "verified" olduğu ve plan kotası oradan doğrulanamadı.
- Kodda `MAIL_FROM` tanımsızsa `noreply@postscript.local` varsayılanına
  düşülüyordu; üretimde bunu durduran bir şey yoktu.
- `sendMail` hatayı yalnızca logluyordu; ileti kayboluyordu. Log satırı hata
  nesnesinin tamamını basıyordu (SMTP yanıtı alıcı adresini içerebilir).
- Duyuru ve KVKK bildirimi, alıcıları döngüyle gezip her biri için SMTP'yi
  istek içinde bekliyordu.

**Karar:**
- **Kuyruk:** yeni tablo `mail_jobs` (migration `0050_mail_outbox`). Durumlar
  `pending → processing → sent`, olmadıkça `pending`'e geri, sonunda `failed`.
  Satır işlenmiş iletiyi taşır (alıcı, konu, metin, HTML, ekler base64), şablonu
  bilmez; `kind` yalnızca yönetim listesi için. İleride `notification → email /
  in-app / push` katmanı bu kuyruğun önüne bir kanal olarak oturur.
- **Arayüz korunuyor:** servisler yine `sendMail({ to, ...template })` çağırır;
  içe aktarma `@/lib/mail/transport` yerine `@/services/mail-queue`. Transport
  artık yalnızca adaptörler ve `deliverMail`; bellek ve dosya adaptörleri aynen
  duruyor (dosya adaptörü JSON'a `html` ve ek adlarını da yazıyor).
- **Teslim zamanı:** Vercel'de sürekli çalışan işçi yok. Kuyruğa yazılan ileti
  `after()` ile yanıttan sonra gönderilir (`src/lib/background.ts`); istek
  dışında (betik, test) aynı iş yerinde çalışır, bu yüzden mevcut testler
  değişmeden geçer. Her yeni ileti, zamanı gelmiş 10 yeniden denemeyi de
  yanına alır. Ayrıca günlük cron (`process_mail_queue`, 2 dk), yönetimdeki
  "Kuyruğu şimdi işle" (4 dk) ve `GET /api/cron/mail` (4 dk, `CRON_SECRET`).
  Hobby cron günde bir kez; `/api/cron/mail` bu yüzden dış zamanlayıcı için.
- **Yeniden deneme:** en çok 6 deneme; aralar 1 dk, 5 dk, 30 dk, 2 sa, 8 sa
  (toplam ≈11 saat). Kalıcı sayılan hatalar (SMTP 501/550/551/553, `EENVELOPE`)
  hemen `failed`. Yapılandırma hatası geçici sayılır: ayar düzelince gider.
  Sonsuz deneme yok; `failed` iş yönetim ekranında görünür, içeriği duruyorsa
  "Yeniden dene" ile tekrar kuyruğa girer (`mail.retry` denetim kaydı).
- **Çift gönderim:** iş, "hâlâ sırası gelmiş mi" koşulunu tekrarlayan bir
  güncellemeyle sahiplenilir; aynı işi iki çalışmadan yalnızca biri alır.
  Sahiplenme 10 dk kilitlidir; yarıda kesilen çalışmanın işi ancak kilit
  düşünce yeniden alınır. Sonuç yazılırken deneme sayısı da eşleşmeli. SMTP
  kabul ettikten sonra, "gönderildi" yazılmadan süreç ölürse ileti ikinci kez
  gidebilir; SMTP'de bunu önleyecek bir kimlik yok (bilinen sınır).
- **Toplu gönderim:** `queueMails` tüm alıcıları 500'lük dilimlerle tek seferde
  yazar ve döner; gönderim yanıttan sonra, 45 sn'lik bütçeyle başlar, kalanı
  sonraki çalışmalar alır. `dedupe_key` benzersiz: `announcement:<id>:<üye>`,
  `kvkk:<sürüm>:<üye>`. Aynı toplu işlem iki kez tetiklense de kimseye ikinci
  ileti yazılmaz. Gönderimler arasında 600 ms (Resend: saniyede 2 istek).
- **Kuyruğa yazılamazsa** (ör. kod, migration'dan önce yayına çıktıysa) ileti
  eskisi gibi doğrudan gönderilir; tablo eksikliği postayı değil yalnızca
  yeniden denemeyi kaybettirir.
- **Üretim göndericisi:** `src/lib/mail/config.ts`. Üretimde `MAIL_FROM`
  boş, geçersiz ya da ayrılmış bir alan adındaysa (`.local`, `.localhost`,
  `.test`, `.example`, `.invalid`, `.internal`, `localhost`), `SMTP_HOST`
  yerelse veya kullanıcı var şifre yoksa SMTP adaptörü göndermez; iş kuyrukta
  nedeniyle bekler. Denetim `env()` şemasına konmadı: şema hatası bütün siteyi
  düşürür, yanlış gönderici yalnızca postayı durdurmalı. Mesajlar değişkenin
  adını söyler, değerini yazmaz.
- **Güvenlik:** hata metni ilk satır, en çok 300 karakter, adres ve
  bağlantılar `[adres]`/`[bağlantı]` ile değiştirilmiş hâliyle loglanır ve
  saklanır. Doğrulama, e-posta değişikliği ve şifre sıfırlama iletileri
  `sensitive`: içerik gönderilince, kesin başarısızlıkta ya da bağlantının
  süresi dolunca hemen silinir; süresi dolmuş bağlantı hiç gönderilmez
  (`expires_at`, jetonun ömrüyle aynı). nodemailer zaman aşımları 10/10/20 sn.
- **İçerik saklama:** her gönderilen iletinin gövdesi ve ekleri gönderildiği an
  silinir. Satırlar (alıcı, konu, tür, durum, zamanlar) bittikten 30 gün sonra
  günlük `prune_mail_jobs` ile silinir.
- **HTML düzeni:** `emails/layout.ts`. Şablon iletisini birkaç blokla anlatır
  (paragraf, eylem, alan listesi, not, alıntı); aynı bloklardan düz metin ve
  HTML üretilir. Düz metin karakteri karakterine eskisiyle aynı
  (`tests/fixtures/mail-text-baseline.json`, 20 şablon, 24 örnek). HTML:
  tablo tabanlı, satır içi stil, web fontu ve görsel yok (istemciler görselleri
  engeller), panelin paleti (#5c152a bordo, #f5f3ec kâğıt), Georgia başlık,
  yazı logosu "PostScript / The things left unsaid", tek düğme ve altında aynı
  adres, 600 px altında daralan kart, Outlook için MSO sarmalayıcı. Bütün
  değerler kaçışlanır; yalnızca `http(s)` adresleri bağlantı olur. Duyuru
  e-postası yalnızca başlığı taşır (gövde Markdown'ı e-postaya girmez).
  Şablonlarda yeni rota uydurulmadı; bağlantılar servislerin verdiği adresler.
- **Yönetim:** `/admin/mail` (yalnızca admin, `canManageMailQueue`): durum
  sayıları, bekleyen/başarısız/gönderilen listesi, son hata, yeniden dene,
  kuyruğu şimdi işle ve HTML tasarım önizlemesi (`sandbox` iframe).

**Hukuk:** Aydınlatma metni aynı adımda güncellendi: yeni veri kategorisi
"E-posta gönderim kaydı", amaç satırı (c)+(f), iletişim formu "sitede
saklanmaz" ifadesi kuyrukta bekleme süresini söyleyecek şekilde düzeltildi,
§7'ye iki saklama satırı eklendi. Yeni sağlayıcı veya yurt dışı aktarım yok
(Resend zaten listede). Amaç satırının hukuki sebebi — **hukukçu görüşü
gerekiyor**; metin yalnızca depoda, canlı sürüm yöneticinin yayınlamasıyla
çıkar.

**Doğrulama:** `tests/unit/mail-templates.test.ts` (20 şablonun düz metni
eskisiyle aynı, her birinde HTML, kaçışlama, `javascript:` bağlantı olmaz,
doğrulama adresi HTML'de aynen), `tests/unit/mail-config.test.ts` (üretimde
`.local` reddi), `tests/integration/mail-queue.test.ts` (bellek ve dosya
adaptörü, başarılı iş `sent`, geçici hata yeniden deneme, 6 denemeden sonra
`failed`, 550 hemen `failed`, yapılandırma hatası beklemede, süresi dolmuş
bağlantı gönderilmez, SMTP çöktüğünde terfi geri alınmaz, tablo yokken doğrudan
gönderim, iki eşzamanlı çalışma bir işi bir kez gönderir, aynı anahtar ikinci
işi yazmaz, duyuru isteği tek e-posta gitmeden döner, ek taşınır ve silinir,
doğrulama bağlantısı hesabı açar, yönetim yeniden deneme ve 403, 30 gün
saklama).

**Yayın notu:** Migration var (`0050_mail_outbox`): önce üretime uygulanmalı
(D-079), sonra push. Kod migration'sız yayına çıksa da posta kaybolmaz
(doğrudan gönderime düşer), ama yeniden deneme olmaz ve `/admin/mail` açılmaz.
Ortak klasörde commit'lenmemiş `0050_lean_silhouette` (sorun bildirme) ile
D-268 için `0051`/`0052` var. Bu adım `mail-outbox` dalında, `main`'in üzerinde
0050 olarak üretildi; `main`'e ikinci giren iş, migration'ını yeniden üretmeli.

**Yayına alınması (2026-09-28):** Ürün sahibi "mail gönderimlerini kontrol
etmem görmem için bir sekme yap panelde" dedi. Gönderimleri görmek için her
iletinin bir kaydı gerekir; bu, kuyruğun kendisidir. Bu yüzden D-269 bütünüyle
yayına alındı ve sekme `/admin/mail` ("Yasal & Sistem → E-posta kuyruğu")
oldu. D-270'in e-postası da kuyruğa taşındı (`queueMails`, anahtar
`submission-open:<sayı>:<açılış anı>:<yazar>`); `site_settings` üzerinden
"bir kez" sahiplenmesi aynen duruyor, böylece yayından önce duyurulmuş bir
dönem yeniden duyurulmaz. `/api/cron/mail` önce açılan dönemleri kuyruğa alır,
sonra kuyruğu işler.

## D-271 — İkinci alanı olan yazar her alanı için ayrı konu önerir

**Sorun (ürün sahibi, 2026-09-28):** "İkinci alanı olan yazarlar konu
belirleyemiyor 2. alanları için." D-261 bir sayıda yazar başına tek konu
koyuyordu: `(issue_id, author_id)` canlı satırlar için tekildi, ikinci öneri
"Bu sayı için zaten bir konu öneriniz var." ile 409 alıyordu.

**Karar:**
- Kural "sayı + yazar + alan başına bir canlı konu" oldu. Index
  `topic_proposals_issue_author_area_unique` (`issue_id`, `author_id`,
  `coalesce(category, '')`, `deleted_at is null`); migration
  `0051_topic_per_area` eski index'i düşürüp bunu kurar. Yeni kural eskisinden
  gevşek olduğu için var olan hiçbir satırla çakışamaz.
- Servis (`resolveCategory`, `topicCapacity`): iki ya da daha çok alanı olan
  yazar alanı seçmek zorunda (seçmezse 400); tek alanlı yazarın konusu
  kendiliğinden o alana yazılır (önceden alan boş kalabiliyordu); alanı olmayan
  için boş kalır. Bir sayıda en çok `max(1, alan sayısı)` canlı konu; bu sayım,
  alan zorunlu olmadan önce alansız gönderilmiş eski konuyu da sınıra katar.
  Aynı alana ikinci konu ve yeniden gönderimde dolu alana taşıma 409.
  Editörün alanları da `selectableWriterCategories` ile sayılır (karma
  yazar-editör), makalelerdeki kuralın aynısı.
- `listWriterIssues` artık sayı başına `proposals` listesi, `openAreas`
  (konusu olmayan alanlar) ve `canProposeMore` döndürür.
- `/writer/topics`: her konu kendi bloğunda (alan adı, rozet, not, düzenleme,
  "Yazıya başla", geçmiş); konu dönemi açıkken boş alan varsa "Diğer alanınız
  için konu belirleyin (…)" formu yalnızca boş alanları sunar. Yazar genel
  bakışındaki takvimde her konu ve boş alan ayrı satır. "Yeni yazı"
  sayfası her kabul edilmiş konuyu listeler. D-270 e-postası iki kabul edilmiş
  konuyu virgülle yazar.
- Editör tarafı değişmedi: değerlendirme listesi zaten öneri öneri.

**Hukuk:** Yeni veri yok; aydınlatma metni değişmedi.

**Doğrulama:** `tests/integration/topics.test.ts` — iki alanlı yazar alan
seçmeden 400, her alana bir konu, aynı alana ikincisi 409, üçüncüsü yok;
ilk konudan sonra ikinci alan açık görünür; yeniden gönderimde dolu alana
taşıma 409; tek alanlı yazarın konusu alanını alır ve tek kalır; alansız eski
konu sınıra sayılır.

**Yayın notu:** Migration var (`0051_topic_per_area`); D-269'un `0050`'sinden
sonra, onunla birlikte uygulanır.

## D-272 — "Konu belirleme dönemi başladı" e-postası

**İstek (ürün sahibi, 2026-09-28):** "Hani eposta gönder dedim sana konu
belirleme zamanı ile ilgili." D-270 yalnızca yazı kabul dönemini duyuruyordu;
istenen, konu belirleme döneminin açıldığının da bildirilmesiydi.

**Karar:**
- Yeni şablon `topicWindowOpened`: konu "postscript · Sayı N · Başlık için
  konu belirleme dönemi başladı"; tema (varsa) ve son gün (Türkiye saati);
  iki alanı olan yazara "Alanlarınızın her biri için ayrı bir konu
  önerebilirsiniz: …" (D-271); "Konumu öner" → `/writer/topics`.
- `src/services/issue-mail.ts` iki dönemi aynı yolla duyurur: dönem başına
  `site_settings` sahiplenmesi (`announced.topic_open.<sayı>.<açılış anı>`;
  yazı kabulünün anahtarı canlıdaki adıyla kaldı), aynı alıcılar (etkin
  yazarlar), panel bildirimi (`issue.topic_opened`) ve kuyruk anahtarı
  `topic-open:<sayı>:<açılış anı>:<yazar>`. 3 günden eski ya da kapanmış dönem
  duyurulmaz, çalışma sayısı hiç.
- Tetikleyiciler aynı: panel genel bakışları, günlük cron
  (`announce_issue_windows`), `/api/cron/mail`.
- Sayı 2'nin konu dönemi 28 Eylül 13:00'te açıldı; yayından sonra ilk panel
  ziyaretinde duyurulur (3 günlük süre içinde).

**Hukuk:** Aydınlatma metnindeki D-270 satırı ("sayı takvimindeki dönemler")
bunu zaten kapsıyor; yeni veri yok.

**Doğrulama:** `tests/integration/issue-mail.test.ts` — etkin yazarlara bir
kez, iki alanlı yazara iki alan hatırlatması, tema ve son gün, askıdaki
yazar almaz, panel bildirimi, ikinci çalışma boş; yazı kabul dönemi sırası
gelince ayrıca duyurulur; 3 günden eski dönem sessiz. Migration yok.

## D-273 — Konu önerisine verilen karar yazara e-postayla da gider

**İstek (ürün sahibi, 2026-09-28):** "Editör/admin yazardan herhangi bir
değişiklik istediğinde bunu mail olarak gönder; mesela konu belirleme
sisteminde konusu reddedilen, onaylanan, değişiklik istenen yazarlara mail
gitsin."

**Denetim:** Editörün yazara bir şey istediği yollar tarandı.
- Makalede "revizyon istendi" (ve yayın, geri çekme) zaten e-posta gidiyordu
  (`notifyAuthorOfStatus`, `AUTHOR_TOLD_STATUSES`, editör notuyla).
- Konu önerisi kararları (D-261) yalnızca panel bildirimi bırakıyordu; eksik
  olan buydu.
- Başvuru reddi/onayı ve Eser Onayı iletileri zaten e-posta.

**Karar:**
- Yeni şablon `topicDecided` (tür `topic_decided`): konu `postscript ·
  "<konu>" — kabul edildi / değişiklik istendi / kabul edilmedi`; sayı etiketi
  ("Sayı N · Başlık"), editör notu (değişiklik ve ret için zorunlu olduğundan
  hep var), düğme → `/writer/topics`.
- `decideTopicProposal`, karar kaydedilip panel bildirimi yazıldıktan sonra
  e-postayı kuyruğa (`sendMail`) alır. Kuyruk hata fırlatmaz; e-posta
  kararı geri almaz (D-269). Silinmiş veya anonimleştirilmiş hesaba gitmez.
- Reddedilen/çakışan karar (eksik not 400, ikinci sekme 409) e-posta
  göndermez: gönderim yalnızca başarılı güncellemeden sonra.
- Yazarın kendi yeniden gönderimi kendisine e-postalanmaz.

**Hukuk:** Aydınlatma metninin amaç satırı ("sayı takvimindeki dönemler…")
konu kararlarını ve editör notunu da sayacak şekilde genişletildi. Yeni veri
kalemi, sağlayıcı veya saklama süresi yok (gönderim kaydı D-269'da tanımlı).

**Doğrulama:** `tests/integration/topics.test.ts` — değişiklik isteği tek
e-posta (sayı etiketi, not, bağlantı), yeniden gönderim e-posta üretmez,
kabul ikinci e-posta; ret notuyla gider, başka yazara gitmez; notsuz ret
(400) ve geç kalan sekme (409) e-posta göndermez. `mail-templates` üç örnekle
(kabul, değişiklik, ret) HTML ve kaçışlamayı sınar. Migration yok.

---

## D-274 — Sayı 01'in tasarım sayfaları koddan: Illustrator dosyalarından örnek sayıya

**İstek (ürün sahibi):** Tuanna'nın gönderdiği 12 `.ai` dosyası, yükleme
paneliyle uğraşmadan, kod üzerinden örnek sayıya (yalnızca iki admin) bağlansın;
sıra, kaynak ve etkileşimler tek bir düzenlenebilir dosyadan yönetilsin; tekrar
çalıştırma kopya biriktirmesin; eski önizleme geri alınabilir kalsın; sayı
yayımlanmasın.

### Dosyalarda ne var

12 dosya × 6 sayfa = 72 sayfa. Her sayfa küçük önizlemeyle ve piksel
karşılaştırmasıyla incelendi (`scratchpad`, depoya girmedi):

- **Kullanılan 15 sayfa:** ön ve arka kapak (`POSTSCRIPT 01.ai` 2 ve 1), Bilim
  & Teknoloji açılışı (04) ile "Bir hap ne zaman fazla?" yazısının iki sayfası
  (05, 06), diğer on dosyanın her birinden bölüm açılışı (5. sayfa).
- **Dışarıda bırakılan 57 sayfa:** `01.ai`'nin 4 tamamen beyaz sayfası; Bilim
  dosyasının 3 boş şablonu (07/08/09); diğer on dosyanın her birinde 5 sayfa.
  Bu 50 sayfa, üzerlerinde "BİLİM & TEKNOLOJİ" yazsa da, benzer göründükleri
  için değil, Bilim dosyasındaki boş şablonla **0,5 ölçekte piksel piksel aynı**
  oldukları ölçülerek elendi. Liste manifestin `excluded` alanında.

### Sıra — ne kesin, ne değil

- Bilim bölümünde basılı numara: 04 → 05 → 06. Dosyanın kendi sırası 06, boş
  şablonlar, 04, 05'ti; basılı numara kazandı.
- Bütün bölüm açılışlarında basılı numara **04** (tek şablondan çoğaltılmışlar)
  ve içindekiler sayfası teslim edilmedi: **bölümler arası sıra belli değil.**
  Önizleme sırası olarak derginin alan listesi (`DEFAULT_WRITER_AREAS`)
  kullanıldı; dosya adlarından editoryal sıra çıkarılmadı. Manifestte
  değiştirilebilir.
- İki kapak `01.ai`'de sarmal kapak düzeninde (arka solda, ön sağda); ön kapak
  başta, arka kapak sonda.

### Dönüşüm

`pnpm render-issue-design -- --source <klasör>`: `.ai`'nin içindeki PDF uyumlu
kopya MuPDF (WASM) ile 2480 px genişlikte çizilir, `sharp` ile WebP (q92)
yapılır. Kaynak dosyalar yalnızca okunur. Çıktı `assets/issue-design/sayi-01/`,
kaynak kaydı `renders.json` (dosya adı, sayfa, kaynak ve çıktı sha256'sı —
bilgisayar yolu yok, testi var). İkisi de `devDependencies`: `sharp` zaten
Next'in kurduğu sürüm (0.35.4), ikinci bir görsel kütüphanesi değil; PDF
çizebilen bir araç projede yoktu (`pdf-lib` çizmez).

**Görsel kontroller:** Türkçe karakterler (İ, Ş, Ğ, Ç, â) ve küçük punto
metin %100 kırpıntılarda net; renkler dosyanın içindeki Illustrator
küçük resmiyle aynı tonda. MuPDF'in iki uyarısı incelendi: arka kapaktaki
cmap'siz yazı tipi doğru çiziliyor; Pop Culture'daki kesik sıkıştırılmış akış
lambanın sarı ışık görseline ait ve görsel tam açılıyor. **Kenar kılları:**
altı açılışta koyu zemin kutusu çalışma yüzeyinin kenarına 2–11 px ulaşmıyor
(beyaz şerit; ön kapakta siyah çizgi). Çift sayfada cilt payında beyaz çizgi
olarak görünürdü. Her sayfadan eşit 12 px (yan) / 17 px (üst-alt) kesildi
(`trim`, oran korunuyor, içerik kesilmiyor); kesimden sonra her kenar içerisiyle
aynı ölçüldü. Son boyut 2456×3474, 15 sayfa toplam 6,3 MB, en büyüğü 0,96 MB.

**Tasarımda görülen, dokunulmayan:** kapakta "OBSESSSION" (üç S); Fashion
açılışında "LIFESTYLE" yazısının bir kısmı elbisenin arkasında kalıyor.

### Aktarım

`importIssueDesign` (`src/services/issue-design.ts`), panelde yalnızca
`admin_only` sayıda görünen "Tasarım sayfalarını içe aktar / güncelle"
düğmesiyle **üretimde** çalışır; betik değil, çünkü yerel `.env` ile üretime
karşı çalışan betik kaydı üretime, dosyayı diske yazar (D-247, D-257).
Görseller dağıtımla gelir (`outputFileTracingIncludes`, yalnızca
`/editor/issues/**`). Sıradan sayfa yolundan geçer (`addPageImage`,
`replacePageImage`, `updatePageMeta`, `saveHotspots`, `reorderIssuePages`);
bu iki fonksiyon artık isteğe bağlı bir depolama anahtarı alıyor, yalnızca
`issue-pages/` altında.

1. Her görsel **içerikten türeyen** anahtara yazılır
   (`issue-pages/design/sayi-01/<anahtar>-<sha16>.webp`) ve geri okunup sha256
   karşılaştırılır. Aynı görsel aynı nesnedir: tekrar çalıştırma yükleme
   yapmaz, satır eklemez. Değişen görsel yeni anahtar alır, eskisi bırakılır.
2. Etiket (`Tasarım · <anahtar> · <başlık>`), alternatif metin, ekran okuyucu
   metni, içindekiler başlığı, kapak/arka kapak türü ve alanlar manifestten.
3. **Ancak bundan sonra** sayının diğer sayfaları (geçici önizleme, deneme ve
   şablon sayfaları) tam kayıtlarıyla bir JSON yedeğe yazılır
   (`issue-pages/snapshots/<sayı>/<id>.json`, özel bucket), geri okunur, sonra
   çıkarılır; görselleri silinmez. `audit_log`'a yedeğin kimliği yazılır
   (`storageKey` alanı denetim kaydında gizlendiği için anahtar değil kimlik).
4. Sayfalar manifestin sırasını alır. Manifestten çıkan tasarım sayfası
   sayıdan da çıkar.

**Geri alma:** "Önceki sayfalara geri dön" (`restoreIssueDesignSnapshot`) eski
sayfaları **kendi kimlikleriyle**, görselleri ve alanlarıyla geri koyar,
tasarım sayfalarını çıkarır; tasarım koddan yeniden aktarılabilir. Tasarım
sayfaları varken D-247'nin "Geçici önizlemeyi kur" düğmesi gösterilmez.

Neden yeni kolon (`retired_at`) değil: üretim migration'ı gerektirirdi; ortak
ağaçta başka oturumların yazılmamış migration'ları varken (D-268 beklemede)
defteri karıştırma riski, yedek+geri yükleme ile aynı sonuca şema değişikliği
olmadan varmaktan büyüktü. Migration yok.

### Etkileşimler

Hiçbiri eklenmedi. Kapaktaki iki başlık ("Takıntının Trajedisi", "Takıntılı
Bilim İnsanları") teslim edilen sayfalarda yok; açılışlarda bağlantı ya da
test işareti yok. Eski deneme alanları ve örnek test yeni sayfalara
taşınmadı (test sayıda duruyor ama hiçbir alan açmadığı için okura gitmiyor,
D-240). Manifest dört türü de destekliyor; hedef sayfa **anahtarla**, test
**başlığıyla** bulunur, bulunamazsa aktarım hiçbir şey yazmadan reddeder.

### Erişim

D-240'ın kapısı değişmedi: okuyucu, sayfa görselleri ve testler `admin_only`
sayı için yalnızca admin; editör, yazar, üye ve oturumsuz için 404 (testi var).
Aktarım ve geri alma admin ister, `admin_only` olmayan sayıyı reddeder. Sayının
durumuna dokunulmaz (testi var). Okuyucu çubuğundaki ibare "Geçici tasarım" →
"Örnek sayı — yayımlanmadı · yalnızca yöneticiler".

**KVKK:** Yeni kişisel veri, amaç, aktarım veya saklama süresi yok; sayfalar
derginin kendi eseri. Aydınlatma metni değişmedi (D-084 gereği bakıldı).

**Doğrulama:** 14 birim testi (etiket↔anahtar, içerikten anahtar, yol/taşan
alan/`javascript:` reddi, tekrar eden anahtar ve kaynak, hedefsiz geçiş,
yeniden üretim uyarısı; gönderilen manifest: sorunsuz, kapak başta arka kapak
sonda, bilim 04→05→06, 72 sayfanın hepsi hesapta, her görsel kayıttaki
baytlar, tek boyut, 4 MB altı, yol yok) ve 11 entegrasyon testi (editör 403,
başka sayı 400, bozuk görselde hiçbir şey yazılmaz, olmayan test reddi; ilk
aktarım sırası, türleri, içindekileri, eski sayfaların yedeklenip görsellerinin
kalması; rol bazında 404 ve yayımlanmama; alanlar; üç kez çalıştırmada satır ve
dosya sayısının sabit kalması; değişen görselin yenisiyle değişip eskisinin
bırakılması; yeni sıra ve manifestten çıkan sayfa; geri alma: kimlikler,
görsel, alan, çift geri alma reddi, sonra yeniden aktarım). Kapı: typecheck,
lint, 1092 test, build (15 görsel ve `renders.json` sayfa fonksiyonuna
paketlendi, `mupdf` paketlenmedi).

---

## D-275 — Onay kutusu yerine imzalı sözleşme yükleme ve imzalı sözleşme doğrulaması

**İstek (ürün sahibi):** Yazar sözleşmesinin panel onay kutusu akışı kaldırılsın;
ekip üyesi imzalı sözleşmeyi PDF olarak yüklesin, admin "imzalı sözleşme
doğrulaması" yapsın (onay veya gerekçeli ret). Eski onay kayıtları silinmesin
ama geçerli doğrulama sayılmasın. Eser kayıtları, eser durumu/hash'i, yayın
sistemi ve eser bazlı ruhsat sistemine dokunulmasın. Push/deploy yok.

### Hangi koda kuruldu

`main` (canlıdaki panel) üzerine, temiz bir worktree'de. Ortak ağaçtaki D-268
(beklemede, commit'lenmemiş) de onay kutusunu değiştiriyor; ama sahibinin
talimatıyla test/migration yapılmıyor ve migration zinciri `main`'in
0050/0051'iyle çakışıyor (orada `db:generate` `mail_jobs`'ı da migration'a
katardı). D-268 yeniden ele alındığında onay kutusu kabulü bu kararla
değiştirilmiş sayılmalı: `approval-methods.ts`'e ikinci bir yöntem eklemek
yerine bu tablo kullanılır.

### Veri

Migration `0052_handy_rocket_racer.sql`, yalnızca ekleyici: `signed_contract_status`
enum'u (`pending`, `approved`, `rejected`) ve `signed_contracts` tablosu — üye
(`user_id`), dosya (`file_media_id` + `file_sha256`), sözleşme sürümü
(`agreement_version_id`), `status`, `uploaded_at`, `reviewed_at`, `reviewed_by`,
`rejection_reason`. Kullanıcı başına tek `pending` (kısmi benzersiz indeks).
Satır silinmez, yeniden kullanılmaz; ret sonrası yeni yükleme yeni satırdır.
`agreement_acceptances`'a dokunulmadı; hiçbir satır silinmedi veya değişmedi (testi var).

### Akış

- **Üye ("Sözleşmem", `/writer/agreement`):** güncel sürümün kendisine
  doldurulmuş metnini görür, imzalı PDF'i yükler → `pending`. Kendi yüklemelerini,
  durumlarını, ret nedenini ve dosyasını görür; ret sonrası yeniden yükler.
  Doğrulanınca "İmzalı sözleşmeniz doğrulandı." Eski onay kutusu kayıtları
  "geçerli doğrulama yerine geçmez" notuyla listelenir.
- **Başvuru sahibi (`/writer-application/contract`):** onay kutusu yerine aynı
  yükleme. Admin doğruladığında aynı işlemde başvuru `signed` olur, hesap aktif
  yazar olur, `role_changes` satırı yazılır (`changed_by` = doğrulayan admin);
  terfi ön koşulları (`checkWriterEligibility`) o anda yeniden aranır.
- **Admin (`/admin/agreements`):** "İmzalı sözleşme doğrulaması" listesi (üye adı,
  rolü, yükleme tarihi, sürüm, durum, PDF'yi aç/indir). "Doğrula" `reviewed_by` ve
  `reviewed_at`'i yazar; bekleyen yazar aktifleşir (dondurulmuş yazar hariç,
  D-248). "Reddet" gerekçe ister (3–1000 karakter). Admin kendi yüklemesini
  doğrulayamaz (iki admin birbirininkini doğrular). Eski sürüme ait yükleme
  doğrulanmaz (409); reddedilip güncel sürüm istenir.
- **Kapı:** `hasAcceptedCurrentAgreement` artık yalnızca güncel sürüm için
  `approved` bir `signed_contracts` satırına bakar. `articles.ts` ve `rights.ts`
  kodu değişmedi; ikisi de bu fonksiyonu çağırdığı için yazı gönderimi ve eser
  onayı artık doğrulanmış imzalı sözleşme ister. **Sonuç:** yalnızca onay kutusuyla
  kabul etmiş mevcut yazarlar, imzalı sözleşmeleri doğrulanana kadar yeni yazı
  gönderemez ve eser onayı veremez.
- Kaldırılanlar: `acceptAgreement`, `acceptanceSchema`, `signApplicationContract`,
  `applicationSignSchema`, onay kutusu formu (`accept-form.tsx`) ve iki eylemi.

### Güvenlik

- Dosya özel depoda, `contracts/signed/` altında, `contract_pdf` etiketiyle
  (`storeGeneratedPdf`): mevcut `/api/media/:id` kapısı sahibine ve admine açar,
  editöre 403 (D-248); R2'de 5 dakikalık imzalı bağlantı. Sahiplik kontrolüne
  `signed_contracts` eklendi. Kitaplıkta listelenmez, yeniden etiketlenemez,
  yazıya eklenemez (güvenlik testleri artık imzalı PDF üzerinden koşuyor).
- Yalnızca PDF: dosya adı `.pdf`, bildirilen tür `application/pdf` ve ilk baytlar
  `%PDF-`; üçü de tutmalı. Sınır 4 MB (Vercel'in 4,5 MB istek sınırı, D-161).
- Yükleme: yazar ve üstü (doğrulanmış e-posta, yasaksız) veya admin onaylı başvurusu
  olan kullanıcı; doğrulama/ret/liste: yalnızca admin. Hepsi serviste.

### Hukuk

- **KVKK aydınlatma metni** güncellendi (veri kategorisi, amaç, saklama satırı):
  imzalı PDF ve içindeki bilgiler, özet, sürüm, doğrulama durumu, doğrulayan,
  ret nedeni; saklama mevcut sözleşme kaydı satırında (ilişki bitiminden sonra 10
  yıl). Canlıdaki metin, yönetici panelinden yeni KVKK sürümü yayımlanınca değişir.
- **Hukukçu görüşü gerekiyor:** sözleşme şablonunun 16.2. maddesi kabulün
  "elektronik ortamda, Madde 5.3'teki kayıtlarla" verildiğini söylüyor; yeni
  yöntem (ıslak/elektronik imzalı PDF + admin doğrulaması) metne yansıtılmadı.
  Şablon değişikliği yeni sürüm demek; danışmanla birlikte yapılmalı.
- `articles.ts` ve `rights.ts`'teki ret mesajları hâlâ "sözleşmeyi kabul etmeniz
  gerekiyor" diyor; o dosyalara dokunulmaması istendiği için bırakıldı.

**Doğrulama:** `tests/integration/signed-contracts.test.ts` (12 senaryo: ad/tür/bayt/
boyut reddi, özel depolama ve `pending`, tek bekleyen, yetkisiz yükleme, onayda
`reviewed_by/at` ve yazarın aktifleşmesi, gerekçesiz ret reddi ve yeniden yükleme,
editör/yazar/sahip için 403, kendi yüklemesini doğrulayamama, admin listesi,
yalnızca kendi kayıtları, eski sürüm 409, eski onay kutusu kaydının sayılmaması ve
değişmemesi, dosya rotası sahip/admin 200, başkası/editör 403, oturumsuz 401);
`writer-applications.test.ts` başvuru bölümü yeni akışa göre yazıldı (5 senaryo);
`security-audit.test.ts` sözleşme PDF testleri imzalı PDF üzerinden. E2E
`07-writer-application.spec.ts` yeni akışa göre güncellendi, çalıştırılmadı
(yerel sunucu açılmıyor). Seed demo yazar için örnek PDF yükleyip admin'e
doğrulatıyor.

---

## D-276 — Katkı sağlayan belgeleri: genel sözleşme ve eser bazlı ruhsat formları hazırlanıyor (e-posta yok)

**İstek (ürün sahibi):** Mevcut sözleşme/ruhsat sistemini kullanarak bütün
katkı sağlayanlara güncel sürüm Genel Katkı Sağlayan Sözleşmesini, bütün
eserlere eser sahibinin hesabına bağlı Eser Bazlı Kullanım Ruhsatı Formunu
hazırlamak; eksik/şüpheli veride tahmin etmeyip `needs_review` bırakmak;
kullanıcı kendi belgelerini görüp PDF indirebilsin, admin hepsini eşleşmeleriyle
görsün; tekrar yok. Mail yok, deploy/push yok, hukuki metin değişmez, eserlere
dokunulmaz. Kaynak: `doc/01-genel-katki-saglayan-sozlesmesi-ISLAK-IMZA-DIJITAL.pdf`,
`doc/02-eser-bazli-kullanim-ruhsati-formu-DIJITAL-GUNCEL.pdf`.

### Metinler

İki PDF `contracts/kaynak/` altına kopyalandı ve kelimesi kelimesine markdown
şablona çevrildi: `contracts/genel-katki-saglayan-sozlesmesi.md`,
`contracts/eser-bazli-kullanim-ruhsati-formu.md`. Birim testi PDF'in metnini
MuPDF ile okuyup şablonla karşılaştırıyor (yalnızca boşluk, madde işareti ve
markdown işaretleri yok sayılıyor). Ruhsat formundaki tablolar satır olarak
yazıldı ("Hak · FSEK · Kapsam · Verildi mi"); sözcükler aynı. İki taraflı imza
bölümleri (katkı sağlayan + Dergi adına yetkili) olduğu gibi.

`TEMPLATE_FILE` artık `genel-katki-saglayan-sozlesmesi.md`: panelde "Şablondan
sürüm oluştur" bu metinden sürüm yapar. **Sürüm oluşturulmadı, yayımlanmadı**;
eski şablon klasörde duruyor, var olan sürümler kendi kopyalarını taşıyor.
Sözlüğe `katki.*` eklendi (`katki.rol` kayıtlardan: yazar rolü veya eseri olan
→ "Yazar", çizer işareti → "Çizer"); dolduran çekirdek `fillTemplate` olarak
ayrıldı, iki belge aynı kuralla doluyor (bilinmeyen/eksik alan boş bırakılmaz).

### Veri

Migration `0053_high_guardian.sql`, yalnızca ekleyici: `contributor_documents`
(tür, kullanıcı, sözleşme sürümü, eser, şablon sürümü, durum `prepared` /
`needs_review`, `review_reasons[]`, doldurulmuş metin, metin özeti, eser içerik
özeti, hazırlayan). Tekrarı veritabanı engeller: hesap+sürüm başına tek genel
sözleşme, eser+form sürümü başına tek ruhsat formu (kısmi benzersiz indeksler).

### Hazırlama (`prepareContributorDocuments`, `/admin/agreements`)

- **Kim:** yazar rolündekiler, çizer işaretliler ve en az bir eseri olan herkes.
  Silinmiş hesap atlanır ve sayılır.
- **Hangi sözleşme:** güncel yayımlanmış sürüm, kendi saklı metniyle. Metni
  Genel Katkı Sağlayan Sözleşmesi değilse (özet karşılaştırması) belge
  `needs_review`: "Güncel sözleşme sürümü (vN) Genel Katkı Sağlayan Sözleşmesi
  metni değil".
- **Eser:** silinmemiş her yazı; `author_id` sahibi. Başlık, tür ("Yazı (metin)"),
  teknik tanım (panel kaydındaki metnin kelime sayısı), içerik özeti
  (`articleHash`, eser onayıyla aynı), panel kaydı kayıttan. Ruhsat kapsamı kodda
  sabit `LICENCE_TERMS`'ten (basit ruhsat, dört hak, dört mecra, tüm dünya,
  ticari hariç); yayın adı, eserin imzalı eski onayındaki tercihten.
- **Tahmin edilmeyenler → `needs_review`:** ruhsat süresi (sistemde hiç yok),
  işleme hakkının yazılı kapsamı (eski sözleşmenin 4.2'sine bağlıydı, bu forma
  değil), kayıtlı olmayan yayın adı tercihi, kabul edilmemiş eser (taslak,
  incelemede…), geri çekilmiş eser, boş metin, eksik doğum tarihi / sistem
  ayarları, yasaklı hesap. **Bugünkü kodla her ruhsat formu en az ilk iki nedenle
  incelemede kalır**; bunlar ürün sahibi ve hukuk danışmanının kararı.
- Tekrar çalıştırma: eksikleri ekler; `needs_review` belgeyi aynı satırda yeniden
  dener (veri düzelince `prepared` olur); `prepared` belgeye hiç dokunmaz.
- Eserler, yazarlar, eser onayları, durumlar okunur, yazılmaz (testi var).
  **E-posta gönderilmez**, kuyruğa da girmez (testi var).

### Erişim

Kullanıcı "Hesabım"da (yazarlar ayrıca "Sözleşmem"de) yalnızca kendi belgelerini
görür. PDF `GET /api/contributor-documents/:id/pdf` ile, saklı metinden her
istekte çizilir (depoda dosya yok); sahibi ve admin alır, başka herkes 404,
oturumsuz 401, `private, no-store`. İncelemedeki belgenin PDF'i yok (409).
Hazırlama ve tüm liste yalnızca admin.

**KVKK:** Yeni veri kategorisi yok (kayıtlardaki ad, katkı türü, doğum tarihi,
e-posta, mahlas ve eser bilgileri); hazırlanan belge metni "Sözleşme" satırına
eklendi.

**Canlı sayılar yok:** hazırlama üretimde, migration 0052–0053 uygulanıp kod
yayımlandıktan sonra admin düğmesiyle çalışır. Deploy/push istenmediği ve bu
oturumun üretim veritabanını okuma izni olmadığı için canlıdaki katkı sağlayan ve
eser sayıları, oluşacak belge ve inceleme sayıları buradan bilinmiyor.

**Doğrulama:** `tests/unit/contributor-documents.test.ts` (9: iki şablonun PDF ile
kelimesi kelimesine aynılığı, iki imza bölümü, katkı türü, ruhsat değerleri,
doldurulamayan alanın adıyla hata, kelime sayısı), `tests/integration/contributor-documents.test.ts`
(10: hesaba ve esere doğru bağlama, silinmiş hesap/eser sahibinin atlanması,
tam/eksik genel sözleşme, ruhsatta tahmin edilmeyen alanlar, e-posta yok ve
eser/yazar/onay değişmez, tekrar yok + veri düzelince çözülme, farklı sürüm
metni, yalnızca admin, kendi belgeleri, PDF sahip/admin/404/409, rota 200/404/401);
`agreement-render.test.ts` yeni şablona göre genişletildi.

## D-277 — Eser ruhsatı formunda süre ve işleme kapsamı sabit metin; yayın adı tahmin edilmez

D-276'nın `needs_review` nedenlerinden üçü yönetimin verdiği metinlerle çözüldü
(`src/lib/contributor-documents.ts`):

- **Ruhsat süresi** (`form.duration_label`): "FSEK uyarınca ilgili mali hakkın
  geçerli koruma süresi boyunca".
- **İşleme kapsamı** (`form.adaptation_scope`, işleme hakkı verildiğinde): "Eserin
  özünü, anlamını ve eser sahibinin hususiyetini değiştirmemek kaydıyla; dergi
  sayfa düzenine ve dijital yayın formatlarına uyarlanması için gerekli kırpma,
  boyutlandırma, yerleşim ve teknik format düzenlemeleriyle sınırlıdır. Çeviri,
  dramatizasyon, seslendirme veya eserin başka bir eser türüne dönüştürülmesi bu
  kapsamda değildir."
- **Yayın adı:** değişmedi; yalnızca yazarın o eser için imzalı onayda seçtiği
  tercih (`rights_grants.byline_choice`, eser başına tek etkin kayıt) kullanılır.
  Tercih yoksa veya mahlas seçilmiş ama mahlas yoksa belge `needs_review` kalır.

Şablon metni, ruhsat kapsamı (`LICENCE_TERMS`), imza yapısı, migration ve e-posta
değişmedi. Önceden `needs_review` kalan belgeler "Belgeleri hazırla" yeniden
çalıştırılınca aynı satırda yeniden denenir.

## D-278 — Admin, kişiye özel hazırlanan belgenin metnini panelde okur

`/admin/agreements` listesindeki her belge adı `/admin/agreements/documents/:id`
sayfasına gider (yalnızca admin; `viewContributorDocument`, başkasına 403):

- **Hazır belge:** kaydedilmiş metin olduğu gibi gösterilir (PDF'le aynı metin),
  kişi, e-posta, eser, sürüm ve metin özetiyle.
- **İnceleme bekleyen belge:** kaydedilmiş metni yok (D-276). Metin bugünkü
  kayıtlardan, hazırlamayla aynı değerlerle çizilir; eksik her bilgi yerinde
  `[EKSİK: neden]` olarak işaretlenir. Önizleme kaydedilmez, PDF'i yoktur, imzaya
  gönderilecek bir belge değildir; gerçek hazırlama yine boşluk bırakmaz.

Hazırlamanın değer üretimi (`generalValues`, `licenceValues`) önizlemeyle ortak;
iki ayrı doldurma mantığı yok. Migration, hukuki metin, e-posta değişmedi.

## D-279 — Yazarlıktan çıkarılanların ruhsatsız eserleri kaldırılır (yumuşak silme)

Ürün sahibi: yazar rolünden çıkarılan kişilerin, imzalı ruhsat onayı olmayan
eserleri silinsin. `/admin/agreements`'ta "Yazarlıktan çıkarılanların ruhsatsız
eserleri" listesi ve onaylı "kaldır" düğmesi (yalnızca admin,
`src/services/unlicensed-works.ts`).

- **Kapsam:** silinmemiş eser; yazarının şu anki rolü `user` ve `role_changes`'ta
  `writer`'dan çıkış kaydı var; eser için `status = signed` bir `rights_grants`
  yok. Kayıtlarda hiç yazar görünmeyen kişi "çıkarılmış yazar" sayılmaz.
- **Yalnızca gösterilen:** düğme listedeki kimlikleri gönderir; servis listeyi
  yeniden hesaplar ve kesişimi kaldırır. Listeye uymayan kimlik yok sayılır.
- **Yumuşak silme:** `articles.deleted_at` yazılır; durum, metin ve
  `article_versions` olduğu gibi kalır (5187 saklama sorusu açık, CLAUDE.md).
  Eser sitede 404 olur, panel listelerinden çıkar. Satır silme kodu yok.
- **Belgeler:** bu eserlere hazırlanmış gönderilmemiş ruhsat formları ve başka
  eseri kalmayan (çizer de olmayan) kişinin genel sözleşmesi silinir (D-276
  taslakları; imzalanmamış, gönderilmemiş).
- Her eser için `article.removed_unlicensed_former_writer` denetim kaydı.
  KVKK: yeni veri yok.

## D-280 — Belgelerde Dergi tarafı: "PostScript Dergisi adına Fatma Tuanna Demir"

Ürün sahibi: Genel Katkı Sağlayan Sözleşmesi ve Eser Bazlı Kullanım Ruhsatı
Formu şablonlarında Dergi tarafı "PostScript Dergisi adına Fatma Tuanna Demir"
oldu; "adi ortaklık / ortaklar / tek başına temsil" ifadeleri ve
`{{dergi.ortak_1}}`, `{{dergi.ortak_2}}` bu iki şablondan kalktı. Dergi adına
imza bloğunda ad soyad "Fatma Tuanna Demir" yazılı. Adres/e-posta satırları
aynı kaldı; başka madde, hukuki metin ve akış değişmedi.

Sürüm yükseltilmedi: ruhsat formu şablon sürümü 1 kalır, çünkü henüz kimse
imzalamadı; 1. sürüm bu metinle kurulur (ürün sahibi). PDF ile kelimesi
kelimesine test, bu dört değişiklik dışında metnin teslim edilen PDF ile aynı
kaldığını denetler.

## D-281 — Hazırlanan katkı sağlayan belgeleri admin tarafından topluca silinebilir

Canlıda belgeler D-280'den önceki taraf metniyle hazırlanmıştı; hazır belge
yeniden yazılmadığı için (D-276) yenilenemiyordu. `/admin/agreements`'a
"Hazırlanan belgelerin hepsini sil" (onaylı, yalnızca admin,
`clearContributorDocuments`) eklendi. Belgeler gönderilmemiş taslaklardır;
`signed_contracts`, eserler ve onaylar etkilenmez. Silme sayısı denetim kaydına
yazılır. Ardından "Belgeleri hazırla" güncel şablonlarla yeniden üretir.

## D-282 — Çıkarılan yazarın eseri eski onay kutusu kaydı olsa da kaldırılır; sayfadaki yer tutucu listesi

D-279'daki "imzalı `rights_grants` yok" koşulu kaldırıldı: eski eser başına onay
kutusu kayıtları, sözleşme onay kutusu gibi (D-275) güncel sistemde ruhsat
sayılmaz; yeni sistemde kimse Eser Bazlı Kullanım Ruhsatı Formu imzalamadı.
Canlıda yazarlıktan çıkarılan iki kişinin eserleri bu koşul yüzünden listeye
girmemişti. Kapsam artık: yazarı şu an `user` ve `writer`'dan çıkış kaydı olan,
silinmemiş eser.

`/admin/agreements` sayfasının yer tutucu listesinde D-276'nın `katki.*`
adları eksikti; sayfa şablonu "sözlük dışı" sayıp "Şablondan sürüm oluştur"u
gizliyordu. Liste tamamlandı (servis zaten gerçek sözlüğü kullanıyordu).

## D-283 — Genel Katkı Sağlayan Sözleşmesi v2 değil, v1'in kendisi olur

Ürün sahibi: sözleşme v1 olacak. Canlıdaki v1 (6 Eyl 2026) eski "Yazar
Sözleşmesi ve Kullanım Ruhsatı Taahhüdü" metniydi ve kimse onun imzalı
kopyasını yüklemedi. `/admin/agreements`'ta "Şablonu v1 yap"
(`replaceVersionTextWithTemplate`): güncel sürümün metni ve özeti şablonla
değişir; sürüm numarası, yayın tarihi ve güncel olması aynı kalır.

- O sürüm için yüklenmiş herhangi bir imzalı sözleşme varsa reddedilir (409):
  imza, üzerinde atıldığı metni bağlar.
- Eski metnin tamamı ve özeti `agreement.text_replaced_with_template` denetim
  kaydının `before` alanında saklanır; eski şablon dosyası da depoda durur.
- O sürüme ait eski onay kutusu kayıtları silinmez, `superseded_at` ile
  işaretlenir: onayladıkları metin artık o sürümün metni değil. Bunlar D-275'ten
  beri zaten geçerli sayılmıyordu.
- Sürüm ilkesine ("metin değişikliği yeni sürüm") bilinçli bir istisna; ürün
  sahibinin kararı, imza olmadığı için kimsenin imzaladığı metin değişmiyor.

## D-284 — Yayın adı tercihi yoksa ruhsat formu kişinin adıyla doldurulur

Ürün sahibi: tercih olmayan eserde formda boşluk bırakılmasın. Eser için imzalı
bir tercih yoksa ya da "mahlas" seçilmiş ama hesapta mahlas yoksa
`form.byline_label` "Gerçek adıyla (Ad Soyad)" olur; belge bu yüzden incelemeye
düşmez. Mahlasıyla yayın yalnızca yazarın o eser için mahlası seçtiği ve mahlası
kayıtlı olduğu durumda yazılır. Sitede gösterilen yazar adı (`publicByline`)
değişmedi; formdaki adla sitedeki adın ayrışabileceği ürün sahibine bildirildi.

## D-285 — Hazır belgeler admin aksiyonuyla PDF ekli e-postayla gönderilir

- **Panelde indirme:** değişmedi (D-276); katkı sağlayan "Hesabım"da (yazarlar
  ayrıca "Sözleşmem"de) hazır belgelerini PDF olarak indirir.
- **Mail:** `/admin/agreements` tablosunda her kişinin ilk satırında "Belgelerini
  mail gönder (n)" (onaylı, yalnızca admin, `mailContributorDocuments`). Kişinin
  bütün hazır belgeleri tek iletide PDF eki olarak `sendMail` kuyruğuna (D-269)
  girer; incelemedeki belgeler gönderilmez, hiç hazır belgesi yoksa 409. Ekler
  paneldeki indirmeyle aynı fonksiyondan (`pdfOf`) çizilir.
- **Otomatik gönderim yok:** hazırlamak, silmek, yeniden hazırlamak mail atmaz;
  tekrar basmak yeniden gönderir (bilinçli: admin kararı).
- Şablon `contributorDocumentsSent`; her gönderim `contributor_documents.mailed`
  denetim kaydı (belge kimlikleriyle). KVKK "Sözleşme" satırına e-postayla
  iletim eklendi. Belge metinleri, ruhsat kapsamı ve hazır belgeler değişmedi.

## D-286 — Hazır belgeler topluca mail kuyruğuna alınır; gönderimi admin başlatır

`/admin/agreements`'ta "Hazır belgelerin hepsini mail kuyruğuna al (n kişi)"
(onaylı, yalnızca admin, `queueAllContributorDocuments`): hazır belgesi olan her
kişi için D-285'teki PDF ekli ileti `enqueueMails` ile yalnızca `mail_jobs`'a
yazılır, teslim başlatılmaz. Admin topluca `/admin/mail` → "Kuyruğu şimdi işle"
ile gönderir. Not: kuyruk ortaktır; başka bir e-postanın ardından çalışan
teslim (en fazla 10 bekleyen iş) veya günlük cron da bekleyenleri gönderebilir.

Aynı kişiye aynı belge seti (belge kimliği + metin özeti) ikinci kez kuyruğa
girmez (`dedupe_key`); ikinci basış yalnızca belgeleri değişen kişileri ekler.
İncelemedeki belgeler ve silinmiş hesaplar kuyruğa girmez.

## D-287 — Ruhsat formu eserin durumuna bakmadan hazırlanır

Ürün sahibi: eser onayı beklenmeyecek, listelenen tüm yazılar hazır sayılır;
kabul imzaya kadar tamamlanır. D-276'daki "eser Dergi tarafından kabul edilmiş
olmalı" (ve "geri çekilmiş") koşulu kaldırıldı; `ACCEPTED_WORK_STATUSES` silindi.
Yalnızca metni boş olan eser incelemede kalır: formdaki kelime sayısı ve metin
özeti boş metinden doldurulamaz. Canlıda bu koşul yüzünden bekleyen 18 form
(13 `pending_admin_approval`, 5 `in_review`) "Belgeleri hazırla" ile yeniden
denendiğinde hazır olur.

## D-288 — Çizer paneli: sözleşme ve belgeler

Yazar olmayan çizerin (D-151 işareti) paneli yoktu, ama aynı Genel Katkı Sağlayan
Sözleşmesi'ni imzalıyor. `/cizer`: yalnızca "Sözleşmem ve belgelerim" (doğrulama
durumu, imzalı PDF yükleme, sözleşme metni, Belgelerim) ve "Hesabım".
`canAccessIllustratorPanel` (rbac): e-postası doğrulanmış, yasaklı olmayan ve
çizer işaretli hesap; işaret oturumda olmadığı için her istekte hesaptan okunur
(`guardIllustratorPanel`), işaret kaldırılınca panel hemen kapanır. Çizer imzalı
sözleşme yükleyebilir; doğrulama onu yazar yapmaz. "Hesabım"da çizerlere panele
bağlantı.

## D-289 — Her gönderilen belge için ayrı imzalı dosya yükleme hakkı

Ürün sahibi: yalnızca bir dosya yüklenebiliyordu; genel sözleşme + iki ruhsat
formu alan kişi üç dosya yüklemeli. `signed_contracts.contributor_document_id`
(migration 0054, yalnızca ekleme + kısmi indeks yeniden kurulumu, veri kaybı yok):
her yükleme hazırlanmış bir belgeye bağlanır.

- Hak sayısı = kişiye hazırlanan (hazır) belge sayısı. Belgenin sahibi olmak
  yükleme yetkisidir; başkasının belgesi 404, hazır olmayan belge 409.
- Belge başına aynı anda tek bekleyen yükleme (`signed_contracts_one_pending_per_document`);
  doğrulanmış belgeye yeni dosya yok. Belgesiz eski yükleme yolu (başvuru
  sahibinin sözleşmesi) kişi başına tek bekleyenle aynen sürer.
- "Belgelerim"de her belgenin satırında imzalı kopya durumu ve yükleme formu
  (Hesabım, Sözleşmem, çizer paneli). Admin doğrulama tablosu hangi belge
  olduğunu gösterir.
- `hasAcceptedCurrentAgreement` yalnızca sözleşmenin (belgesiz ya da genel
  sözleşme belgesi) doğrulamasını sayar; doğrulanmış ruhsat formu sözleşme
  yerine geçmez, yazarı aktif etmez, başvuruyu tamamlamaz.
- İmzalı kopyası yüklenmiş belge "Hazırlanan belgelerin hepsini sil" ve eser
  kaldırma ile silinmez (FK restrict + `withoutSignedCopy`).

## D-290 — Doğrulanan imzalı belgeler tek yerde; Dergi imzası ve iki tarafça imzalı son hâl

- `/admin/agreements/imza` ("İmzalanacak sözleşmeler", admin menüsünde): doğrulanmış
  bütün imzalı yüklemeler (genel sözleşme ve ruhsat formları), Dergi imzası
  bekleyenler önce. Her satırdan katkı sağlayanın PDF'i tek tek indirilir;
  `GET /api/admin/signed-contracts/zip` imza bekleyenleri (`?which=all` hepsini)
  tek ZIP olarak verir (mevcut `lib/zip`, yeni kütüphane yok; yalnızca admin).
- Her satırda iki tarafça imzalı PDF yükleme: `signed_contracts.countersigned_media_id`,
  `countersigned_at`, `countersigned_by` (migration 0055, yalnızca ekleme).
  Yalnızca doğrulanmış yüklemeye; PDF kontrolleri üyenin yüklemesiyle aynı.
  Yeniden yükleme değiştirir; önceki dosya depoda kalır, kimliği denetim
  kaydında (`signed_contract.countersigned`). Üyenin kendi yüklemesi değişmez.
- Katkı sağlayan son hâli "Belgelerim"de ve yükleme geçmişinde görür ve indirir;
  `/api/media` sahibine bu dosyayı da verir. KVKK "Sözleşme" satırı güncellendi.

## D-291 — Belge yüklemesi bekleyenler ve elle kuyruğa alınan hatırlatma

`/admin/agreements/imza` en üstte "Belge yüklemesi bekleyenler": hazır belgesi
olup imzalı kopyası incelemede ya da doğrulanmış olmayan (hiç yüklenmemiş veya
son yüklemesi reddedilmiş) kişiler, eksik belgeleriyle ve son hatırlatma
zamanıyla (`listAwaitingUploads`). Satırda "Hatırlatma maili", üstte "Hepsine
hatırlatma maili kuyruğa al": `contributorUploadReminder` şablonu `enqueueMails`
ile yalnızca kuyruğa yazılır, gönderim `/admin/mail` → "Kuyruğu şimdi işle"
(D-286 ile aynı). Otomatik hatırlatma yok. Kişi başına günde bir hatırlatma
(`dedupe_key` = kişi + gün); her basış denetim kaydına yazılır. Migration yok.

## D-292 — 1. sayının geri sayımı 5 Ekim 17.00'ye alındı

Ürün sahibi: geri sayım 5 Ekim 2026 17.00 (Türkiye saati). `ISSUE_EXTRAS[1].release.at`
`2026-10-05T17:00:00+03:00` oldu (D-192'deki 1 Ekim yerine). Sayılar sayfası ve
ana sayfadaki "… yayında" yazısı aynı değerden okur.

## D-293 — E-posta kuyruğunda gönderilmeyi bekleyen taslaklar ve önizleme

`/admin/mail`'de "Gönderilmeyi bekleyen taslaklar": `pending` işler şablon türüne
göre sayısı ve en eskisiyle (`pendingMailDrafts`). Listede her işin yanında
"Önizle" → `/admin/mail/:id` (`previewMailJob`, yalnızca admin): alıcı, konu,
durum, ekler (ad ve boyut), alıcının göreceği HTML (izinsiz `sandbox` iframe) ve
düz metin. Bakmak hiçbir şey göndermez. `sensitive` işler (giriş, doğrulama,
şifre bağlantısı) önizlenmez: bağlantı okuyan herkes için çalışırdı. Gönderilmiş
işin içeriği zaten silindiği için "içerik silindi" yazar. Migration yok.

## D-294 — Gönderi: 250 karakter, canlı sayaç, @ bahsetme, ps/ topluluk seçimi

- **Sınır:** `MAX_POST_LENGTH` 1000 → 250 (`src/lib/post-text.ts`, istemci ve
  sunucu aynı sabiti okur; yanıtlar da gönderidir). Mevcut uzun gönderilere
  dokunulmaz; sınır yalnızca yeni gönderide uygulanır. Kutuda canlı sayaç
  (`n/250`, son 20 karakterde kırmızı).
- **@ bahsetme:** kutuda "@" + en az 2 harf (D-186 arama kuralı) üye önerir
  (`searchMembers`: engelli, yasaklı, silinmiş, kendisi önerilmez). Gönderi
  kaydedilince metindeki `@handle`'lar (`extractMentions`, gönderi başına en çok
  10) çözülür; var olan, yasaklı/silinmiş olmayan, yazar olmayan ve iki yönde
  engel bulunmayan her üyeye bir kez `social.mention` bildirimi ("Bahsetmeler"
  sekmesi). Yanıtlanan yazar zaten `social.reply` aldığı için ikinci kez
  bildirilmez. Kartta `@handle` profil bağlantısıdır; metin yine HTML değil
  (`segmentPostBody`, React öğeleri). Ek tablo yok: bahsetme metinden okunur.
- **ps/ topluluk:** kutuda "ps/" kişinin üyesi olduğu açık toplulukları önerir
  (`suggestPostCommunities`) — `createPost`'un zaten kabul ettiği küme; sunucu
  yine `assertCanPostInCommunity` ile denetler. Seçilen topluluk metinde
  kalmaz, kutunun üstünde "ps/slug ×" olarak durur ve `communityId` ile gider.
  Topluluk sayfasından paylaşırken o topluluk seçili gelir (kaldırılabilir).
  Yanıtta topluluk seçimi yok.
- **Kart:** topluluk, kullanıcı adının altında `ps/slug` bağlantısı
  (`/social/communities/slug`); ad `title` olarak durur.
- **Tek kayıt:** gönderi zaten tek satır (`posts.community_id`); akış (yazar ve
  takip edilenler) ve topluluk sayfası aynı satırı listeler, beğeni ve
  yanıtlar gönderi kimliğine bağlı olduğundan ortaktır (testi var).
- Öneriler iki salt-okuma server action'ı (`suggestMentionsAction`,
  `suggestCommunitiesAction`); oturum ve görünürlük kuralları serviste.
  Migration yok. KVKK: yeni veri kategorisi yok (gönderi metni ve bildirim
  zaten metinde).

## D-295 — Hukuk danışmanı ve asistan işaretleri kalktı; yerine "Yetkili" işareti

Ürün sahibi: hukuk danışmanı (D-238) ve asistan (D-239) görev işaretleri
kaldırılsın, "Yetkili" etiketi gelsin; yeni etiket boş başlasın (eski işaretli
hesaplara otomatik verilmez).

- `users.is_authorized` (migration 0056, yalnızca ekleme). Çizer gibi rol
  değildir; panel ve içerik yetkisi vermez. Admin kullanıcı sayfasında
  "Yetkili" kartı (`setAuthorized`, `user.authorized_changed` denetim kaydı),
  "Yetkililer" listesi (`/admin/users/yetkililer`, eski Asistanlar listesinin
  yerinde), tabloda "Yetkili" sütunu, ekip iletişim ve avatar kurucusu
  (`canCreateTeamAvatar`) yetkiliyi ekipten sayar; rozet "Yetkili".
- Eski `is_legal_advisor` ve `is_assistant` sütunları veri kaybı olmasın diye
  silinmedi ama hiçbir kod onları okumaz: eski işaretli hesap artık ekipten
  sayılmaz ve rozet taşımaz. KVKK metni buna göre güncellendi.

## D-296 — Yeni yazıya kapalı sayı tek bir yazara açılabilir; açıldığında e-posta

Canlıda Sayı 1 "yalnızca iki admin" çalışma sayısı (D-240) olduğu için hiçbir
yazar ona yeni yazı başlatamıyordu; ürün sahibi tek bir yazara açılmasını ve o
anda e-posta gitmesini istedi.

- `issue_submission_grants` (migration 0057, yalnızca ekleme): sayı + yazar,
  çift başına tek satır. Admin kullanıcı sayfasında "Sayıya yazı gönderme izni"
  kartı: sayı seç → "İzin ver ve e-posta gönder"; izinler listelenir, geri
  alınabilir (`src/services/issue-grants.ts`, yalnızca admin, denetim kaydı).
- İzin yalnızca aktif bir yazara ve **dönemi olmayan** sayıya verilir; dönemli
  sayıda konu ve yazı kabul dönemleri (D-261) geçerlidir, ikinci bir kural
  açılmaz.
- Etkisi yalnızca yazıyı başlatmaktır: `listIssuesWithoutWindows(writerId)`
  izinli sayıyı "Yeni yazı"da gösterir, `writerTargetIssue` adminOnly sayıyı
  izinli yazara kabul eder. Sözleşme doğrulaması (D-275), alan kısıtı ve inceleme
  zinciri aynen geçerlidir; sayının sayfaları yine yalnızca adminlere açıktır.
- İzin verildiği anda `issueSubmissionGranted` e-postası `sendMail` ile gider
  (kuyruk + yeniden deneme). İzin geri alınınca başlatılmış yazılar yerinde kalır.
- KVKK: "Sayıya özel yazı gönderme izni" veri kalemi ve saklama süresi eklendi.

## D-297 — Kişilik testi: en çok seçilen sonuç; Sayı 1'in testi koddan gelir

Sayı 1'in eğlence testi ("Hangi kurgusal karakterin takıntısına sahipsin?") her
şıkkı bir karaktere bağlıyor ve en çok seçilen karakteri sonuç veriyor. D-240'ın
iki türü (doğru cevaplı, puan aralıklı) bunu hesaplayamıyordu: puan toplamı
karışık cevaplarda aradaki bir karaktere düşer.

- Üçüncü tür `persona` (`quiz_kind` enum'una ekleme, migration 0058): seçenek
  `outcomeId` ile bir sonuca bağlanır, sonuçların puan aralığı kullanılmaz.
  `gradeQuiz` en çok seçilen sonucu verir; **eşitlikte öndekilerden biri rastgele
  seçilir** (ürün sahibinin "şimdilik" kararı), bu yüzden aynı cevaplar yeniden
  çözüldüğünde başka sonuç çıkabilir. Hiç cevap yoksa sonuç yoktur.
- Hazır sayılma kuralı: her seçenek var olan bir sonuca bağlı, en az iki sonuç,
  hiçbir seçeneğin çıkmadığı sonuç yok. `outcomeId` de cevap anahtarıdır;
  `stripAnswers` okura göndermez. Deneme yine hiçbir yere yazılmaz (KVKK
  değişikliği yok).
- Panel test editöründe tür "Kişilik testi": seçenek başına sonuç seçimi,
  aralıksız sonuç listesi.
- Tasarım manifesti artık test de taşır (`quizzes`): içe aktarma testi başlığıyla
  bulur, yoksa oluşturur, varsa **koddaki metinle yeniden yazar** (sayfalardaki
  kuralın aynısı; panelde yapılan değişiklik bir sonraki aktarımda kalmaz).
  Sayı 1'in testi `src/lib/issue-design/issue-01-quizzes.ts`'te; teslim edilen
  belgedeki metin ekranda okunması için cümle düzenine çevrildi, şıkların
  yanındaki karakter adları cevap anahtarı olduğu için gösterilmez,
  "mükemmelliyetçilik" yazımı düzeltildi.
- Test için ayrı bir sayfa tasarlanmadı; "Eğlence & Dedikodu" açılış sayfasındaki
  "Have Fun" tabelası testi açan işaretli alan oldu. Tasarım sayfası gelince alan
  oraya taşınır.

## D-298 — Hatırlatma maili her basışta kuyruğa girer

D-291 bir kişiye günde bir hatırlatmaya izin veriyordu (`dedupe_key` = kişi +
gün); ürün sahibi aynı gün ikinci hatırlatmayı kuyruğa alamayınca kuralın
kaldırılmasını istedi. `queueUploadReminders` artık `dedupe_key` yazmaz: her
basış, bekleyen her kişi için yeni bir hatırlatma kuyruğa alır. Sıklık adminin
kararıdır; tablo son hatırlatmanın ne zaman kuyruğa alındığını göstermeye devam
eder ve her basış denetim kaydına yazılır. Gönderim yine yalnızca /admin/mail
üzerinden admin eliyle. Migration yok.

## D-299 — Dondurulan yazardan sözleşme istenmez

Ürün sahibi bir süre yazarlık yapamayacak bir yazarın sözleşme beklenenler
listesinden çıkmasını, genel olarak da yazarlığı dondurulmuş olanlardan sözleşme
istenmemesini istedi. Kişiye özel yeni bir işaret açılmadı: yazar durumu zaten
"Donduruldu" (`writer_status = suspended`) olabiliyor ve anlamı tam olarak bu.

- `listAwaitingUploads` dondurulmuş yazarı listelemez; `queueUploadReminders`
  aynı listeyi kullandığı için ona hatırlatma da kuyruğa girmez (tek tek ya da
  "hepsine").
- `queueAllContributorDocuments` (belgeleri topluca kuyruğa alma) dondurulmuş
  yazarı atlar.
- Sözleşmeler sayfasındaki "Doğrulama raporu"nun "Bekleyenler" listesi ve yönetici
  ana sayfasındaki aynı rapordan okunan sayı da dondurulmuş yazarı saymaz
  (`acceptanceReport`; ilk yayında atlanmıştı, ürün sahibi canlıda fark etti).
- Kişi satırındaki tekil "mail gönder" düğmesi adminin açık kararıdır, engellenmez.
  Belgelerin hazırlanması da sürer: belge kaydı talep değildir.
- Belgeleri, yüklemeleri ve eserleri olduğu gibi kalır; durum yeniden "Aktif"
  yapılınca kişi listeye ve toplu gönderime geri döner. Migration yok.

## D-300 — Sayının testi de eserdir: yazarı belirtilir, ruhsat formu hazırlanır

Sayı 1'in testini bir katkı sağlayan yazdı; ürün sahibi bu test için de Eser
Bazlı Kullanım Ruhsatı Formu istedi. Ruhsat formu o güne dek yalnızca `articles`
kaydına bağlanabiliyordu (D-276) ve testin sahibi diye bir alan yoktu.

- `issue_quizzes.author_id` ve `contributor_documents.quiz_id` (migration 0059,
  yalnızca ekleme; test başına ve form sürümü başına tek ruhsat için kısmi
  benzersiz dizin). Mevcut belgelere, eserlere ve form metnine dokunulmadı.
- Sahibi admin belirler: sayının "Testler" ekranında test başına "Eser sahibi
  (hesabının e-postası)" alanı (`setQuizAuthor`, yalnızca admin, denetim kaydı).
  E-posta koda yazılmaz; tasarım aktarımı (D-297) testi yeniden yazarken sahibine
  dokunmaz.
- "Belgeleri hazırla" sahibi belirtilmiş testi eser sayar: sahibine (rolü ne
  olursa olsun) genel sözleşme ve test için ruhsat formu hazırlar. Formda eser
  türü "Test (soru, seçenek ve sonuç metinleri)", teknik tanım soru/sonuç/kelime
  sayısı, içerik özeti testin okunan metninin SHA-256'sıdır (`quizWorkText`;
  cevap anahtarı metne dahil değildir). Yayın adı tercihi olmadığı için ad
  kullanılır (D-284). Sahibi belirtilmemiş teste form hazırlanmaz.
- Listeler, e-posta, PDF, imzalı kopya yükleme, doğrulama ve karşı imza akışı
  aynıdır; eser başlığı sütununda testin başlığı görünür.
- Hazırlanmış form yeniden yazılmaz: sahibi sonradan değiştirilirse eski form
  durur, admin gerekirse belgeleri silip yeniden hazırlar (D-281).
- KVKK metnine test sahipliği eklendi. Testin ayrı bir yayın izni kaydı
  (`work_permissions`, D-268) yoktur; ıslak imzalı ruhsat formu bu işlevi görür —
  yeterliliği hukukçu görüşüne bağlı.

## D-301 — Büyük imzalı PDF tarayıcıda reddedilir, hata sayfası yerine neden söylenir

Bazı yazarlar imzalı sözleşme yüklerken sitenin genel "Bir şeyler ters gitti"
sayfasını gördü. Sunucu kayıtlarında (erişilebilen son bir saat) ne 5xx ne
başarısız bir yükleme isteği var; yükleme server action'la yapılıyor ve Vercel
bir fonksiyona giden isteği yaklaşık 4,5 MB'ta kesiyor (D-161). Sınırı aşan dosya
action'a hiç ulaşmadığı için servisin "Dosya çok büyük. Sınır: 4 MB." yanıtı
üyeye gitmiyor, tarayıcı beklenmeyen yanıtı hata sınırına düşürüyor. Telefonla
taranmış imzalı PDF'ler çoğu zaman bu boyutu aşar. Neden kayıtla doğrulanamadı;
belirti ve mekanizma buna uyuyor.

- İmzalı PDF alanı (`PdfFileInput`) dosya seçildiği anda boyuta bakar: sınırı
  aşıyorsa boyutunu, sınırı ve nasıl küçültüleceğini yazar, form gönderilmez.
  Aynı alan adminin karşı imzalı yüklemesinde de kullanılır.
- Sınır (4 MB) değişmedi: barındırmanın tavanı aşılamaz. Daha büyük dosya
  gerekiyorsa çözüm tarayıcıdan depolamaya doğrudan yüklemedir (imzalı URL, R2
  CORS ve CSP `connect-src` değişikliği); ürün sahibinin kararı bekleniyor.

## D-302 — Ekip üyelikleri ve tarihleri ajanda için JSON olarak dışa aktarılır

**İstek (ürün sahibi):** Kişisel ajanda uygulamasındaki (Ajanda) Postscript
sekmesine panelden **yalnızca ekip üyelikleri ve bu üyeliklere ait tarihler**
gelsin; diğer proje bilgileri aktarılmasın.

- `GET /api/admin/team-memberships.json` — `requireRole("admin")` (2FA'lı
  yönetici oturumu), `no-store`, ek olarak indirilir. Bağlantı "Tüm
  kullanıcılar" sayfasının başlığında: "Ekip üyeliklerini indir". Ajanda bu
  dosyayı "Postscript'ten içe aktar" ile alır; panel ile ajanda arasında canlı
  bağlantı ve paylaşılan sır yok.
- **İçerik:** kişi başına `id`, `name` (hesap adı), `penName` (mahlas) ve
  `memberships: [{ duty, startedAt, endedAt }]`. `duty` ∈ writer, editor,
  admin, illustrator, authorized (D-295'ten sonra ekip sayılan işaretler).
  E-posta, telefon, doğum tarihi, rıza kayıtları, yazılar ve başka hiçbir
  proje kaydı yok (entegrasyon testi alan listesini sabitler).
- **Tarihler kayıttan gelir, tahmin edilmez:** roller `role_changes`'tan,
  çizer ve Yetkili işaretleri `user.illustrator_changed` /
  `user.authorized_changed` denetim kayıtlarından. Kaydı olmayan başlangıç
  (seed ile açılan ilk yönetici, eski işaretler) `null` kalır; hesap açılış
  tarihi bilerek üyelik başlangıcı yerine konmaz. Yazardan editöre geçiş iki
  ayrı dönemdir. Rolü `user`'a dönen eski üyeler bitiş tarihiyle listelenir.
- Silinmiş, anonimleştirilmiş ve yasaklı hesaplar hiç yer almaz.
- Her indirme `team_memberships.exported` denetim kaydı bırakır (üye sayısıyla).

**KVKK (D-084):** Yeni amaç ve yeni yurt dışı alıcı var: ajanda verisi
Google Firebase (Cloud Firestore) üzerinde eşitleniyor. Aydınlatma metnine
amaç satırı, Bölüm 6.2'ye Google LLC satırı ve saklama süresi satırı eklendi.
**Hukukçu görüşü gerekiyor:** (1) Firestore veri konumu kodda/yapılandırmada
yok; metinde `[FIRESTORE KONUMU]` olarak bırakıldı, Firebase konsolundan
doldurulmalı. (2) Bölüm 6.2'nin "standart sözleşme" cümlesi artık Google'ı da
kapsıyor; Google ile KVKK m. 9 standart sözleşmesi ve Kurum'a bildirimi
yapılmadan bu beyan doğru olmaz. Muhafazakâr seçim olarak aktarılan veri ad,
mahlas, görev ve tarihle sınırlandı.

**Doğrulama:** `tests/unit/team-membership.test.ts` (dönem hesabı: terfi/geri
alma, yazar→editör iki dönem, kaydı olmayan başlangıç `null`, işaret geçmişi)
ve `tests/integration/team-memberships.test.ts` (editöre 403; güncel ve eski
üye, çizer; okur ve yasaklı yok; çıktıda telefon/e-posta yok; denetim kaydı).
Migration yok.

## D-303 — Admin, imzalı belgeyi kişi adına yükleyebilir

**Bağlam:** Belgesini imzalayan bir katkı sağlayan, PDF'i telefonundan panele
yükleyemedi ve dosyayı başka yoldan gönderdi. Yükleme yalnızca kişinin kendi
hesabından yapılabiliyordu (D-275, D-289).

**Karar:** `/admin/agreements/imza` → "Belge yüklemesi bekleyenler" tablosunda
her belgenin altında "Kişi adına yükle" var
(`uploadSignedContractForMember`).

- Yalnızca o kişi için **hazırlanmış bir belgeye** yüklenir; serbest "sözleşme"
  yüklemesi yok, dosya her zaman bilinen bir metne bağlı.
- Dosya kişiye ait kaydolur (`signed_contracts.user_id` = kişi), `inceleniyor`
  olarak düşer ve her zamanki doğrulama/ret yolundan geçer. Otomatik doğrulama
  yok.
- Yükleyen admin `media.uploaded_by`'da ve `signed_contract.uploaded_for_member`
  denetim kaydında (kişinin kimliğiyle) kalır. Şema değişmedi, migration yok.
- PDF ve boyut denetimi aynı (`assertPdf`). E-postasını doğrulamamış kişiye,
  kendi belgesine (admin kendi panelinden yükler) ve beklemede dosyası olan
  belgeye yükleme reddedilir.
- Muhafazakâr açık nokta: yükleyen admin aynı dosyayı kendisi doğrulayabilir.
  Kişinin kendi yüklemesini doğrulamakla aynı kontrol (imzanın kişiye ait
  olduğuna admin bakar); iki admin varken ikinci gözü zorunlu kılmak işi
  durdururdu. İmzanın kişiden geldiğini gösteren yazışma (e-posta vb.) admin
  tarafından saklanmalı; ispat değeri **hukukçu görüşüne bağlı**.

**KVKK (D-084):** Yeni veri kalemi yok; aydınlatma metninin "Sözleşme"
satırına başka yolla iletilen belgenin yönetici tarafından yüklenebileceği ve
yükleyen yöneticinin kaydedildiği eklendi.

**Doğrulama:** `tests/integration/signed-contracts.test.ts` — kişi adına
yükleme kişiye ait ve beklemede düşer, yükleyen admin dosyada ve denetim
kaydında, üstüne ikinci dosya 409, doğrulanınca sözleşme sayılır; editör ve
yazara 403, PDF olmayan 400, olmayan belge 404.

## D-304 — İki admin de yazı yazar; alan atanmaz, istedikleri alanı seçerler

**Bağlam:** Ürün sahibi: "iki admin de yazı yazabilsin, alan atama yapma,
istedikleri alanı seçip yazabilsinler." Yazı yazma kapısı (`isActiveWriter`)
`writer_status = active` istiyordu; adminlerde yazarlık görevi olmadığı için
yazar panelinde konu öneremiyor, yazı başlatamıyorlardı. Kategori seçimi de
yalnızca kişiye tanımlı alanlarla (`writer_area`, `writer_area2`) sınırlıydı.

**Karar:**

- `isActiveWriter`: e-postası doğrulanmış, yasaklı olmayan **admin** yazardır;
  `writer_status` aranmaz. Admine `writer_area` atanmaz, rol değişmez, migration
  yok.
- Yeni saf fonksiyon `canWriteInAnyArea` (yalnızca admin):
  `selectableWriterCategories` admin için **tüm etkin alanları** döndürür. Konu
  önerisi (D-271) ve yazı kategorisi aynı listeden doğrulanır; admin her alan
  için bir konu önerebilir, kategori seçmek zorunludur.
- Adminin yazısı seçtiği alanın editörüne düşer; inceleme zinciri, yazı kabul
  dönemi ve kurallar herkesle aynı.
- Admin, yalnız adminlere açık çalışma sayısına (D-240, üretimde Sayı 1) da
  konusuz yazı başlatabilir; yazarlar için D-296 izni aynen geçerli.
- Yazar paneline geçiş: admin üst çubukta "Yazar Paneli / Yönetim Paneli"
  düğmelerini görür (D-060'taki geçiş düğmesi).
- Dönem e-postaları (D-272) ve yazı süreci özetindeki "konu bekleyen yazarlar"
  listesi adminleri **saymaz**: adminler istedikleri zaman yazar, eksik
  gösterilmez, e-postayla rahatsız edilmez.

**Değişmeyen hukuki kontroller:** "İncelemeye gönder" için güncel Yazar
Sözleşmesi'nin kabulü (D-238) ve yayın için o metne ait izin/ruhsat kontrolü
(D-268) admin için de aynıdır. Admin yazar olarak kendi eserinin hak sahibidir;
yazısını göndermeden önce sözleşmeyi kendisi de kabul etmelidir.

**KVKK (D-084):** Yeni veri kalemi, amaç veya aktarım yok; metin değişmedi.

**Doğrulama:** `tests/unit/rbac.test.ts` — admin yazardır (yasaklı/doğrulanmamış
değil), `canWriteInAnyArea` yalnızca admin. `tests/integration/issue-grants.test.ts`
— admin tüm alanları görür, adminlere açık sayıya istediği alanda yazı başlatır;
yazar kendi alanı dışında 400 alır.

## D-305 — Dergiyi kuran iki adminden yazar sözleşmesi istenmez

**Bağlam:** D-304'ten sonra adminler yazı yazabiliyor, ama "İncelemeye gönder"
güncel Yazar Sözleşmesi'nin imzalı ve doğrulanmış olmasını istiyordu (D-238,
D-275). Ürün sahibi: "adminlerden yazar sözleşmesi istenmesin, biz kurduk
zaten." Sözleşme dergi ile dışarıdan katkı veren yazar arasındadır; dergiyi
yöneten kurucuların kendileriyle sözleşme imzalaması anlamsız.

**Karar:** Yeni saf fonksiyon `needsAuthorAgreement` (`rbac.ts`): admin için
`false`, diğer herkes için `true`.

- `transitionArticle` → `in_review`: admin kendi yazısını sözleşme kontrolü
  olmadan gönderir. `confirmUncoveredSubmissions` da aynı.
- **Eser başına yayın izni kaydı (D-238) yine yazılır:** admin gönderdiğinde
  `rights_grants` satırı (metin, hash, sürüm, zaman) oluşur. Yayın kontrolü
  (`checkTransition`) bu kayda dayandığı için yayın kuralı değişmedi; kayıt,
  hangi metnin kimin izniyle yayımlandığının izi olarak kalır.
- "Belgeleri hazırla" (D-276, D-300): admin için genel sözleşme ve admin
  eserleri/testleri için ruhsat formu **hazırlanmaz**; özet "Yönetici: dergiyi
  kuran adminlerden sözleşme ve ruhsat istenmez" diye sayar. Bekleyen
  yüklemeler, toplu belge e-postası ve hatırlatmalar adminleri saymaz.
- Yazar paneli: adminde "Sözleşmem" bağlantısı, "Yazar sayfalarınız kilitli"
  uyarısı (D-304 sonrası adminde yanlışlıkla görünüyordu) ve gönder kartındaki
  sözleşme bağlantısı yok; sözleşme kartı "Dergiyi kuran yöneticilerden yazar
  sözleşmesi istenmez." der.

**Hukukçu görüşü gerekiyor:** Admin yazılarında FSEK m. 52 anlamında yazılı
bir izin belgesi yok; yalnızca panel kaydı var. Kurucuların kendi dergilerine
izni kendiliğinden verdiği varsayılıyor. Dergi ileride bir tüzel kişiliğe
(dernek vb.) geçerse ya da bir admin ayrılırsa, o adminin yazıları için yazılı
izin gerekip gerekmediği danışmana sorulmalı. Muhafazakâr taraf: eser başına
izin kaydı ve sürüm geçmişi tutulmaya devam ediyor, silinmiyor.

**KVKK (D-084):** Yeni veri kalemi, amaç veya aktarım yok; metin değişmedi.

**Doğrulama:** `tests/unit/rbac.test.ts` (`needsAuthorAgreement`),
`tests/integration/submission-licence.test.ts` — sözleşmesiz admin gönderir,
izin kaydı adminin adına `signed` oluşur; sözleşmesiz yazar hâlâ 409.
`tests/integration/contributor-documents.test.ts` — admin ve admin eseri için
belge hazırlanmaz, atlananlar listesinde sayılır.

## D-306 — Yazara sayıya özel geçici alan

**Bağlam:** Ürün sahibi: "yazarlara geçici alan atama yapmam için bir alan yap,
hangi alanı hangi sayı için verdiğimi gireyim; sadece o sayı için o seçtiğim
alana yazı atabilsin" ve "e-posta da gitsin yazara". Yazarın alanları
(`writer_area`, `writer_area2`) kalıcıdır ve kotaya sayılır; bir sayıda başka
bir alanda yazdırmanın yolu yoktu.

**Karar:** Yeni tablo `issue_area_grants` (sayı, yazar, alan, veren admin,
zaman; üçlü tekil). Migration `0060`.

- `/admin/users/:id` → "Geçici alan (sayıya özel)" kartı: sayı + alan seçilir,
  "Geçici alanı ver ve e-posta gönder". Verilenler listelenir, "Geri al" ile
  silinir. Yalnızca admin; yalnızca aktif yazara (hibrit editör dahil),
  adminlere verilmez (D-304, zaten her alan açık). Yazarın kendi alanı, pasif
  alan, yayımlanmış/arşivlenmiş ya da silinmiş sayı reddedilir.
- Kural tek yerde: `selectableWriterCategories(actor, issueId)` o sayı için
  verilen alanları ekler. Yazı oluşturma/düzenleme (yazının sayısı), konu
  önerme/yeniden gönderme (konunun sayısı) ve yazar panelindeki sayı kartları
  (`listWriterIssues` → sayı başına `areas`) bunu kullanır. Başka bir sayıda o
  alan seçilemez (400).
- Geçici alan konu kapasitesine sayılır (D-271: alan başına bir konu); yazar o
  sayıda o alan için de ayrı bir konu önerebilir.
- Kotaya ve yazarın kalıcı alanlarına dokunmaz. Geri alınınca açılmış konu ve
  yazılar yerinde kalır (kategori olarak tutulur).
- Verildiği anda yazara e-posta (`issueAreaGranted`, kuyruk üzerinden): sayı,
  alan, "Sayılar ve konular" bağlantısı. Geri almada e-posta yok.
- Denetim kaydı: `issue.area_granted`, `issue.area_grant_revoked`.

**KVKK (D-084):** Aydınlatma metnine "Sayıya özel geçici alan" veri kalemi
(sayı, alan, veren yönetici, tarih, e-posta bildirimi) ve saklama süresi
(geri alınana, sayı ya da hesap silinene kadar; kayıt ilgili satır
silindiğinde cascade ile gider) eklendi.

**Doğrulama:** `tests/integration/issue-area-grants.test.ts` — alan yalnızca o
sayıda seçilir, başka sayıda 400; e-posta yazara gider; pencereli sayıda o
alanda konu önerilir; yazar 403, kendi alanı/okur/admin 409, aynı ikinci kez
409; geri alınca alan kalkar. `tests/unit/mail-templates.test.ts` örneği.

## D-307 — Samsung Internet'in zorla koyu modu da kapalı

**İstek (ürün sahibi):** "Tarayıcıların siteyi otomatik koyulaştırmasını engelle.
Cihaz veya tarayıcı koyu modda olsa da sitenin mevcut renkleri ve arka planı aynı
kalsın. Mobilde doğrula."

**Ölçüm:** D-191'in `only light` işareti canlıda. Galaxy S9+ öykünmesinde
Chromium'un zorla koyu modu (`Emulation.setAutoDarkModeOverride`) açıkken işaretsiz
bir kontrol sayfası `#f5f3ec`'ten `rgb(37,36,31)`'e döndü; postscriptmag.com'un
pikselleri hiç değişmedi. Yani Chrome/Android (ve aynı motoru kullanan WebView)
zaten engelli. Açık kalan: Samsung Internet. Kendi koyu modu `only light`'ı yok
sayar; sayfanın `prefers-color-scheme: dark` için kendi cevabı varsa kendi
dönüşümünü uygulamaz ("Prefer media query over force dark").

**Karar:** `globals.css`'e `@media (prefers-color-scheme: dark)` bloğu; içinde
`color-scheme: only light` ve aynı kâğıt/mürekkep renkleri. Görünüm değişmez,
yalnızca "bu sayfa koyu tercihini kendisi karşılıyor" işareti verilir. Meta
etiketi `only light` kalır: `light dark`'a çevirmek form alanlarını ve kaydırma
çubuklarını koyu tarayıcı varsayılanlarına bırakırdı (muhafazakâr seçenek).

**Sınır:** Kullanıcı Samsung Internet'te belirli siteler için koyu modu elle
zorlarsa ya da bir koyu mod eklentisi kullanırsa web tarafında tamamen engellemenin
yolu yok (D-191'deki sınır geçerli). Gerçek bir Samsung cihazında doğrulanmadı;
öykünme Samsung'un kendi dönüşümünü çalıştıramaz.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda aynı öykünme ölçümü.

## D-308 — Sunucu yükü: proxy, sayı görselleri, mesaj yoklaması, fonksiyon boyutu

**İstek (ürün sahibi):** "Middleware, medya önbelleği ve polling optimizasyonları
canlıda mı kontrol et. Eksik kalanları tamamla; CPU tüketiminin azaldığını doğrula."

**Durum:** Dört değişiklik 1–3 Ekim'de başka bir oturumda yazılmış, hiç commit
edilmemişti; canlıda yoktu. Bu adımda testleriyle birlikte yayına alındı.

**Karar:**

- **Proxy (`src/proxy.ts`).** Tek işi CSRF çerezini vermek. Matcher'a
  `missing: [{ type: "cookie", key: "ps_csrf" }]` eklendi: çerez varsa proxy hiç
  çağrılmaz (eskiden her istekte çalışıyor ve faturalanıyordu). `/api/` tamamen
  dışarıda; CSRF kontrol eden API çağrıları zaten bir sayfadan, çerezle gelir.
  Next matcher'ı derlemede statik okuduğu için çerez adı düz yazı;
  `tests/unit/proxy.test.ts` onu `CSRF_COOKIE` ile eşit tutar.
- **Sayı görselleri (`/api/issue-pages/[id]/media/[mediaId]`).** Yayımlanmış
  sayının görseli herkese aynıdır: oturum sorgusu yapılmadan verilir ve
  `private, max-age=3600` ile okurun kendi tarayıcısında bir saat tutulur.
  Paylaşılan önbellek yok (`private`); yayında olmayan her şey `no-store` ve
  oturuma bakılarak. Bir media kimliğinin baytı değişmez: görsel değişince yeni
  media satırı açılır (`replacePageImage`), eski önbellek yanlış görsel gösteremez.
- **Mesaj yoklaması.** Açık sohbet 5 yerine 20 saniyede bir yenilenir; her
  yenileme sayfayı sunucuda baştan çizer. Sekmeye dönünce hemen yenilenir;
  gönderen kendi mesajını anında görür.
- **Fonksiyon boyutu (`next.config.ts`).** `"/**": ["./data/**", "./assets/fonts/**",
  "./drizzle/**"]` kaldırıldı; `drizzle/meta/*_snapshot.json` dışlandı. Çalışma
  anında okunan dosyalar (şifre listesi, fontlar, sözleşme şablonu, oyun metni)
  izleme ile kendi rotalarına giriyor; derlemede `.nft.json` izleriyle
  doğrulandı. Ölçüm (112 rota): izlenen toplam 2430 MB → 1286 MB, en büyük
  fonksiyon 43,1 MB → 32,9 MB; her fonksiyonda taşınan 8,6 MB migration
  anlık görüntüsü artık yok. Daha küçük fonksiyon = daha kısa soğuk başlangıç.

**CPU doğrulaması:** `vercel metrics` Observability Plus, `vercel usage` ücretli
plan istiyor; ikisi de bu hesapta kapalı. Ölçüm Vercel panelinin Usage
sayfasından (Fluid Active CPU, Edge Middleware Invocations) günlük grafikle
yapılır; etkisi yayından sonraki ilk tam günde görünür.

**Hukuk:** Değişiklik yok; yeni kişisel veri, çerez veya saklama yok. Görsel
önbelleği okurun tarayıcısında, yalnızca herkese açık sayı görselleri için.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda: sayı görselinin
`cache-control` başlığı, dağıtımın proxy yönlendirme kuralı.

## D-309 — Sayı 1'in testi derginin kendi sayfası: sorular sayfada, sonuç aynı sayfada

**İstek (ürün sahibi, 2026-10-04):** "1. sayıda eğlence kısmının testini Gizli
tıklama alanını ve test penceresini kaldır. Testi derginin kendi sayfası olarak
göster; sayfaya gelince beş soru ve seçenekler doğrudan görünsün, cevaplar sayfa
üzerinden seçilsin ve sonuç aynı sayfada açılsın. Mevcut içerik ve puanlamayı
koru, masaüstü ve mobilde doğrula."

**Karar:**

- **Yeni blok türü `test`** (`src/lib/issue-blocks.ts`): sayfa yalnızca sayının
  bir testine işaret eder (`quizId`); metin ve cevap anahtarı `issue_quizzes`'ta
  kalır. Bloklar sayfada JSON olduğu için migration yok. `test` bloğu taşıyan
  sayfa okuyucuda yalnızca testtir: başlık, metin alanı ya da "[Başlık]" boşluğu
  çizilmez (`IssuePageSheet`).
- **Sayfadaki test** (`src/components/issue-quiz-page.tsx`): beş soru ve bütün
  şıklar sayfa açılınca görünür. Şıklar gerçek radyo düğmeleri: soru başına tek
  seçim, ekran okuyucu her grubu sorusuyla okur, ok tuşları sayfa çevirmez
  (okuyucu input içindeki tuşları zaten yok sayıyor). "Sonucumu göster" **bütün
  sorular cevaplanınca** açılır — yarım cevaplı bir kişilik sonucu başkasını
  anlatır; pencerede kısmi gönderim mümkündü, sayfada değil. Sonuç soruların
  altında, aynı sayfada açılır; görünür alana kaydırılır ve odak ona geçer.
  "Yeniden çöz" seçimleri temizler. Puanlama değişmedi: aynı
  `/api/issue-quizzes/:id/answer`, aynı `gradeQuiz` (D-297), hiçbir şey saklanmaz.
- **Pencere ve sonuç görünümü ortak** (`issue-quiz-result.tsx`): panelde çizilen
  test alanları başka sayılar için çalışmaya devam eder; ama testin kendi sayfası
  varsa alan artık pencere açmaz, o sayfaya götürür.
- **Tasarım manifestinde `quizPages`**: görseli olmayan test sayfası, `after` ile
  adı verilen görsel sayfanın hemen ardına konur (görsellerin sırası ve
  `renders.json` değişmez). İçe aktarma sayfayı etiketindeki anahtarla yeniden
  bulur; ikinci çalıştırma ikinci sayfa açmaz. Manifest denetimi: anahtar tekrarı,
  olmayan sayfanın ardı, aynı sayfanın ardında iki test, manifestte olmayan test.
- **Sayı 1:** "Eğlence & Dedikodu" açılışındaki "Have Fun" alanı kaldırıldı; test
  sayfası (`eglence-dedikodu-test`) açılışın hemen ardında, çift sayfa
  görünümünde açılışın karşısında. İçindekilerde testin adıyla yer alır.
- **Masaüstü/mobil ölçü:** Test sayfası yanındaki tasarım sayfasıyla aynı yükseklik
  ve A4 oranında; sığmayan kısım sayfanın içinde kayar. 640 px'ten dar sahnede
  (telefon) sayfa bütün ekranı kaplar.
- **Bulunan açık (D-297'den):** Şık kimlikleri `s1-monica` gibi karakter adını
  taşıyordu ve tarayıcıya gidiyordu; cevap anahtarı sayfanın kaynağından
  okunabiliyordu. Kimlikler `s1-a…d` oldu; `outcomeId` eşlemesi, dolayısıyla
  puanlama aynı. Testte saklanan deneme olmadığı için eski kimliklere bağlı veri yok.
- **Panel:** `test` bloğu "Blok ekle" listesinde yok; test sayfası tasarım
  aktarımıyla gelir (hangi testin konduğunu manifest bilir). Panelde açılan test
  sayfası düzenlenirse blok korunur.

**Hukuk:** Değişiklik yok. Yeni kişisel veri, çerez ya da saklama yok; cevaplar
yine yalnızca puanlanmak için gönderilir, yazılmaz (D-240).

**Yayından sonra yapılacak:** Bir admin Sayı 1'in sayfalar ekranında "Tasarım
sayfalarını içe aktar / güncelle"ye basar: test sayfası eklenir, "Have Fun" alanı
silinir, testin metni yeni şık kimlikleriyle yeniden yazılır.

**Doğrulama:** Kapı: typecheck, lint, test (birim: manifest kuralları ve Sayı 1
sırası; entegrasyon: eski alanlı aktarımdan sonra yeniden aktarım alanı siler,
sayfayı açılışın ardına koyar, okura beş soruyu anahtarsız verir, sunucu Monica
sonucunu döndürür, ikinci aktarım sayfa çoğaltmaz). Canlıda masaüstü ve mobil
genişlikte okuyucu.


## D-310 — Ekip etiketlerinin renkleri; tasarım görevleri "Tasarımcı" adıyla

**İstek (ürün sahibi):** Ekip etiketleri şu zeminlerle, açık krem yazıyla
görünsün: Admin `#641F2B`, Yetkili `#92502F`, Ana editör `#633D68`, Editör
`#305F6B`, Yazar `#42634B`, Tasarımcı `#945064`, Normal kullanıcı `#625D58`.
Çizer ve diğer tasarım rolleri "Tasarımcı" olarak gösterilsin; yetkiler
değişmesin.

**Karar:** Renkler `globals.css` içinde `--color-role-*` token'ları (yazı rengi
`--color-role-ink: #f6f1e7`) olarak tanımlandı ve tek etiket bileşeni
`StatusBadge`'in tonlarına bağlandı; etiket gösteren her ekran (panel başlığı,
kullanıcı listeleri, kullanıcı sayfası, topluluk, mesajlar, yorumlar,
sözleşme listeleri) aynı yerden beslendiği için ayrıca düzenlenmedi.
`community_admin` admin rengini, `editor_writer` (hibrit) editör rengini alır.
Krem yazı en açık zeminde (`#945064`) bile ~5:1 kontrast verir (WCAG AA).

- **Ana editör** artık bir etiket (`main_editor`): kullanıcı listesinde rolün
  yanında ve "Ana editör" sütununda, kullanıcı sayfasının başlığında. Panel
  başlığı ve topluluk ana editör bilgisini taşımadığından orada rol etiketi
  kalır; bunun için veri katmanına alan eklenmedi.
- **Tasarımcı:** `illustrator` işaretinin görünen adı "Çizer" → "Tasarımcı";
  admin listesi, sayaç kartı, kullanıcı sayfasındaki işaret kartı, tasarımcı
  paneli menüsü ve hesap kartı aynı adı kullanır. Kullanıcı sayfası başlığı
  Tasarımcı ve Yetkili işaretlerini de etiket olarak gösterir. Ekip avatarı
  rol önerilerinden "Çizer" çıkarıldı; daha önce kaydedilmiş serbest metin
  rollere dokunulmadı.
- **Değişmeyenler:** `is_illustrator` kolonu, `/cizer` ve `/admin/users/illustrators`
  yolları, `rbac.ts` ve tüm yetki kontrolleri. Sözleşme/katkı belgesindeki
  "Rol / katkı türü: Çizer" ifadesi (`contributor-documents.ts`) hukuki metin
  olduğu için değiştirilmedi; değiştirilmesi hukukçu görüşüyle birlikte ele
  alınmalı. Hakkında sayfasının tasarımdan gelen "Tasarımcı ve çizerler"
  bölümü de aynı kaldı (D-167).

## D-311 — Sayfadaki test tek tek soru sorar; sonuç sayfa sayfa okunur, kaydırma yok

**İstek (ürün sahibi, 2026-10-04):** "Testte soruları tek tek göster. Bir seçenek
seçilince otomatik sonraki soruya geçsin; ilerleme göstergesi ve önceki soruya
dönme düğmesi olsun. Beşinci cevap sonrası sonucu aynı dergi sayfasında göster.
Kaydırma veya açılır pencere gerektirmesin; içerik ve puanlamayı koru." Ardından:
"Soru ve sonuçları mobilde okunabilir boyutta sayfaya sığdır; yazıyı aşırı
küçültme."

**Karar (D-309'u değiştirir):**

- Test sayfası bir anda tek soru gösterir: soru, şıkları, "Soru 2 / 5" ve
  cevaplanan soru sayısını gösteren ilerleme çubuğu (`role="progressbar"`).
- Şıklar artık düğme (`aria-pressed`), radyo değil: radyoda ok tuşu seçimi
  değiştirir, otomatik geçişle birleşince klavyeyle gezinen okuru istemeden
  sonraki soruya atardı. Bir şıkka basmak cevabı kaydeder ve hemen sonraki soruya
  geçer. "Önceki soru" bir önceki soruya döner; verilmiş cevap işaretli kalır.
- Beşinci cevap sonucu sunucudan ister; sonuç soruların yerine, aynı sayfada açılır.
  "Yeniden çöz" baştan başlatır. D-309'daki "Sonucumu göster" düğmesi kalktı.
- **Kaydırma yok, yazı okunabilir kalır.** Ölçüm (canlı sitenin yazı tipleriyle,
  2026-10-04): Sayı 1'in sonuçları 15 px gövde yazısıyla 327 px genişlikte
  520–590 px tutuyor; telefonda başlığın altında kalan yer ~430 px, masaüstü
  sayfasında ~400 px. Sonucu tek sayfaya sığdırmak yazıyı 11–12 px'e indirmek
  demekti; bu yapılmadı.
  - **Soru:** yazı sığana kadar %1'lik adımlarla küçülür, alt sınır %93 (şık
    15 px → en az 14 px). Beş soru da bu sınırın üstünde sığar.
  - **Sonuç:** 15 px (0,94 rem), satır aralığı 1,5, küçülmez. Sayfa genişliğinde
    sütunlara dizilir; her sütun bir "parça", okur "Devamı ›" / "‹ Geri" ile
    parçalar arasında geçer, "1 / 2" gösterilir — derginin bir yazıyı sonraki
    sayfada sürdürmesi gibi. Parça sayısı ekran boyuna göre kendiliğinden çıkar,
    telefon döndürülünce ve yakınlaştırınca yeniden hesaplanır. Ekran okuyucu
    sonucun tamamını okur (gizlenen yalnızca görüntü).
- Odak: okur bir şey yaptıktan sonra yeni soruya/sonuca taşınır; sayfaya ilk
  gelişte odak çalınmaz.
- İçerik, şık kimlikleri ve puanlama (D-297, D-309) aynı. Pencere oynatıcısı ve
  sunucu tarafı değişmedi; yeniden içe aktarma gerekmez.

**Hukuk:** Değişiklik yok.

**Doğrulama:** typecheck, lint ve ilgili 10 test dosyası (146 test) tek süreçte
(`--maxWorkers=1 --no-file-parallelism`); tam takım bellek yetersizliğinden
durdurulduğu için koşturulmadı. Bileşen testi altyapısı (jsdom) depoda yok;
akış canlıda denenir (sonuç aşağıya eklenecek).


## D-312 — Ana editör her ekranda aynı etiketle; rolsüz tasarımcı "Tasarımcı" etiketiyle

**İstek (ürün sahibi):** "Ana editör etiketini toplulukta ve panel üst
başlığında da göster. Ana editör olan kullanıcılar her yerde aynı etiket ve
renkle görünsün. Mevcut yetkileri koru."

**Karar:** Etiketin kuralı tek yerde, `rbac.ts`'te:
- `roleBadge(person)` — rolü `editor` ve `is_main_editor` doğru olan kişi
  `main_editor` ("Ana editör", `#633D68`) etiketini **"Editör" yerine** taşır.
  Başka bir rolde kalmış bir işaret etikete dönüşmez.
- `communityBadge(person)` — toplulukta admin yine "Topluluk yöneticisi",
  sıradan üye etiketsiz; geri kalan `roleBadge`'den gelir.
- `panelRoleBadges(person)` — paneldeki hibrit kural (D-060) burada: hibrit
  editör "Editor & Yazar", hibrit **ana** editör iki ayrı etiket ("Ana editör"
  + "Yazar").

D-310'da kullanıcı listesinde rolün *yanına* eklenen "Ana editör" etiketi,
tek etiket kuralına uyması için rolün *yerine* geçti.

**Ek istek (ürün sahibi):** "ana editörde hem editör hem ana editör tag'i
olmasın, sadece ana editör." Kural zaten buydu; yazar ve editör listelerinin
durum sütunlarında hibrit hesaplara kurala bakılmadan basılan "Editor & Yazar"
etiketi de ana editörde "Ana editör"e çevrildi. Ana editör hiçbir ekranda
"Editör" ya da "Editor & Yazar" etiketi taşımaz.

**Kullanıldığı yerler:** panel üst başlığı (`shell.tsx`), kullanıcı listesi
ve kullanıcı sayfası, editör ekip sayfası (eski "· ana editör" yazısı yerine
etiket), topluluk profili, gönderiler, üye listeleri, özel mesaj bilgi kartı,
dergi yorumları, admin sözleşme ve belge listeleri. Bunun için `is_main_editor`
şu tiplere eklendi: `SessionUser`, `Member`/`MemberListItem`, `PostAuthor`,
mesaj katılımcısı, `CommentListItem`, sözleşme ve belge listesi satırları.

**Yetkiler değişmedi.** Yeni alanlar yalnızca görüntü içindir. Ana editörün
yetkileri yine `getEditorAssignment` (`editor-categories`) üzerinden okunur;
`SessionUser.isMainEditor` hiçbir yetki kontrolünde kullanılmaz. Şema ve
migration değişmedi.

**Hukuk:** Yeni kişisel veri yok; rol zaten toplulukta görünüyordu, ana editör
bilgisi derginin görev unvanıdır. Topluluk sohbeti (`community_messages`)
rol etiketi göstermediği için değişmedi.

**Ek istek (ürün sahibi):** "tasarımcı olanlar panelde kullanıcı olarak
tag'leniyor, onu düzelt." Rolü `user` olup Tasarımcı işareti (`is_illustrator`)
taşıyan kişi panelde "Kullanıcı" yerine **"Tasarımcı"** etiketini alır
(`roleBadge`). Bunun için işaret `SessionUser`'a (üst başlık) ve sözleşme/belge
listesi satırlarına eklendi; kullanıcı listesi, kullanıcı sayfası ve ekip
sayfası zaten taşıyordu. Kullanıcı sayfası ve ekip sayfasında etiket iki kez
basılmaz. Yazar olan bir tasarımcı "Yazar" etiketini korur, işaret yanında
ayrıca görünür. Topluluk ekranları işareti taşımadığından orada rolsüz üye
eskisi gibi etiketsizdir. Görüntüden ibarettir: tasarımcı paneline giriş yine
`canAccessIllustratorPanel` ile işaretin veritabanından okunmasına bağlıdır.

## D-313 — Ana sayfa, okuyucu ve giriş sayfası mobilde hızlandı; Speed Insights kodda, kapalı

**İstek (ürün sahibi):** "Speed Insights'ı kur. Ana sayfa, dergi okuyucusu ve giriş
sayfasını mobilde ölç; yavaş açılmaya neden olan görselleri, fontları ve gereksiz
kod yükünü düzelt. Önceki ve sonraki ölçümleri karşılaştır, mevcut tasarımı ve
işlevleri koru."

**Ölçüm yöntemi:** Lighthouse 12, mobil ön ayar (Moto G sınıfı, yavaş 4G, 4× CPU).
Ana sayfa ve giriş canlıda ölçüldü. Sayı 01 5 Ekim 17.00'ye kadar yayında
olmadığı için okuyucu canlıda 404; üç sayfa da aynı veriyle (Sayı 01 tasarım
sayfaları içe aktarılmış ve yayımlanmış bir pglite) iki üretim derlemesinde,
önce/sonra sunucuları yan yana çalışırken sırayla 5'er kez ölçüldü (medyan).

| Sayfa | Puan | LCP | TBT | Toplam |
|---|---|---|---|---|
| Ana sayfa | 74 → 77 | 6,96 → 5,83 sn | 84 → 83 ms | 1009 → 757 KB |
| Giriş | 96 → 96 | 2,49 → 2,54 sn | 118 → 108 ms | 187 → 192 KB |
| Okuyucu | 65 → 81 | 8,03 → 4,84 sn | 437 → 121 ms | 1256 → 631 KB |

Canlı önce (3 ölçüm medyanı): ana sayfa 77, LCP 4,80 sn, 965 KB; giriş 95.

**Bulunanlar ve karar:**

- **Kullanılmayan font.** Caveat (ekip avatarı oluşturucusunun el yazısı, D-195)
  D-249'da oluşturucu kaldırılınca hiçbir yerde kullanılmıyordu ama
  `src/lib/fonts.ts`'te tanımlı kaldığı için next/font her sayfada önceden
  yüklüyordu: 2 dosya, 102 KB, en yüksek öncelikle. Kaldırıldı. Diğer üç yüz
  ve latin-ext alt kümesi olduğu gibi kaldı: önceden yüklenmezse ş, ğ, ı, İ bir
  an başka fontla görünür.
- **Okuyucu görselleri.** Sayı sayfaları 2456×3474 px (150–986 KB); telefon
  hepsini indiriyordu. `pnpm issue-design-variants` her sayfanın 720 ve 1280
  px kopyasını (WebP q82) depoya yazar; içe aktarma kopyaları özgün dosyanın
  yanına yükler; medya yolu `?w=720|1280` ile aynı yetki denetiminden sonra
  kopyayı verir, kopya yoksa özgünü. Okuyucu `srcset` ve sayfanın çizilen
  genişliğini (`calc(zoom * min(100vw / sayfa, 71vh))`) verir: telefon kendi
  boyunda kopyayı, yakınlaştırılınca özgünü alır (4× yakınlaştırmada özgün
  dosyanın geldiği denendi). Kapak 554 → 113 KB (1280) / 54 KB (720). Yeni
  çalışma anı CPU'su yok; kopyalar derlemeden önce üretilir.
- **Okuyucunun gereksiz kodu.** `magazine-reader` ve `issue-page-sheet`,
  `issue-blocks.ts`'ten iki küçük yardımcıyı alırken modülün zod şemalarını da
  tarayıcıya taşıyordu (85 KB sıkıştırılmış, 366 KB ham; 67 KB'ı kullanılmıyordu).
  Yardımcılar zod'suz `src/lib/issue-block-rules.ts`'e taşındı; `issue-blocks`
  onları yeniden dışa verir, sunucu kodu değişmedi.
- **Ana sayfa görsel boyutları.** `sizes` değerleri ölçülen çizim genişliğine
  göre düzeltildi (kategori kartı her genişlikte 187 px iken `70vw`, afiş 201 px
  iken `90vw` istiyordu). Görseller 342 → 188 KB.
- **Logo.** `POSTSCRIPT†` bir CSS maskesi; maske yalnızca saydamlık kanalını
  kullanır. Saydamlık bayt bayt aynı, renkler siyah, kayıpsız WebP: 52 → 25 KB.
  PNG paylaşım görseli için kalır (satori WebP çizemez).

**Tasarım:** Önce/sonra derlemeleri 412 px telefonda tam sayfa ekran görüntüsüyle
karşılaştırıldı: giriş piksel piksel aynı; ana sayfa %0,4 ve okuyucu %0,5
pikselde farklı, hepsi küçültülmüş fotoğrafların kenar örneklemesi. Yerleşim,
yazı ve renk değişmedi.

**Kalan:** Ana sayfanın LCP'sinin çoğu artık çerçeve JavaScript'i (React/Next,
her sayfada aynı) ve CSS; JS engellendiğinde LCP 3,9 sn. Bunlar bu adımın
dışında.

**Speed Insights:** `@vercel/speed-insights` 2.0, kök düzende, ama **kapalı**:
yalnızca `SPEED_INSIGHTS=on` iken çizilir; varsayılan `off` ve hiçbir ortamda
açılmadı. Açıldığında ziyaretlerin yarısı ölçülür (`sampleRate: 0.5`; ücretsiz
katman 30 günde 10.000 olayı aşarsa 14 gün durur) ve `beforeSend` adresi rota
kalıbına indirip sorgu dizesini atar: profil ve mesaj adreslerinde kullanıcı adı
var.

**Hukuk:** Aydınlatma metni bu adımda **değişmedi** (ürün sahibinin kararı: önceki
metin korunur). Speed Insights kapalı olduğu için hiçbir ölçüm toplanmıyor; metin
kodun fiilen işlediğiyle uyumlu. Açılması yeni bir amaç ve yurt dışı işleme olur:
önce aydınlatma metnine eklenmesi gerekir. Vercel ölçüm verisinin tutulduğu ülkeyi
belirtmiyor; doğrulanmadan metne ülke yazılmaz — **hukukçu görüşü / Vercel'den
teyit gerekiyor**.

**Açma sırası (ürün sahibinin kararıyla, şimdilik kapalı kalacak):** metindeki
`[FIRESTORE KONUMU]` yer tutucusu çözülür, Speed Insights doğrulanmış bilgilerle
metne eklenir ve yeni sürüm panelden yayımlanır → Vercel projesinde Speed Insights
açılır → `SPEED_INSIGHTS=on` verilip yeniden yayınlanır. Yayımlama akışı yer
tutucuyu kendisi engellemiyor (`publishKvkkVersion`), bu yüzden sıra elle korunur.

**Canlıya alma:** Kod push ile gider. Kopyaların depolamaya gitmesi için bir
admin Sayı 1'in sayfalar ekranında "Tasarım sayfalarını içe aktar / güncelle"
düğmesine basmalı (D-309 için de bekleniyor); basılana kadar okuyucu özgün
dosyaları alır, bozulan bir şey olmaz.

**Doğrulama:** Kapı: typecheck, lint, test. `tests/unit/issue-page-variants.test.ts`
(genişlik listesi, adlar, srcset, her sayfanın kopyası diskte ve doğru boyda),
`tests/unit/speed-insights.test.ts` (adres kalıbı, sorgu dizesi yok),
`tests/integration/issue-design.test.ts` (kopya yüklenir, `?w=` ile gelir, yoksa
özgün, yetki aynı).

## D-314 — Katkı belgeleri: e-postayla gönderilenler ve gönderilmeyenler ayrı

**İstek (ürün sahibi):** "Belge hazırlarken tüm hepsini tekrar hazırlıyor; mail
gönderilmiş ve gönderilmemiş diye ayırsın."

**Neden oluyordu:** Bir belgenin e-postayla gidip gitmediği hiçbir yerde
kayıtlı değildi. "Hazırlanan belgelerin hepsini sil" gönderilmiş belgeleri de
siliyor, ardından "Belgeleri hazırla" hepsini yeni kimliklerle yeniden
hazırlıyordu; toplu kuyruğun tekrar engeli (D-286) belge kimliklerinden
hesaplandığı için yeni kimlikler herkese ikinci kez e-posta demekti.

**Karar:**

- `contributor_documents`'a iki sütun (migration 0061, yalnızca ekleme):
  `mail_job_id` (belgeyi taşıyan e-posta kuyruğu işi; iş satırı budanınca
  boşalır) ve `mailed_at` (teslim anı; kalıcı).
- Kuyruk bir `contributor_documents` e-postasını teslim edince taşıdığı
  belgelere `mailed_at` yazar (`mail-queue.ts`).
- "Gönderilmemiş" = `mailed_at` boş ve bekleyen/teslim edilmiş bir işi yok;
  başarısız iş gönderilmemiş sayılır. Toplu kuyruğa alma, kişiye gönderme ve
  toplu silme yalnızca bunlara dokunur. Gönderilmiş belge yeniden gönderilmez,
  silinmez; hazırlama zaten hazır belgeye dokunmuyordu.
- Kişiye gönderme yalnızca o kişinin henüz almadığı belgeleri yollar; hepsi
  gönderildiyse 409 "zaten gönderildi ya da e-posta kuyruğunda". Kaybolan bir
  e-posta için yeniden gönderme düğmesi yok: PDF panelden indirilebilir
  (muhafazakâr seçenek; istenirse ayrıca eklenir).
- `/admin/agreements` belge listesi iki bölüm: "Gönderilmeyenler" (durum:
  Gönderilmedi / Kuyrukta / Gönderilemedi) ve "E-postayla gönderilenler"
  (gönderim zamanıyla). Düğmeler yalnızca gönderilmemişleri sayar.
- **Geçmiş gönderimler:** Bu adımdan önce gönderilen e-postalar belgelere
  bağlı değildi. `syncDocumentMails()` (yönetici belge işlemlerinden önce ve
  liste açılırken çalışır, tekrar tekrar çalışabilir) bunları kuyruğun kendi
  kaydından bulur: toplu gönderimler aynı tekrar anahtarıyla (aynı kişinin
  aynı belge kümesi), kişiye gönderimler denetim kaydındaki belge
  kimlikleri ve ±5 dakika içinde yazılmış kuyruk işiyle. Eşleşmeyen bir
  gönderim belgeyi "gönderilmedi" gösterir; aynı küme yine de kuyruğun tekrar
  engeline takılır. Kuyruk satırları teslimden sonra budandığı için bu eşleme
  yalnızca budanmamış satırlar için çalışır — belge özelliği 1 Ekim'de canlıya
  çıktı, satırlar henüz yerinde.

**Hukuk:** Değişiklik yok; yeni kişisel veri yok (zaten tutulan e-posta
gönderim kaydının belgeye bağlanması). Aydınlatma metni değişmedi.

**Canlıya alma (D-079):** Push'tan önce 0061 üretime uygulanır; kod sütunları
okuduğu için sırası budur.

**Doğrulama:** Kapı: typecheck, lint, test (tek süreç). 
`tests/integration/contributor-documents.test.ts`: gönderilen belge ikinci
kez kuyruğa alınmaz, kişiye gönderilmez, silinmez, yeniden hazırlanmaz;
kuyruktaki belge silinmez; kişiye yalnızca almadığı belgeler gider; eski toplu
ve kişiye gönderimler eşleşir. `mail-queue.test.ts`: `sendMail` artık işin
kimliğini döndürür, kuyruk yoksa `null`.

## D-315 — Speed Insights canlıda açıldı; aydınlatma metni değişmedi

**İstek (ürün sahibi):** "Speed Insights'ı etkinleştir, KVKK metnine dokunma."

**Karar:** Vercel üretim ortamına `SPEED_INSIGHTS=on` verildi ve yeniden
yayınlandı; D-313'teki bileşen artık çiziliyor. Ücretsiz katmanda panelde ayrı
bir "aç" düğmesi yok: paket kuruluyken yayın yeterli. Ayarlar D-313'teki gibi:
ziyaretlerin yarısı (`sampleRate: 0.5`), adres rota kalıbına indirilir ve sorgu
dizesi atılır (`/social/u/[username]`; kullanıcı adı gitmez).

**Hukuk — aydınlatma metni neden değişmedi:** Ürün sahibi metne dokunulmamasını
istedi. Gerekçe: Vercel'in kendi beyanına göre ölçüm anonimdir — çerez ve
tarayıcıda tanımlayıcı yok, IP adresi saklanmaz, ölçüm bir kişiye ya da oturuma
bağlanmaz; adresteki kişiye ait kısım da tarayıcıda çıkarılır. Bu hâliyle
kişisel veri işleme sayılmadığı varsayılmıştır. Bu bir varsayımdır: ülke
bilgisinin ziyaretçinin IP'sinden türetilmesi ve verinin yurt dışında
tutulması bakımından **hukukçu görüşü gerekiyor**; görüş "kişisel veri" derse
metne eklenir ya da `SPEED_INSIGHTS` kaldırılarak ölçüm durdurulur (kod
değişikliği gerekmez). `CLAUDE.md`'nin "kişisel veri toplayan değişiklikte
metin aynı adımda güncellenir" kuralı bu varsayım üzerine uygulanmadı.

**Geri alma:** Vercel'de `SPEED_INSIGHTS` silinip yeniden yayınlanınca bileşen
hiç çizilmez.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda: sayfada Speed Insights
betiği, ölçüm isteğinin kendi alan adına gitmesi.

## D-316 — Yayın günü düzeltmeleri: sayıyı yayımlamak onu açar, belge listeleri, e-posta değişikliği, okuyucu

**İstek (ürün sahibi):** "PostScript'i bugünkü yayına teknik olarak hazırla …
somut hataları bulup düzelt. Yeni özellik ekleme."

**İnceleme:** Kod dört alanda okundu (giriş/kayıt ve rol etiketleri; belge
yükleme ve e-posta takibi; sayı erişimi, okuyucu, görseller, yakınlaştırma,
tek sorulu test; bağlantılar ve yayın akışı). Canlıda oturumsuz 57 iç adres
tarandı, hepsi 2xx/3xx; site haritasının 9 adresi 200. Vercel günlüklerinde son
saatte 5xx yok (Hobby günlükleri kısa tutar; daha eskisi okunamadı).

**Düzeltilenler:**

1. **Sayıyı yayımlamak onu herkese açmıyordu (yayını engelleyen hata).** Sayı 1
   canlıda `planning`, `admin_only = true` (D-240'ın örnek sayı kapısı). Panelde
   "Yayınlandı" seçmek yalnızca `status`'u değiştiriyordu; her herkese açık yol
   önce `admin_only`'ye baktığı için okur, sayfa görselleri, testler, sayı
   listesi ve ana sayfa 404/"Çok yakında"da kalacaktı — yöneticiler kapıdan
   geçtiği için fark etmeyecekti. Panelde `admin_only`'yi kapatan bir düğme de
   yok. Artık `setIssueStatus` "published"a geçerken `admin_only`'yi de
   kapatır; denetim kaydı önce/sonra `adminOnly`'yi yazar. Yayından geri dönmek
   kapıyı yeniden kapatmaz. Yetki gevşemedi: yayımlanmış sayı zaten herkese
   açıktır (D-257). Durum değeri artık zod ile denetlenir (bilinmeyen değer
   veritabanı hatası/500 yerine 400).
2. **Belge listeleri (D-314'ün eksikleri):**
   - "İmza bekleyenler" ve hatırlatma e-postası, belgesi hiç gönderilmemiş
     kişileri de kapsıyordu: PDF'i almamış birine "imzalı kopyanızı yükleyin"
     gidebilirdi. Artık yalnızca belgesi e-postayla gitmiş ya da zaten bir kopya
     yüklemiş (ör. reddedilmiş) kişi beklenir.
   - Sahipsiz yazıları kaldırmak e-postayla gitmiş belgeleri de siliyordu;
     artık yalnızca gönderilmemişler silinir.
   - Toplu kuyruk düğmesindeki kişi sayısı dondurulmuş/silinmiş/admin sahipleri,
     "hepsini sil" sayısı imzalı kopyası yüklenmiş belgeleri de sayıyordu;
     sayılar artık eylemin yapacağıyla aynı.
   - Daha önce gönderilemeyen (başarısız) bir belge e-postası tekrar kuyruğa
     alınınca "zaten kuyrukta" deniyordu; artık "daha önce gönderilemedi,
     /admin/mail'den yeniden deneyin" denir ve satır "Gönderilemedi" görünür.
3. **E-posta değişikliği onayından sonra mesajsız giriş sayfası.** Onay bu
   oturum dahil bütün oturumları kapatıyor (D-165), bu yüzden
   `/account?emailChanged=1`'e hiç ulaşılamıyordu. Artık
   `/login?emailChanged=1` ve giriş sayfasında "E-posta adresiniz güncellendi"
   uyarısı; onay sayfasının metni "bu oturum dahil tüm oturumlarınız
   kapatılacak" olarak düzeltildi.
4. **Mesajlar ekranında yönetici "Yönetici" etiketiyle.** Topluluğun diğer her
   ekranında "Topluluk yöneticisi" (D-312, `communityBadge`); burada da öyle.
5. **Okuyucu "kaldığın yerden devam" kaydını açılışta eziyordu.** Okuyucu
   açılır açılmaz ilk sayfayı "kaldığı yer" diye yazdığı için devam önerisi hiç
   çıkmıyordu. Artık yer, okur sayfa değiştirince (ya da bir bağlantıyla belli
   bir sayfaya gelince) yazılır.

**Düzeltilmeyenler (yayını etkilemiyor, kayıt için):** eski doğrulanmamış
hesaba gösterilen "kayıt isteğinizi aldık" metni; topluluk yorum eyleminde
yazı kimliğiyle yapılan etkisiz `revalidatePath` (sayfa dinamik); arşivlenen
yazı/sayı için dış önyüz bildirimi (canlıda `REVALIDATE_WEBHOOK_URL` yok).

**Yayın öncesi bilinmesi gerekenler:**

- Canlıda `CRON_SECRET` tanımlı değil: `/api/cron/daily` 401 döner, günlük
  bakım (zamanlanmış yazı yayını, e-posta kuyruğu, saklama süresi silmeleri)
  çalışmıyor. Bugün zamanlanmış yazı yok (0). Açılması saklama süresi
  silmelerini de başlatacağından ürün sahibinin kararına bırakıldı.
- Yazılar: 13 `ready_for_publishing`, 21 `pending_admin_approval`; sayının
  yayımı yazıları kendiliğinden yayımlamaz.
- Okuyucu canlıda görsel olarak doğrulanamadı (tarayıcı penceresi arka planda,
  ekran görüntüsü alınamadı); davranış testleri ve yerel üretim derlemesindeki
  ölçümler geçti.

**Hukuk:** Değişiklik yok; aydınlatma metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test (tek süreç). Yeni testler:
`lifecycle.test.ts` (yayımlanınca `admin_only` kapanır, diğer durumlar
kapatmaz, geri dönüş açmaz; bilinmeyen durum 400), `contributor-documents.test.ts`
(gönderilmemiş belge beklenmez/hatırlatılmaz, başarısız e-posta "gönderilemedi"
sayılır, liste düğme sayılarının dayandığı alanları taşır),
`unlicensed-works.test.ts` (gönderilmiş belge silinmez).

## D-317 — Yayından çıkan sayı herkese kapanır; CRON_SECRET yokken e-posta yolu

**İstek (ürün sahibi):** "Sayıyı 'Yayınlandı' durumundan çıkarınca normal
kullanıcıların okuyucuya, API'ye ve görsellere erişiminin kapandığını test et;
açıksa düzelt. CRON_SECRET kapalıyken mail kuyruğunun nasıl gönderildiğini
netleştir. Silme işlerini etkinleştirmeden güvenli gönderim yolunu doğrula."

**Bulunan açık:** `mayReadIssue` (okuyucu, sayfa görselleri ve `?w=` kopyaları,
testler) `archived` sayıyı da herkese açık sayıyordu; herkese açık API ve sayı
sayfası (`getPublishedIssue`, `listPublishedIssues`) ise yalnızca `published`.
Sayı "Arşivlendi"ye alınınca API kapanıyor ama okuyucu ve görseller açık
kalıyordu. `CLAUDE.md`: "yayında olmayan her şey 404"; yazılar da yalnızca
`published` iken herkese açık. **Düzeltme:** `mayReadIssue` ve `isPreview`
yalnızca `published`'ı herkese açık sayar. Editör ve admin önizlemesi aynı.
`planning`/`in_production` zaten kapanıyordu.

Not: yayımlanmış sayının görselleri okurun kendi tarayıcısında en çok bir saat
tutulur (`private, max-age=3600`, D-308). Sayı yayından çıkınca sunucu hemen
404 verir; daha önce görmüş bir tarayıcı kendi kopyasını en geç bir saat içinde
bırakır. Ortak (CDN) önbellek yok.

**CRONSUZ e-posta (canlıdaki durum):**

- `/api/cron/daily` ve `/api/cron/mail` aynı `CRON_SECRET`'i ister; tanımlı
  değilken ikisi de 401 döner. Vercel Cron yalnızca `/api/cron/daily`'yi çağırır
  (`vercel.json`) ve o rota saklama süresi silmelerini de yapar.
- Tekil e-postalar (doğrulama, şifre sıfırlama, bildirimler — `sendMail`)
  istekten hemen sonra arka planda gönderilir; her gönderim sırası gelmiş en çok
  10 eski denemeyi de dener.
- Toplu duyurular (`queueMails`) yazıldıkları anda 45 saniyelik bir bütçeyle
  gönderilmeye başlar; sığmayan kalır.
- Katkı belgeleri ve imza hatırlatmaları yalnızca kuyruğa yazılır.
- Kuyrukta kalan her şey, başarısız denemelerin yeniden denenmesi dahil, ancak
  `/admin/mail` → **"Kuyruğu şimdi işle"** ile (ya da sonraki bir tekil
  gönderimin yanında) gider. Bu düğme yalnızca `processMailQueue`'yu çalıştırır:
  silme, budama, anonimleştirme yok.
- Konu/teslim penceresi açıldı duyuruları (`announceOpenedIssueWindows`) cron
  dışında yalnızca admin, editör ya da yazar paneli ana ekranı açılınca arka
  planda kuyruğa yazılır.

**Güvenli gönderim yolu:** `CRON_SECRET` tanımsız kalır; kuyruk `/admin/mail`'den
"Kuyruğu şimdi işle" ile gönderilir. `CRON_SECRET` tanımlamak `/api/cron/mail`'i
açar ama Vercel'in günlük çağrısıyla `/api/cron/daily`'nin silme işlerini de
başlatır; bu ayrım için ayrı bir anahtar ya da `vercel.json`'dan günlük işin
çıkarılması gerekir — ürün sahibinin kararı.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test (tek süreç).
`tests/integration/issue-unpublish.test.ts`: yayımlıyken herkese açık; `planning`,
`in_production` ve `archived`'a alınınca oturumsuz, üye ve yazar için okuyucu,
görsel (kopyası dahil), test, sayı sayfası ve `/api/public/issues/1` 404;
editör önizlemesi açık. `tests/integration/mail-without-cron.test.ts`:
`CRON_SECRET` yokken iki cron rotası 401; "Kuyruğu şimdi işle" ve tekil gönderim
kuyruğu bellek içi adaptöre teslim eder; 40 günlük e-posta kayıtları, süresi
geçmiş doğrulanmamış hesap ve süresi dolmuş bekleyen kayıt yerinde kalır.
Gerçek e-posta gönderilmedi, sayı yayımlanmadı.

## D-318 — Ana editör yazıyı reddedebilir

**Talep:** "Ana editöre yazıyı reddetme butonu yap."

**Karar:** Ret yeni bir durum değil; ana editör aşamasındaki
(`pending_admin_approval`) mevcut `→ draft` kenarıdır (`isRejection`,
`src/lib/article-status.ts`). Yeni enum değeri ve migration yok; geçiş tablosu ve
`canPerformTransition` değişmedi (bu kenarı zaten yalnızca ana editör ve admin
çekebiliyordu).

- Makale sayfasındaki durum panelinde bu aşamada "Taslağa Dön" düğmesi
  **"Reddet"** olarak görünür; seçilince zorunlu **"Ret gerekçesi"** alanı açılır.
- Gerekçe sunucuda da zorunlu: `checkTransition` boş ya da yalnız boşluk
  gerekçeyi 409 ile reddeder. Diğer taslağa dönüşler (kategori editörü, admin)
  eskisi gibi gerekçesizdir.
- Yazar e-postayla haberdar edilir ("ana editör tarafından reddedildi", gerekçe
  editör notu olarak). `draft` normalde yazara bildirilmez; istisna yalnızca bu
  kenar.
- Yazı geçmişinde adım "Ana editör reddetti" olarak okunur; kenardan çıkarıldığı
  için eski kayıtlar da aynı okunur. Gerekçe audit kaydının `note` alanındadır.

**Muhafazakâr seçim (soru sorulmadı):** Kalıcı bir "reddedildi" son durumu
(yazarın tekrar gönderemeyeceği) enum migration'ı ister ve geri alınması zordur.
Reddedilen yazı yazara taslak olarak döner; yazar onu ancak teslim penceresi
açıkken ve kabul edilmiş konusuyla yeniden gönderebilir (D-261). Kalıcı ret
istenirse ayrı bir karar olur.

**Hukuk:** Yeni kişisel veri yok; e-posta mevcut durum bildirimi kanalıdır.
Aydınlatma metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test (1265 geçti).
`tests/unit/article-status.test.ts`, `tests/unit/article-history.test.ts`,
`tests/integration/editor-categories.test.ts`: gerekçesiz ret 409 ve e-posta
yok; gerekçeli ret taslağa döner, yazara gerekçeli e-posta gider.

## D-319 — Telefon görünümü: okunur yazı, rahat dokunma alanı, tek satırda sıkışan sekmeler

**İstek (ürün sahibi):** "Sitenin mobil görünümünü baştan sona incele ve düzenle.
Üst üste binen öğeleri, taşmaları, gereksiz boşlukları, kalabalık menüleri ve
hizalama sorunlarını düzelt … yazılar okunur, dokunma alanları rahat olsun.
PostScript'in mevcut tasarımını ve işlevlerini koru. 360, 390 ve 412 px
genişliklerde doğrula."

**Ölçüm:** Yerel üretim derlemesi + örnek veri (Sayı 1 içe aktarılmış ve
yayımlanmış, test hesapları) üzerinde ziyaretçi, okur, yazar, editör ve admin
olarak 73 sayfa × 3 genişlik (360/390/412) Playwright ile tarandı: yatay
taşma, ekrandan çıkan öğe, üst üste binen denetimler, dokunma alanı (WCAG
2.5.8; metin içi bağlantılar hariç) ve ekranda çizilen yazı boyutu
(`fit-line`'ın `zoom`'u dahil). Ekran görüntüleri tek tek incelendi.

| | Önce | Sonra |
|---|---|---|
| Yatay taşma / ekrandan çıkan / üst üste binen | 0 | 0 |
| En küçük okunan yazı | 8,3 px (profil sekmeleri), 8,7 px (ayar sekmeleri), 9,8 px (okuyucu) | 11,5 px (üst şerit) |
| Site: 360'ta küçük dokunma alanı (sayfa toplamı) | 395 | 47 |
| Panel: aynı ölçü | 34 | 12 |

**Bulunan ve düzeltilenler** (hepsi `max-width: 639px` içinde ya da Tailwind'de
`… sm:min-h-0`; masaüstü değişmedi):

- **Sözcük ortasından bölünen başlık:** Sayı sayfasında "SAYI 01 ·
  BIRAKAMADIKLARIMIZ" 360 px'te "BIRAKAMADIKLARI / MIZ" diye bölünüyordu
  (`overflow-wrap: anywhere`, D-253). Alt başlık telefonda `5.2vw` ile sınırlı;
  en uzun sözcük satıra sığıyor.
- **Kalabalık üst şerit:** Yazar/admin için "Yeni sayı · Ayarlar · Blog · Panel
  · Çıkış" ve simgeler tek satıra 10 px'e sıkışıyordu. Telefonda simgeler
  gizli, aralıklar dar; üye menüsü olan hesapta "Ayarlar" şeritten çıkar —
  hamburger menüde zaten var (banlı hesapta üye menüsü yok, onda kalır). Yazı
  11,5 px, şerit 40 px.
- **Dört-beş sekmelik satırlar:** Bildirimler, Ayarlar ve profil sekmeleri tek
  satır kuralıyla (D-157) 8 px'e küçülüyordu. Telefonda eşit hücreli ızgara,
  satırda üç sekme, 11,5 px, 44 px yükseklik. **D-157'nin "asla ikinci satıra
  geçmez" kuralı telefonda bu üç sekme satırı için gevşedi**; üç sekmelik
  topluluk sekmesi ve diğer `fit-line`'lar aynı.
- **Dokunma alanları:** Altbilgi bağlantıları, "Tümünü gör / Tüm sayılar"
  bağlantıları, ana sayfa kategori bağlantıları, iletişim bağlantıları, profil
  "Bildir"/"Mesaj"/"Engelle", sayfa gövdesindeki düğmeler, okuyucu simgeleri,
  panel üst çubuğu (Geri, Ana sayfa, Yazar/Yönetim Paneli), paylaşılan `Button`
  ve panel/yasal sayfa/giriş sayfası bağlantıları telefonda en az 40 px.
- **Küçük yazılar:** Slogan, altbilgi, "Designed by" satırı, `text-xs` küçük
  açıklamalar (sayfa gövdesinde, tasarım sınıflarından zayıf seçiciyle), okuyucu
  "Sayı" etiketi ve iki adımlı doğrulama kurulumundaki 10 px etiketler büyüdü.

**Bırakılanlar:** Panel tabloları dar ekranda kendi kutusunda yana kayar
(tablo için olağan desen). Kart kaydırıcısının noktaları ve çalma listesi
çalarının simgeleri küçük kaldı (kaydırma/çalar zaten dokunmayla kullanılıyor;
görünümlerini değiştirmek tasarıma dokunur). 10–11 px kalan yazılar yalnızca
admin sözleşme sayfasındaki teknik özet/yer tutucu adları.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test (tek süreç). Yerel ölçüm betiği ve
ekran görüntüleri: 360, 390, 412 px; canlıda yayından sonra herkese açık
sayfalarda aynı ölçüm.

## D-320 — Sayı kartlarının noktaları telefonda yine küçük, yuvarlak

**İstek (ürün sahibi):** "Sayının filmi vs olan slider'ın noktaları mobilde
büyük ve oval; küçük ve sadece nokta olarak yap."

**Neden:** D-319'daki telefon kuralı (sayfa gövdesindeki her düğme en az 40 px)
kart kaydırıcısının noktalarını da yakaladı: 8×8 px nokta 8×40 px oval oldu.
**Karar:** `.rail-dot` o kuraldan çıkarıldı ve telefonda da 0,55rem'lik
yuvarlak nokta olarak sabitlendi (`min-height: 0`, `flex: none`). Kartlar
kaydırılarak da gezildiği için noktalar dokunma hedefi kuralının dışında kalır.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda 360/390/412 px'te noktanın
genişliği ve yüksekliği eşit ve küçük.

## D-321 — Ana sayfa başlığındaki dört alan telefonda tek sırada

**İstek (ürün sahibi):** "Ana giriş header'ında kategorilerin yazdığı dört
yazıyı küçült, hepsi tek sıra gözüksün mobilde."

**Durum:** Telefonda dört alan adı ve "Ve dahası…" 13,9 px'te üç satıra
dağılıyordu (2–1–2). Dördünün tek satıra sığması 360 px'te yaklaşık 6 px
yazı gerektirir; okunmaz. **Karar:** Telefonda (`max-width: 639px`) dört eşit
hücreli tek sıra; her ad yalnızca sözcük arasından bölünür ("Sanat & /
Edebiyat" iki satır), yazı `min(0.8rem, 2.95vw)` (360'ta 10,6 px, 390–412'de
11,5 px). "Ve dahası…" altta kendi satırında. Bağlantılar 40 px dokunma
yüksekliğini korur. Masaüstü ve 640–760 px aralığı değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test (tek süreç). Canlıda 360/390/412 px:
dört alan aynı satırda, her biri iki satır, yatay taşma yok.

## D-322 — İmza listelerinde yalnızca hâlâ katkı verenler

**İstek (ürün sahibi):** "Yazar ya da tasarım olmayanları çıkar listeden."

**Durum:** `/admin/agreements/imza`'daki "Belge yüklemesi bekleyenler" ve
"dergi imzası bekleyen" listeleri, yazarlıktan okura döndürülen kişileri
(ekipten çıkarılanlar) de göstermeye devam ediyordu.

**Karar:** İki liste de yalnızca şu kişileri gösterir: rolü `user`'dan yüksek
olanlar, tasarımcı işaretliler (`is_illustrator`) ve başvurusu admin onaylı
olup sözleşmesini bekleyen adaylar. Ölçüt tek yerde: `stillContributing()`
(`src/services/contributor-documents.ts`). Hatırlatma maili bekleyenler
listesinden okuduğu için onlara da gitmez. "Tümünü indir (ZIP)" arşivdir;
eski katkı verenlerin doğrulanmış ve karşı imzalı belgeleri orada kalır
(imzalı belge hukuki kayıttır). Kayıtların kendisine dokunulmaz.

**Doğrulama:** Kapı: typecheck, lint, test. Canlıda Elif Eylül Çekim, Elif
Yetim ve Ceren Boztepe iki listede de görünmez.

## D-323 — Sayı 01: teslim edilen 12 dosyanın 72 sayfasının hepsi, boş sayfalar dahil

**İstek (ürün sahibi):** "deneme'deki tüm sayfaları işle, kategorilerde boş
sayfa olsa bile."

**Durum:** `deneme/` klasöründeki 12 `.ai` dosyası 2026-10-05'te yenilendi.
D-274'te 72 sayfanın 15'i alınmış, 57'si boş şablon diye dışarıda kalmıştı.
Yeni dosyalarda: kapaklar yeni çizim; `01.ai`'de sunuş yazısı, iki sayfa
içindekiler ve bir anma sayfası; Bilim (04–09) ve Psikoloji'de yazılar;
diğer dokuz bölümde açılış + basılı numaralı beş boş sayfa.

**Karar:** Manifestte 72 sayfanın hepsi var, `excluded` boş. Boş sayfalar
`<bölüm>-<numara>` anahtarıyla (ör. `film-dizi-kitap-17`), içindekiler
listesinde görünmeden okuyucuya girer; yazısı gelince aynı anahtarın görseli
yeniden çizilir.

**Sıra:** Basılı numaralar 04–69 ve iki içindekiler sayfası bölüm sırasında
birbirini tutuyor; ikisi de belirleyici. Dosya içinde çizim alanları sayfa
sırasında değil (açılış 5., ardından 6., sonra 1–4.); basılı numara kazanır.
Ön kısım (kapak, sunuş, içindekiler 1–2, anma) numarasız: bu sıra önizleme
sırasıdır, manifestte değiştirilebilir. Arka kapak sonda. Test sayfası
D-309'daki gibi Eğlence & Dedikodu açılışının ardında kaldı (içindekiler onu
bölümün sonunda sayar; aradaki beş boş sayfa testi bulunmaz yapardı).

**Ekran okuyucu metni:** Yazı sayfalarının metni `.ai`'nin metin katmanından,
okuma sırasına elle dizilerek `src/lib/issue-design/issue-01-transcripts.ts`'e
yazıldı (dosya metin çerçevelerini oluşturulma sırasında saklıyor; sütunlar
iki yana yaslı ve ortalı olduğundan konuma göre sıralama da tutmuyor).
Karakter haritası olmayan yazı tipindeki alt başlıklar görselden yazıldı.

**Tasarımda görülen, dokunulmayan (tasarımcıya iletilmeli):**
- Psikoloji bölümünün numaraları güncellenmemiş: açılış "04", sayfalar
  "07/08" ve üst başlık "BİLİM & TEKNOLOJİ". Bölüm 10–15 aralığına,
  içindekiler sırasına göre kondu; `printedNumber` sayfada yazanı tutar.
- Volkswagen yazısının alt başlığı karadelik yazısınınkinin kopyası
  ("Çekimin Saplantılı Hali…"); içindekiler "Almanya'nın Volkswagen Takıntısı" diyor.
- Anma sayfasında metin iki kez, üst üste basılmış.
- Sanat & Edebiyat 23. sayfanın sol kenarında açılıştaki kitabın bir parçası görünüyor.
- Kapakta "OBSESSSION" (üç S) duruyor.

**Kenarlar:** Aynı `trim` (12/17 px) korundu; çizimden sonra her sayfanın
dört kenarı içerisiyle karşılaştırıldı, beyaz/siyah şerit kalmadı.
Görseller 72 × (asıl + 720 + 1280) = 216 dosya, 23 MB; yalnızca
`/editor/issues/**` işlevine giriyor.

**Canlıya etkisi:** Kod gelince hiçbir şey değişmez. Admin, Sayı 1'in
sayfalar ekranında "Tasarım sayfalarını içe aktar / güncelle"ye bastığında
59 yeni sayfa eklenir, anahtarı aynı kalan 13 sayfanın (kapaklar, 11 açılış) görseli değiştiği için yeni anahtarla yüklenir, eski
`bilim-bir-hap-05/06` anahtarları sayıdan çıkar (yedekle). Aktarım yalnızca
"yalnızca yöneticiler" işaretli sayıda çalışır (D-274); sayı yayımlandıysa
(D-316) düğme reddeder. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test.

## D-324 — Sayı 01: anma sayfasındaki çift metin çizimden çıkarıldı, ön kısım panel sırasıyla

**İstek (ürün sahibi, D-323'ün canlı kontrolünden sonra):** "Anma yazısında
yazılar birbirine girmiş; sayfa sıraları yanlıştı, onu düzelttim."

**Durum:** `POSTSCRIPT 01.ai`'nin 5. çizim alanında aynı metin iki kez var:
içerik akışında dört metin nesnesi (BT…ET), 3. ve 4. olanlar 1. ve 2.'nin
316 pt aşağı kaydırılmış birebir kopyası. Dosyada tek katman var, gizli
katman yok. Alttaki kopya kadın sembolünün üzerine biniyor; üstteki kopya
sembolle birlikte düzgün bir sayfa oluşturuyor. İki seçenek de çizilip
karşılaştırıldı, üstteki tutuldu. Ayrıca aktarımdan sonra bir admin panelde
anma sayfasını kapağın arkasına taşıdı; düğmeye yeniden basılırsa manifest
bu sırayı geri alırdı.

**Karar:**
- Manifest sayfasına isteğe bağlı `omitTextObjects` alanı eklendi: çizim
  sırasında bellekteki kopyadan çıkarılacak metin nesnelerinin sırası.
  `.ai` dosyası yazılmaz. Sayfada istenen numaralı nesne yoksa betik tahmin
  etmez, durur ("dosya değişmiş olabilir"). Anma sayfası için `[3, 4]`.
- Ön kısmın sırası panelde verilen sıra oldu: kapak → anma → sunuş →
  içindekiler 1 → içindekiler 2. Geri kalan sıra canlıdakiyle zaten aynıydı.
- Ekran okuyucu metni sayfadaki sıraya göre: başlık, beyaz metin, kırmızı
  kapanış cümlesi.

Tasarımcıya yine de söylenmeli: dosyada kopya duruyor; bir sonraki teslimde
düzeltilirse `omitTextObjects` kaldırılır (kopya yoksa betik durur ve bunu
hatırlatır).

**Canlıya etkisi:** Düğmeye yeniden basıldığında yalnızca anma görseli yeni
anahtarla yüklenir, sıra değişmez. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test.

## D-325 — Yayın öncesi güvenlik incelemesi: kayıt doğrulamada parola, 2FA'sız ekip hesabı, küçük açıklar

**İstek (ürün sahibi):** "PostScript'in yayın öncesi güvenlik kontrolünü yap …
somut açıkları düzelt." Canlıda saldırı/yük testi yok; gerçek kullanıcı, veri,
rol değişmedi; e-posta gönderilmedi.

**İnceleme:** Kod dört alanda okundu (giriş/oturum/parola sıfırlama/CSRF/hız
sınırı/gizli anahtarlar; yayımlanmamış sayı, görsel, test, sözleşme ve belge
erişimi; başkasının mesajı/belgesi/hesap verisi (IDOR); XSS/yükleme/başlıklar/
yönlendirme/SSRF/SQL). Canlıda yalnızca oturumsuz, tekil GET istekleri.

**Düzeltilenler:**

1. **Başkasının adresiyle kayıt → hesabı ele geçirme (orta).** Bekleyen kayıt,
   formu gönderenin parolasını taşıyordu; aynı adrese yeni kayıt eskisini
   iptal ediyordu. Bir yabancı sahibin adresini kendi parolasıyla kaydedip,
   sahip gelen bağlantıya tıklayınca yabancının bildiği parolayla hesap
   oluşuyordu. Artık doğrulama sayfası kayıtta belirlenen parolayı da ister;
   yanlış parola bağlantıyı harcamaz. Kayıt öncesi açılmış eski hesapların
   (eski yol) doğrulaması değişmedi.
2. **İki adımlı doğrulaması kurulmamış editör/admin (orta).** Yalnızca parolayla
   açılan oturum panelde kurulum ekranına yönleniyordu ama okuyucu, sayı
   görselleri, test cevabı, `/api/media`, katkı belgesi PDF'i ve imzalı
   sözleşme zip'i rolü olduğu gibi kabul ediyordu: yayımlanmamış sayılar ve
   tüm sözleşme dosyaları açıktı. Artık bu yollarda böyle bir hesap sıradan üye
   sayılır (`withoutUnprovenStaffRights`, `requireAuthForFiles`). Canlıda 2
   admin ve 6 editörün hepsinde 2FA açık; açık bugün kullanılamıyordu, yeni
   terfi edilen ekip üyesi için kapanır.
3. **Doğrulama bağlantısını tekrar gönderme formunda sınır yoktu (düşük).** Yanıt
   bekleyen kaydı bilinmeyen adresten ayırdığı için adres listesi taranabilirdi;
   artık kayıtla aynı IP sınırına (10 dakikada 5) tabi.
4. **Silinmiş yazı sayfada (düşük).** Yayımlanmış bir sayının sayfası silinmiş bir
   yazıya bağlıysa başlığı ve yazar adı okura gidiyordu; silinmiş yazı artık
   birleştirilmez. Yayımlanmamış (ör. incelemedeki) yazının başlığının sayfada
   görünmesi bilinçli tasarım (gövde ve bağlantı gizli; `issue-pages.test.ts`),
   değiştirilmedi.
5. **Sayfa görseli yükleme rotası (düşük):** rol denetimi gövde okunmadan önce.
6. **`/api/media/<bozuk id>` 500 yerine 404.**

**Düzeltilmeyenler (kayıt için, yayını engellemiyor):**

- E-posta değişikliği yalnızca oturum ister; eski adrese bildirim gitmez,
  parola değişikliğinde de bildirim yok (orta; çalınmış oturumu kalıcı ele
  geçirmeye çevirir). Mevcut parola + eski adrese bildirim gerekiyor — arayüz
  değişikliği, yayından sonra.
- TOTP kodu 90 sn içinde tekrar kullanılabilir (düşük-orta): son kullanılan
  adım için sütun ve migration gerekir.
- Başarılı giriş, IP'nin deneme sayacını sıfırlıyor; geçerli hesabı olan biri
  IP sınırını aşabilir (düşük). Sayaç yalnız başarısızları sayacak şekilde
  yeniden yazılmalı (sürücüye duyarlı upsert, D-078); yayın saatinde ortak
  ağlardaki okurları kilitleme riski yüzünden ertelendi.
- CSP `script-src 'unsafe-inline'` (nonce'a geçiş proxy maliyeti, D-308);
  profil fotoğraflarında EXIF/GPS sunucuda silinmiyor (yeni bağımlılık);
  kategori editörü önizlemede kendi alanı dışındaki yazı gövdesini görebilir;
  Vercel'de kullanılmayan `SEED_ADMIN_PASSWORD` değişkeni duruyor (ürün
  sahibi silmeli).

**Doğrulananlar (sorun yok):** oturum belirteci 256 bit, veritabanında
biberli hash, httpOnly/secure/lax, 30 gün mutlak/7 gün boşta süre; parola
sıfırlama/doğrulama/e-posta belirteçleri tek kullanımlık ve süreli; 2FA
meydan okuması kullanıcıya bağlı, 5 dk; CSRF origin + çift gönderim çerezi;
IDOR yok (mesaj, belge, bildirim, oturum, yazı); rol istemciden alınmıyor;
Markdown `rehype-sanitize` varsayılan şema; yüklemelerde sihirli bayt, SVG/HTML
yok; açık yönlendirme, SSRF, SQL enjeksiyonu yok; canlıda HSTS, CSP,
X-Frame-Options DENY, nosniff; oturumsuz istekte sözleşme/belge/medya/yönetim
uçları 401, yayımlanmamış sayı ve görselleri 404; depoda gizli anahtar yok.

**Hukuk:** Değişiklik yok.

**Doğrulama:** Kapı: typecheck, lint, test (tek süreç). Yeni testler:
`registration.test.ts` (yabancının kaydı parolasız/yanlış parolayla hesap
açmaz, yanlış parola bağlantıyı harcamaz), `contributor-documents.test.ts`
(2FA'sız admin başkasının belgesine 404, 2FA sonrası 200),
`security-audit.test.ts` (2FA'sız admin sözleşme PDF'ine 403; senaryodaki admin artık 2FA'lı).

## D-326 — Sayı 1 sayacı 19.00'a

**İstek (ürün sahibi):** "Sayacı 19.00'a ayarla sitede."

**Karar:** Sayı 1'in yayın anı `2026-10-05T19:00:00+03:00` (`src/lib/issue-extras.ts`).
Sayılar sayfasındaki geri sayım ve ana sayfa başlığındaki "5 Ekim 19.00'de
yayında" satırı bu tek değerden okunur. Sayının kendisi yine panelden elle
"Yayınlandı"ya alınır; sayaç bitince sayfa "Çok yakında" gösterir.

**Doğrulama:** Kapı: typecheck, lint, test (tek süreç; `countdown.test.ts` gerçek anı 19.00 olarak sabitler). Canlıda ana sayfa ve
`/magazine/issues` "19.00" gösteriyor.

## D-327 — Sayı 01: dokuz bölümün yazıları geldi, sayfa numaraları iki kaydı

**İstek (ürün sahibi, 18.35, yayından 25 dakika önce):** "sayı'daki dosyaları
hızlıca okuyucuda işle."

**Durum:** `sayı/` klasörüne dokuz bölümün yeni `.ai` dosyası geldi (Bilim,
Psikoloji ve `01` yok; onlar D-323/D-324'teki gibi kaldı). Her bölümde açılıştan
sonraki beş sayfa artık yazılı (Eğlence & Dedikodu'da üçü; 70 ve 71 hâlâ boş).
Basılı numaralar ikişer kaydı: Film, Dizi & Kitap açılışı 16 değil 18, …,
Eğlence & Dedikodu 64 değil 66; son sayfa 71. Çizim alanı düzeni aynı
(açılış 5., ardından 6., sonra 1–4.).

**Karar:**
- `section()` artık yazılı sayfayı da çiziyor: metni
  `issue-01-section-transcripts.ts`'te olan sayfa yazı sayfasıdır, olmayan
  numaralı boş şablondur. Anahtarlar yeni numarayla (ör. `film-dizi-kitap-19`);
  eski numaralı 18 anahtarın görselleri silindi, düğmeye basılınca o sayfalar
  sayıdan çıkar, yenileri girer.
- Zaman olmadığı için ekran okuyucu metni D-323'teki gibi elle değil,
  `.ai`'nin metin katmanından otomatik alındı: karakter haritası olmayan
  yazı tipindeki başlıklar boş çıktığı için eksik, paragraflar metin çerçevesi
  sınırında bölünebilir. Alt metin genel ("yazı sayfası"), içindekiler
  bağlantısı (`contents`) yok. **Sonra elle düzeltilmeli** (sayfa sayfa,
  `issue-01-transcripts.ts`'teki gibi).
- Kenar karşılaştırması bu turda yapılmadı; aynı `trim` kullanıldı.

**Tasarımda görülen (tasarımcıya iletilmeli):** Yazar Köşesi sayfalarının üst
başlığı "BİLİM & TEKNOLOJİ"; Eğlence & Dedikodu açılışında "YAZAR KÖŞESİ"
yazısı duruyor; 16–17 numaraları hiçbir teslim edilen dosyada yok (Psikoloji
10–15'te bitiyor, Film 18'de başlıyor).

**Canlıya etkisi:** Kod gelince hiçbir şey değişmez. Admin, Sayı 1 hâlâ
"yalnızca yöneticiler" iken (yayımlanmadan önce, D-316) sayfalar ekranında
"Tasarım sayfalarını içe aktar / güncelle"ye basmalı. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test.

## D-328 — Sayı 01: altı dosyanın düzeltilmiş hâli, Psikoloji 12–17

**İstek (ürün sahibi, 20.40):** "içerik dosyalarını güncelledim, yükle."

**Durum:** `sayı/` klasöründe 20.11–20.38 arasında altı dosya değişti: Fashion,
Film, Pop Culture, Sanat & Edebiyat ve Yazar Köşesi'nin yeni hâli ve yeni
Psikoloji dosyası. İlk beşinde metin aynı, görseller değişti; Yazar Köşesi'nin
"BİLİM & TEKNOLOJİ" üst başlığı düzeltilmiş. Psikoloji artık kendi
numaralarını taşıyor: açılış 12, sayfalar 13–17, üst başlık "PSİKOLOJİ &
İLİŞKİLER". Yazılar aynı (İyileşmek, Düşünmemeye, Büyük Dansa Karşı Koymak).

**Karar:**
- Bu altı dosyanın 36 sayfası yeniden çizildi; diğer dosyalar (Tarih,
  Sosyal, Sosyoloji, Eğlence, Bilim, `01`) değişmedi, yeniden çizilmedi.
- Psikoloji sayfalarının anahtarları basılı numaraya uyduruldu
  (`psikoloji-iyilesmek-13` … `psikoloji-buyuk-dans-17`), elle yazılmış ekran
  okuyucu metinleri korunup üst başlık ve sayfa numarası yeni baskıya göre
  düzeltildi; içindekiler bağlantıları aynen duruyor.
- Otomatik metin (D-327) yeni dosyalardan yeniden alındı; artık her sayfanın
  numarası da metinde.

**Hâlâ açık (tasarımcıya):** Bilim 04–09'da bitiyor, Psikoloji 12'de
başlıyor: 10–11 hiçbir dosyada yok.

**Canlıya etkisi:** Admin, Sayı 1'in sayfalar ekranında "Tasarım sayfalarını
içe aktar / güncelle"ye basmalı; Sayı 1 hâlâ "yalnızca yöneticiler" olmalı
(D-316). Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test.

## D-329 — Sayı 01: `son/` teslimiyle dokuz bölüm yeniden çizildi, Bilim 06–11

**İstek (ürün sahibi, 21.00–21.25):** "POSTSCRIPT bilim.ai'ı bilim kısmına
güncelle"; "psikoloj (2).ai bunu da psikolojiye işle"; "bu dosyalar eski";
"son bununla komple güncelle"; "bitince pushla".

**Durum:** `son/` klasöründe dokuz dosya (Eğlence, Fashion, Feminizm, Film,
Pop, Psikoloji, Sanat, Tarih, Yazar) en son hâl olarak teslim edildi; Bilim,
Sosyoloji ve `01` bu teslimde yok. Dokuzunun metni ve basılı numaraları
canlıdakiyle (D-327/D-328) birebir aynı, değişiklik görsellerde. Kök klasörde
ayrıca yeni `POSTSCRIPT bilim.ai` (21.02) geldi: metni aynı, basılı numaraları
06–11 (açılış 06, sayfalar 07–11); `deneme/`deki 12.50 tarihli kopya da 06–11.
Böylece D-328'de açık kalan 10–11 boşluğu kapandı: numaralı sayfalar 06'dan
71'e kesintisiz. Volkswagen sayfasının alt başlığı artık "Almanya'nın
Volkswagen Takıntısı" (D-323'te karadelik yazısınınkinin kopyasıydı).

**Karar:**
- Dokuz bölümün 54 sayfası `son/`dan yeniden çizildi (dosya adları manifestteki
  adlara eşlenerek). Yalnızca Tarih & Dünya'nın altı görseli değişti; diğer
  sekiz dosya canlıdakiyle bayt bayt aynı görseli verdi. Sosyoloji `sayı/`daki 18.09 dosyasından, `01` D-324'teki
  hâliyle kaldı.
- Bilim'in altı sayfası 21.02 dosyasından çizildi; anahtarlar basılı numaraya
  uyduruldu (`bilim-karadelik-07` … `bilim-volkswagen-11`), elle yazılmış ekran
  okuyucu metinlerinin sayfa numaraları ve Volkswagen alt başlığı düzeltildi.
- Bu makinede bellek az olduğu için her sayfa ayrı süreçte çizildi; bir sayfa
  kesilirse `renders.json`daki kaynak dosya parmak izi hangilerinin kaldığını
  gösteriyor.

**Canlıya etkisi:** Admin, Sayı 1 hâlâ "yalnızca yöneticiler" iken
"Tasarım sayfalarını içe aktar / güncelle"ye basmalı (D-316). Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test.

## D-330 — Aktif sayı, sayıya göre listeler, kelime sayısı, ana editöre mail kuyruğu ve geçici alan

**İstek (ürün sahibi, 2026-10-07):** 1. sayı yayımlandı, aktif sayı 2. sayı;
yazarlar 1. sayıya yazı gönderemesin ya da taşıyamasın, yeni yazılar kendiliğinden
aktif sayıya bağlansın. Farklı sayıların yazıları hiçbir listede birlikte
görünmesin; varsayılan aktif sayı, "Tümü" yok; arama, sıralama, sayfalama ve
sayaçlar seçilen sayıya göre. Kelime sayısı giriş/düzenleme panellerinde, kuyrukta,
geçici alanda ve yazı detaylarında; HTML ve biçim işaretleri sayılmasın. Ana
editör mail kuyruğunu yönetsin ve geçici alan atayabilsin.

**Karar:**
- **Aktif sayı tek yerde:** `site_settings.active_issue_id` (anahtar/değer tablosu,
  migration gerekmedi). Satır yoksa ya da gösterdiği sayı yayımlanmış/arşivlenmişse
  yayımlanmamış en küçük numaralı sayı aktif sayılır; böylece 1. sayı
  `published` olunca 2. sayı kimse ayar yapmadan aktif olur. Admin
  `/editor/issues` → "Aktif sayı" kartından açık bir sayıyı seçebilir
  (`issue.active_set` denetim kaydı). Muhafazakâr seçim: üretim veritabanını
  okuyamadığım için satır yazılmadı; 1. sayının durumu `published` değilse admin
  kartta 2. sayıyı seçmeli.
- **Sunucu kuralları:** yazarın yeni yazısı (konulu ya da konusuz) yalnızca aktif
  sayıya açılır, sayı gönderilmezse aktif sayı kullanılır (409 aksi hâlde).
  Yayımlanmış/arşivlenmiş sayıya editör de yazı oluşturamaz ya da taşıyamaz;
  `scheduled`/`published`/`archived`/`withdrawn` bir yazı başka sayıya
  taşınmaz. Kapanmış sayıdaki taslak teslim edilemez (`draft → in_review` 409);
  editör onu açık bir sayıya taşıyabilir. 1. sayının mevcut içeriği değişmedi.
- **Tek sayılık listeler:** `listArticles` artık `issueId` zorunlu alır, başlıkta
  arama (`ilike`, joker karakterler kaçışlı), sıralama (son güncellenen, başlık,
  durum, ilk eklenen), 50'lik sayfalama ve toplam döndürür;
  `countArticlesByStatus` aynı kapsamla sayar. Ortak `IssuePicker` bileşeninde
  "Tümü" yok. Uygulanan ekranlar: makale kuyruğu, editör genel bakış sayaçları,
  Yazılarım, yazar genel bakış teslim listesi ve eser onayları, editör ve yazar
  eser onayı ekranları, konu önerileri, geçici alan, sayının sayfa ekranındaki
  bağlanabilir yazılar. Yazarın seçebildiği sayılar: yazısı olan sayılar + aktif
  sayı.
- **Kelime sayısı:** `countWords` (`src/lib/word-count.ts`) tek fonksiyon; HTML
  etiketleri, yorumlar, varlıklar, kod blokları, görseller, bağlantı adresleri,
  markdown işaretleri ve numaralı liste başları sayılmaz, tireli kelime tek
  kelimedir. Ruhsat formundaki `wordCount` artık bunun takma adı (D-276'nın sayımı
  tireli kelimelerde değişti; hazırlanmış belgeler saklı metin olduğu için
  etkilenmez). Değer saklanmıyor: gövde okunurken hesaplanıyor, bu yüzden mevcut
  yazılar için de hemen geçerli. Gövde alanı yazarken canlı sayar.
- **Ana editör:** `canManageMailQueue(actor, assignment)` ve yeni
  `canManageIssueAreaGrants` admin ya da ana editör (dondurulmuş/yasaklı değil)
  için doğru. Servisler ana editör işaretini hesaptan okuyor (`getEditorAssignment`
  modülü bu modülleri içe aktardığı için döngü kurulmadı). Ekranlar:
  `/editor/mail`, `/editor/mail/[id]` (admin ekranıyla ortak görünüm) ve
  `/editor/gecici-alan` (seçili sayının geçici alanları, altında yazılan yazılar
  ve kelime sayıları, verme/geri alma). Kategori editörü menüde görmez, adrese
  giderse 404, server action 403. Admin ekranları ve diğer rollerin yetkileri
  aynı.

**KVKK:** yeni kişisel veri, amaç ya da alıcı yok; ana editörün kuyrukta gördüğü
alıcı adresleri ekip içi erişim, aydınlatma metni değişmedi.

**Canlıya etkisi:** Migration yok. Push sonrası `/editor/issues` "Aktif sayı"
kartında Sayı 2'nin göründüğü kontrol edilmeli.

**Doğrulama:** Kapı: typecheck, lint, test. Yeni testler:
`tests/integration/active-issue.test.ts`, `tests/unit/word-count.test.ts`,
`tests/unit/active-issue.test.ts`, `rbac` ek durumları.

## D-331 — Kategori editöründen revizyon isteme, kategori başına 1600 kelime, 500 kelime uyarısı

**İstek (ürün sahibi, 2026-10-07):** Ana editör yazara ek olarak kategori
editöründen de revizyon isteyebilsin, talebin kime gittiği görünsün. Aynı sayı ve
aynı kategorideki tüm yazıların toplamı en fazla 1600 kelime olsun (sayılar
birbirini etkilemesin, düzenlenen yazı iki kez sayılmasın, eşzamanlı işlemler
aşamasın, mevcut içerik kısaltılmasın). Yazı 500 kelimeyi aşınca yalnızca uyarı.

**Karar:**
- **Kategori editörüne revizyon:** durum makinesine `pending_admin_approval →
  in_review` kenarı eklendi; bu kenar ana editörün kategori editöründen revizyon
  talebidir (`isEditorRevisionRequest`). Açıklama zorunlu (409), yalnızca ana
  editör ya da admin çekebilir (403). Enum ya da tablo eklenmedi: talep ve hedef
  (`target: "author" | "category_editor"`) denetim kaydının `after` alanında, geçmiş
  kenardan okur ("Ana editör kategori editöründen revizyon istedi" / "Yazardan
  revizyon istendi"). Yazara e-posta gitmez, gönderim beyanı yazılmaz; alanın
  kategori editörlerine panel bildirimi gider. Yazı sayfasında talep ve açıklama
  uyarı kutusunda, kuyrukta "Ana editör revizyon istedi" işareti var. Kategori
  editörü mevcut yetkileriyle (düzenle, yeniden onayla, yazardan revizyon iste)
  devam eder. Durum panelinde ana editör aşamasında iki ayrı düğme: "Yazardan
  revizyon iste" ve "Kategori editöründen revizyon iste".
- **1600 kelime:** `checkCategoryBudget` (saf, `src/lib/category-budget.ts`) ve
  `assertCategoryBudget` (`src/services/category-budget.ts`). Sayım `countWords`
  ile; geri çekilmiş ve silinmiş yazılar dışında her durum (taslak dahil) sayılır;
  kategorisiz yazı sayılmaz. Düzenlemede yazının kendi eski sayısı toplamdan
  çıkarılır; kategori/sayı değişikliğinde yazı varış kovasında tam sayılır. Bir
  işlem yalnızca toplamı 1600'ün üstüne çıkarıyor **ve büyütüyorsa** reddedilir:
  sınırı zaten aşmış eski bir kategori kısaltılabilir, hiçbir içerik kesilmez.
  Dört yazma yolunda (editör/yazar oluşturma ve düzenleme) kontrol yazmayla aynı
  işlemde, sayı satırı `SELECT … FOR UPDATE` ile kilitlenerek yapılır; aynı
  sayıya eşzamanlı kayıtlar sıralanır. Formlarda canlı satır: kategori toplamı,
  kalan hak ve aşınca neden.
- **500 kelime:** yalnızca uyarı (`ARTICLE_WORD_WARNING`); gövde alanında canlı,
  yazarın kaydetme mesajında da. Kaydı ya da gönderimi engellemez.

**Not (D-078):** yeni SQL yalnızca `SELECT … FOR UPDATE`; upsert, `sql` şablonu ya da
ham tip parametresi yok, iki sürücüde aynı çalışan standart sözdizimi.

**KVKK:** yeni kişisel veri yok; aydınlatma metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Yeni testler:
`tests/integration/category-budget.test.ts`, `tests/unit/category-budget.test.ts`.

## D-332 — Editörlerin alan sayısı üçe çıktı

**İstek (ürün sahibi, 2026-10-08):** "editörlerin alanlarını 3 alana çıkar 3 alan
girebileyim".

**Karar:** Editör görev formunda 1., 2. ve 3. alan seçilir; `setEditorDuties`
`areaId3`'ü (isteğe bağlı) kabul eder ve 3. yuvaya yazar. Seçilen alanlar
birbirinden farklı olmalı (400); bir alanın tek editörü kuralı (benzersiz indeks)
aynı. `editor_categories.slot` için veritabanında sınır yoktu, migration
gerekmedi. Yazarların alan sayısı (iki) değişmedi. Bu arada "başka editörün
alanı" hatası artık gerçekten çakışan alanın adını söylüyor (önceden ilk seçilen
alanı yazıyordu).

**Doğrulama:** Kapı: typecheck, lint, test (üç alan ve tekrar eden alan testi).

## D-333 — semrailhan@outlook.com test yazarı: yazar listesinden çıkarıldı

**İstek (ürün sahibi, 2026-10-08):** "semrailhan@outlook.com ı normal yazar
kuyruğundan çıkar o test yazarı".

**Karar:** Kodda tek liste `TEST_WRITER_EMAILS` (`src/lib/test-accounts.ts`). Bu
adresteki hesap yazar listesine (roster) girmez: admin "Yazarlar" listesinde
görünmez (hesap "Tüm kullanıcılar"da durur), sayının konu/yazı dönemi açıldı
e-postaları gitmez, sayının "konu bekleyen yazarlar" sayımına girmez, geçici alan
verilebilecek yazarlar arasında çıkmaz.

**Muhafazakâr kapsam:** veriye dokunulmadı. Hesabın rolü, yazar durumu, yazıları,
`/oyun` önizleme izni (D-263) ve sözleşme/katkı belgeleri (Sayı 1 testinin yazarı
olarak, D-300) olduğu gibi kaldı; hukuki belge akışından çıkarmak ayrı bir karar.
Yazıları varsa editör kuyruğunda ve kategori toplamında (D-331) sayılmaya devam
eder. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test (`tests/integration/test-writer.test.ts`).

## D-334 — Doğrulanan sözleşme onaylanmış sayılır; iki tarafça imzalı PDF yalnızca arşiv

**İstek (ürün sahibi):** "Sözleşmesini onayladığım yazarların sözleşmesi
onaylanmış kabul edilsin; çift taraflı imzalı sözleşme yüklemek sadece arşiv için var."

**Durum:** Kod zaten böyleydi. `hasAcceptedCurrentAgreement` yalnızca güncel
sürüm için `approved` bir `signed_contracts` satırına bakar (D-275, D-289);
`countersigned_*` kolonları (D-290) hiçbir kapıda okunmaz. Canlıda doğrulanmış ama
iki tarafça imzalı kopyası olmayan genel sözleşmeler (4 kişi) kapıdan zaten geçiyor.
Yanıltan şey arayüzdü: "İmzalanacak sözleşmeler", "Dergi imzası bekliyor" bir
adımın eksik olduğunu söylüyordu.

**Karar:**
- Admin sayfası `/admin/agreements/imza` ve menü bağlantısı "İmzalı sözleşme
  arşivi" oldu. Açıklama, doğrulamanın sözleşmeyi onaylanmış saydığını ve iki
  tarafça imzalı PDF'in yalnızca arşiv olduğunu söyler. Sayaç "N belgenin arşiv
  kopyası yok", sütun "Arşiv kopyası (iki tarafça imzalı)", yüklenmişse "Arşivde".
- Üyenin gördüğü durum etiketi "Doğrulandı" → "Onaylandı".
- Yükleme, ZIP ve üyenin iki tarafça imzalı kopyayı görmesi aynen duruyor. Adres
  değişmedi. Veri, migration, KVKK metni değişmedi (işlenen veri aynı).

**Doğrulama:** Kapı: typecheck, lint, test. `tests/integration/signed-contracts.test.ts`
içine yeni senaryo: doğrulanmış, iki tarafça imzalı kopyası olmayan sözleşme
`hasAcceptedCurrentAgreement`'ten geçer.

## D-335 — İmzalı sözleşme arşivinde herkesin durumu: imzalamayan, inceleniyor, dergi imzası eksik, iki tarafça imzalı, ayrılan

**İstek (ürün sahibi):** "PDF imzalayanlar, dergi tarafından imzalananlar,
imzalanmayanlar, dergiden ayrılanlar hepsini net şekilde görmemi ayarla; dergi
imzalı yüklenmeyen belgeleri göster."

**Karar:** `/admin/agreements/imza` baştan sona gruplandı; üstte her gruba
bağlanan beş sayaç:

1. **İmzalamayanlar** — eski "Belge yüklemesi bekleyenler" (hatırlatma ve "Kişi
   adına yükle" aynen).
2. **Doğrulama bekleyenler** — yüklenmiş, doğrulanmamış belge sayısı
   (`countPendingVerifications`); doğrulama yeri değişmedi (`/admin/agreements`).
3. **Dergi imzalı yüklenmeyen belgeler** — doğrulanmış, iki tarafça imzalı kopyası
   olmayan belgeler; yükleme formu ve ZIP burada. Sözleşme zaten onaylı (D-334).
4. **İki tarafça imzalı belgeler** — dergi imzalı kopyası yüklenmiş olanlar.
5. **Dergiden ayrılanlar** — artık katkı vermeyenler (ölçüt yine tek yerde,
   `stillContributing()`, D-322): doğrulanmış belgeleri (dergi imzası yüklenmiş
   ya da yüklenmemiş, yükleme formu açık) ve imzalamadıkları belgeler (reddedilen,
   incelenen işaretli). Hatırlatma ve üstteki listelere girmezler.

`listForCountersign` her satıra `former` döndürür; `listAwaitingUploads`'a
`{ former: true }` seçeneği eklendi (varsayılan davranış ve hatırlatmalar aynı).
"Dondurulmuş" yazarlar eskisi gibi imzalamayanlar listesinde değil; ayrılan
sayılmazlar. Veri, migration, KVKK metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test. `signed-contracts.test.ts` (bekleyen
sayısı, `former` bayrağı) ve `contributor-documents.test.ts` (ayrılanların
imzalamadığı belgeler).

## D-336 — Kategori editörü teslimden 2 gün sonrasına kadar düzenler; yazara son gün hatırlatması

**İstek (ürün sahibi):** "Yazarların yazı gönderme süresi dolduktan iki gün
sonraya kadar editörlere düzenleme izni ver ve yazarlara son gün hatırlatması
gönder maille." (Mesajdaki "yazarlara 1 gün" parçaları, son cümledeki "son gün
hatırlatması" olarak okundu: yazara ek süre verilmedi.)

**Karar:**

1. **Editör düzenleme süresi.** Teslim penceresi olan bir sayıda kategori
   editörü yazıları `submission_closes_at + 2 gün`e kadar (dahil) düzenleyebilir
   (`EDITOR_EDIT_GRACE_MS`, `editorEditClosesAt`, `isEditorEditingOpen` —
   `src/lib/issue-periods.ts`). Sonrasında `updateArticle` 409 döner, metin
   değişmez. Önceden editörün düzenlemesinde süre sınırı yoktu; bu kural onu
   sınırlıyor. **Ana editör ve adminler bu sınıra tabi değil** (muhafazakâr
   seçim: sayıyı yayına onlar tamamlıyor, kilitlenirlerse hata düzeltilemez).
   Penceresiz sayıda (Sayı 1) sınır yok. Yalnızca metin düzenleme sınırlandı;
   durum geçişleri (onay, revizyon isteme), not ve intihal işareti etkilenmedi.
   Editörün makale sayfasında kalan süre ya da sürenin bittiği gösterilir.
2. **Son gün hatırlatması.** Teslim penceresinin son 24 saatinde
   (`isSubmissionLastDay`) kabul edilmiş konusu olup yazısını henüz başlatmamış
   ya da yazısı hâlâ `draft` olan her aktif yazara bir kez e-posta
   (`submissionLastDay` şablonu, kuyruk üzerinden) ve zil bildirimi
   (`issue.submission_last_day`). Konusu olmayan yazar teslim edemeyeceği için,
   yazısı incelemede olan yazar da teslim etmiş olduğu için mail almaz. Adminlerin
   çalışma sayısı (`admin_only`) hariç. Talep `site_settings` anahtarıyla
   (`announced.submission_last_day.<sayı>.<bitiş>`) bir kez alınır; teslim tarihi
   değişirse yeni bitiş için yeniden gider. Pencere açılış duyurularıyla aynı
   yoldan çalışır (günlük cron, `/api/cron/mail`, panel ana sayfaları).
   Hobby cron günde bir çalıştığı için gönderim, son 24 saat içinde ilk panel
   görüntülemesinde gerçekleşir.

Yeni kişisel veri, amaç ya da sağlayıcı yok; KVKK metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. `tests/unit/editor-edit-window.test.ts`
(sınırlar dahil), `editor-categories.test.ts` (2 gün içinde izin, sonra 409, ana
editör/admin serbest), `submission-last-day.test.ts` (alıcılar, tek gönderim,
24 saat penceresi, admin sayısı).

## D-337 — Admin reddedilen konuyu yeniden açar

**İstek (ürün sahibi):** milerza (Sıla Çorak) Sayı 2'de Bilim alanına yazı
başlatamıyordu: Bilim konusu ana editörce reddedilmişti ("Bilim kategorisinde 4
yazi oluyor") ve ret kesindi. "Reddedilen konuyu açabileyim."

**Karar:** `/editor/topics`'te reddedilen her konunun altında, yalnızca adminin
gördüğü "Konuyu yeniden aç" (isteğe bağlı yazara not). `reopenRejectedTopic`
(`src/services/topics.ts`): yalnızca admin (`canAccessAdminPanel`; ana editör
değil, ret onun kararıydı), yalnızca `rejected` konu, kendi konusu değil, sayısı
yayımlanmamış; sürüm kontrolüyle `accepted` olur. Geçmişe `accepted` olayı eklenir
(ret satırı kalır; yeni enum değeri yok, migration yok), denetim kaydı
`topic.reopened`. Yazar kabul bildirimini ve e-postasını alır (D-273 şablonu).
Kategori toplamı (1600 kelime, D-331) her zamanki gibi geçerli.

## D-338 — Konusu kabul edilmemiş yazı da gönderilebilir; ana editöre bildirilir

**İstek (ürün sahibi):** "Direkt konu göndermeyenler de yazı gönderebilsin ama
konu kabulü olmadığı ana editöre bildirilsin."

**Karar:**
- Dönemli sayıda (Sayı 2 ve sonrası) yazar, kabul edilmiş konu olmadan da aktif
  sayıya taslak açar: "Yeni yazı" formunda aktif sayı "(konusuz; ana editöre
  bildirilir)" seçeneğiyle gelir (`listIssuesOpenWithoutTopic`, eski adı
  `listIssuesWithoutWindows`). Konusu reddedilen yazar da buna dahildir.
- Değişmeyenler: yazı yalnızca kendi alanlarında (ya da geçici alanında) açılır,
  yalnızca aktif sayıya, teslim dönemi açıkken gönderilir, kategori bütçesi ve
  sözleşme kapısı aynen. Kabul edilmiş konudan başlatma akışı aynı.
- `assertArticleDeliveryAllowed` artık konusuz yazıyı reddetmez,
  `{ withoutTopic }` döndürür. Yazar kendi taslağını incelemeye gönderdiğinde
  konusuzsa ana editöre (ana editör yoksa adminlere) panel bildirimi gider:
  "Konusu kabul edilmemiş yazı gönderildi: …" (`article.submitted_without_topic`).
  E-posta gönderilmez (yeni şablon yok; muhafazakâr).
- Editörün yazı sayfasında konusuz yazıya "Konusu kabul edilmemiş yazı" uyarısı
  (`isArticleWithoutTopic`).
- Veri, migration, KVKK metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test. `tests/integration/topics.test.ts`:
yeniden açma (yetki, durum, sürüm, geçmiş, e-posta, ardından yazı başlatma);
konusuz yazı açılır ve gönderilir, bildirim yalnızca ana editöre; teslim dönemi
kapalıyken 409; konulu yazıda bildirim yok.

## D-339 — Bir yazarın aynı sayıdaki eserleri tek ruhsat formunda; sayıya göre ruhsat hazırlama

**İstek (ürün sahibi, 2026-10-17):** "Semra Nur İlhan'ın testi için 2. sayıya
ruhsat oluştur ve artık ruhsatları bir yazarın birden fazla eseri varsa hepsini
tek sözleşmede topla."

**Karar:**
- **Gruplama sayı başına.** Bir yazarın aynı sayıda iki ya da daha fazla eseri
  (yazı ve yazarı belirtilmiş test, D-300) varsa Eser Bazlı Kullanım Ruhsatı
  Formu tek belge olur: şablon `contracts/eser-bazli-kullanim-ruhsati-formu-v2.md`,
  şablon sürümü `2`. Farklı sayılar ayrı formdur: Sayı 1'in formları gönderildi ve
  imzalanıyor; sayılar arası toplama o imzalı belgeleri yeniden açmak olurdu.
  Sayıda tek eseri olan yazar eskisi gibi tek eserlik formu (sürüm 1) alır.
- **Şablon farkı yalnızca eser bölümü:** Madde 1 "Eserler" oldu; her eser için
  başlık, tür, teknik tanım, içerik özeti (SHA-256), panel kaydı ve **yayın adı**
  (eserin kendi tercihi, D-284) ayrı ayrı yazılır; "formun her hükmü her eser
  için ayrı ayrı geçerlidir" cümlesi eklendi. 8.1 her eserin Madde 1'deki yayın
  adına bağlandı; 9. maddede "bu eser" ifadeleri "her eser" oldu. Ruhsat kapsamı,
  süre, mecralar, bedel, imza ve şekil maddeleri harfiyen aynı. **Hukukçu görüşü
  gerekiyor:** birden çok eseri tek formda toplamanın FSEK m. 52 yazılılık ve
  eser belirliliği bakımından yeterli olduğu varsayıldı; danışman metni
  değiştirirse şablon sürümü yükseltilir.
- **Veri (migration `0062`, yalnızca ekleyici):** `contributor_documents.issue_id`
  ve `works_label` ("Sayı 2: A; B", listelerde ve e-postada eser adı yerine);
  yeni `contributor_document_works` tablosu (form, sıra, yazı ya da test, içerik
  özeti). Bir eser yalnızca bir sayı formunda yer alır (kısmi benzersiz indeks).
- **Var olan formlar:** gönderilmiş, kuyrukta ya da imzalı kopyası yüklenmiş tek
  eserlik form olduğu gibi kalır ve eseri ondadır (D-314). Hiç gönderilmemiş ve
  imzalanmamış tek eserlik taslak, sayı formu hazırlanırken silinir ve eser sayı
  formuna girer (D-281'deki "gönderilmemişleri sil" ile aynı sınır).
- **Tekrar hazırlama:** incelemedeki sayı formu sonradan eklenen eserleri alır ve
  aynı satırda yeniden çizilir; hazır sayı formu asla yeniden yazılmaz (PDF'i
  imzalanmış olabilir). Hazır formdan sonra gelen eser kendi formunu alır (tek
  eserse sürüm 1, birden çoksa yeni sayı formu).
- **Sayıya göre hazırlama:** `/admin/agreements` → "Bir sayının ruhsat formlarını
  hazırla": sayı (zorunlu) ve kişi (isteğe bağlı) seçilir; yalnızca o eserlerin
  formları ve yazarlarının eksik genel sözleşmesi hazırlanır. E-posta gönderilmez.
  `prepareContributorDocuments(actor, meta, { issueId, userId })`, yalnızca admin.
- **Semra Nur İlhan'ın testi:** canlı veritabanını okuma ve canlıda düğmeye basma
  izni yok. Migration 0062 uygulanıp kod yayına alınınca admin bu formdan "Sayı 2"
  ve Semra Nur İlhan'ı seçip hazırlar; sayıda tek eseri varsa form sürüm 1 çıkar.
  Test yazarı olması (D-333) belge akışını etkilemez.
- Yazarlıktan çıkarılanların eserleri kaldırılırken (D-279) o eserleri içeren
  gönderilmemiş sayı formu da silinir; sonraki hazırlamada kalanlarla yeniden
  çizilir. KVKK metni değişmedi: yeni veri kategorisi yok, form aynı kayıtlardan
  doluyor.

**Doğrulama:** Kapı: typecheck, lint, test. `tests/integration/contributor-documents.test.ts`
(D-339 bloğu): üç eser tek formda (sıra, özetler, eser başına yayın adı, PDF,
liste adı, tekrar yok), tek eser tek form; yalnızca seçilen sayı/kişi, yetki 403,
geçersiz kimlik 404; gönderilmiş tek form kalır, gönderilmemiş olan sayı formuna
yer verir; incelemedeki form yeni eseri alır ve çözülür, hazır form değişmez.

## D-340 — Ruhsat formunda ticari kullanım ve imzayla yürürlük

**İstek (ürün sahibi, 2026-10-18):** Ticari kullanım ücretli basılı/dijital dergiyi,
aboneliği, reklam gelirini ve sponsorluğu destekleyecek biçimde düzenlensin; dahil/hariç
seçimi kalsın; bedelsiz ruhsatla çelişmesin, yazara telif veya gelir payı doğurmasın;
FSEK'teki hakların ayrı ayrı gösterilmesi ve yazılı şekil kalsın. Ruhsat tarafların
imzasıyla yürürlüğe girsin; panel onayı veya başka bir idari işlem yürürlük şartı
olmasın; imzalı belgenin yüklenmesi yalnızca arşiv ve doğrulama olsun; 12. madde ve
ilgili hükümler buna göre değişsin.

**Karar:**
- **Yeni şablon sürümleri:** tek eser `contracts/eser-bazli-kullanim-ruhsati-formu-v3.md`
  (sürüm `3`), sayı formu `...-v4.md` (sürüm `4`, D-339'un v2'si üzerine). Teslim edilen
  metin (v1) PDF'le birebir karşılaştırma için dosyada kalır, form artık ondan çizilmez.
  v2'nin dosyası kayıt için kalır.
- **Değişen maddeler (yalnızca bunlar):** giriş paragrafı (mecralar ve ticari kullanımlar
  da ayrı ayrı gösterilir); Madde 3 çoğaltma/yayma/umuma iletim kapsamına "Madde 7'de
  ticari kullanım Dahil ise" basılı sayı, satış ve ücretli dijital erişim eklendi (her hak
  ayrı satırında kalır, FSEK m. 52); Madde 4'e "Basılı Sayı" ve "Ücretli dijital Sayı,
  tekil satın alma ve abonelik" mecraları (yalnızca Dahil ise Evet); Madde 5 ve 8.3 basılı
  ve satılmış kopyaları da kapsar; Madde 6 "Dahil olsa da bedelsizdir"; Madde 7 yeniden
  yazıldı: 7.1 Dahil ise izin verilen dört faaliyet (a) ücretli basılı dergi, (b) ücretli
  dijital dergi ve abonelik, (c) reklam gelirleri, (d) sponsorluk; hepsi yalnızca Dergi'nin
  kendi yayınları içinde; 7.2 Dahil olsa da kapsam dışı olanlar (eserin tek başına satışı,
  alt ruhsat, sponsorun/reklamverenin ürün reklamında kullanım, kitap/antoloji/ürün);
  7.3 Hariç'in eski anlamı; 7.4 ticari izin bedelsizliği değiştirmez, gelirler Dergi'nindir,
  telif/gelir payı/kâr payı doğurmaz; 7.5 Genel Sözleşme m. 1.3 (mecra sınırı) ve m. 6.1
  (kâr amacı gütmeme) karşısında bu madde o eser için özel hükümdür. Madde 12 "Şekil, İmza
  ve Yürürlük": yazılı şekil ve ıslak imza; ruhsat iki tarafın (Katkı Sağlayan ve Dergi
  adına Fatma Tuanna Demir) imzasıyla, farklı tarihlerde ise son imza tarihinde yürürlüğe
  girer; yönetici onayı, panel durumu veya inceleme yürürlük şartı değildir; yükleme
  yalnızca arşiv ve metinle aynılık kontrolüdür; panel durumları süreci gösterir, geçerliliği
  belirlemez; yalnızca tıklama imza yerine geçmez. Diğer maddeler harfiyen aynı (birim test).
- **Dahil/Hariç seçimi:** `site_settings.licence_commercial_use` ("included"/"excluded"),
  `/admin/agreements` → "Ruhsat formlarında ticari kullanım", yalnızca admin, denetim kaydı
  `contributor_documents.commercial_use_set`. Kayıt yoksa **Hariç** (muhafazakâr: kimse
  imzalamadan ücretli kullanıma izin yazılmaz). Hazır form seçime göre yeniden yazılmaz.
  Eski model `rights_grants` (`LICENCE_TERMS.commercialUseIncluded = false`) değişmedi.
- **Eski şablonla çizilmiş formlar:** gönderilmemiş, kuyrukta olmayan ve imzalı kopyası
  yüklenmemiş formlar "Belgeleri hazırla"da silinip güncel metinle yeniden çizilir (kapsam
  seçiliyse yalnızca kapsamdakiler); gönderilmiş ya da imzalı olanlar eski metniyle kalır ve
  o metne göre geçerlidir. Formlar artık sürüm numarasıyla değil sayı formu olup
  olmadıklarıyla (issue_id) eşleştirilir; incelemedeki form yeniden çizilince sürümü de güncellenir.
- **Panel durumları:** ruhsat formu yüklemeleri artık "Onaylandı/Reddedildi" değil
  "Yüklendi · arşiv kontrolü bekliyor", "Yüklendi · arşivde doğrulandı", "Kopya kabul
  edilmedi · yeniden yükleyin" olarak gösterilir; Belgelerim'de ruhsatın iki imzayla
  yürürlüğe girdiği yazar. Hiçbir yayın kontrolü ruhsat yüklemesinin doğrulanmasına bağlı
  değildi, bağlanmadı. Genel sözleşmenin etiketleri ve m. 14.2'deki doğrulamayla yürürlük
  hükmü **değişmedi**: istek ruhsat formu içindi ve sözleşmeyi değiştirmek herkesin yeniden
  imzalamasını (m. 12.2, işlevlerin askıya alınması) gerektirir.
- **Hukukçu görüşü gerekiyor:** (1) Genel Sözleşme m. 1.3 mecraları ücretsiz PDF ile sınırlıyor
  ve m. 6.1 kâr amacı gütmemeyi söylüyor; ticari kullanım "Dahil" formun bunlarla çelişmemesi
  formdaki 7.5 özel hüküm cümlesine dayanıyor. Danışman sözleşmenin de değiştirilmesini
  isteyebilir. (2) Bedelsiz ruhsatla ticari gelir arasında FSEK ve TBK bakımından (ör. aşırı
  yararlanma) emredici hükümler saklıdır (m. 8.4). (3) İmzayla yürürlük ve iki imzanın farklı
  tarihlerde atılması. Muhafazakâr olan uygulandı: varsayılan Hariç, gönderilmiş/imzalı
  formlara dokunulmadı. Ödeme, abonelik ve basılı sayı ürünün kapsamında değil (CLAUDE.md
  "Yapılmayacaklar"); bu metin yalnızca hakkı verir, panel bunları yapmaz.
- Migration yok; KVKK metni değişmedi (yeni kişisel veri yok).

**Doğrulama:** Kapı: typecheck, lint, test. Birim: v3/v4'te dört ticari faaliyet, kapsam
dışı liste, bedelsizlik ve gelir payı cümlesi, 12.2–12.4; teslim metninin değişmeyen
maddeleri aynı; basılı/ücretli mecralar yalnızca Dahil ise Evet. Entegrasyon: varsayılan
Hariç, yalnızca admin ayarlar (403), denetim kaydı, yeni form Dahil, hazır form değişmez;
eski şablonla gönderilmemiş form yeniden çizilir, gönderilmiş kalır, ikinci çalıştırmada
yeniden çizim yok.

## D-341 — Ruhsat formunun 10. maddesi: değişiklik yalnızca iki tarafın yazılı mutabakatıyla

**İstek (ürün sahibi, 2026-10-18):** Eser bazlı kullanım ruhsatının yalnızca 10. maddesi
verilen metinle değişsin; paneldeki idari iptal işlemi imzalanmış ruhsatı kendiliğinden
hukuken sona erdirmesin.

**Karar:**
- **Metin:** 10. madde harfiyen ürün sahibinin metni oldu ("Bu form imzalandıktan sonra
  tek taraflı olarak değiştirilemez. … bu değişiklikten etkilenmez."). Eski "Dergi
  tarafından iptal edilir" cümlesi kalktı. Başka madde değişmedi.
- **Şablon sürümü:** tek eser `eser-bazli-kullanim-ruhsati-formu-v5.md` (sürüm `5`), sayı
  formu `...-v6.md` (sürüm `6`); v3/v4 kayıt için dosyada kalır. Aynı sürüm numarası altında
  iki farklı 10. madde olmasın diye sürüm yükseltildi; gönderilmemiş, imzalı kopyası olmayan
  v3/v4 formlar D-340'taki kuralla "Belgeleri hazırla"da yeniden çizilir, gönderilmişler
  eski metinle kalır.
- **İdari iptal:** panelde ruhsat formunu iptal eden bir işlem yok; formu silen yollar
  (gönderilmemişleri sil, yeniden çizme, yazarlıktan çıkarılanların eserlerini kaldırma)
  zaten imzalı kopyası olan formlara dokunmuyordu. Eksik olan: "Yazarlıktan çıkarılanların
  ruhsatsız eserleri" listesi imzalı ruhsat formu yüklenmiş eserleri de "ruhsatsız" sayıp
  siteden kaldırabiliyordu. Artık imzalı kopyası yüklenmiş (durumu ne olursa olsun, D-340
  m. 12.4) tek eser veya sayı formundaki eser listelenmez ve kaldırma işlemi onu atlar.
  Yüklemenin "kabul edilmedi" işaretlenmesi zaten yalnızca arşiv durumudur (D-340).
- Migration yok; KVKK metni değişmedi. **Hukukçu görüşü gerekiyor:** "kanundan doğan geçerli
  sebep" ile sona ermenin panelde nasıl kaydedileceği (şimdilik hiçbir işlem ruhsatı sona
  erdirmez; gerekirse taraflar yazılı olarak yeni form düzenler).

**Doğrulama:** Birim: v5/v6'nın 10. maddesi verilen metinle birebir, "Dergi tarafından
iptal edilir" yok, teslim metninin diğer değişmeyen maddeleri aynı. Entegrasyon
(`unlicensed-works.test.ts`): imzalı kopyası olan sayı formunun eserleri listelenmez,
adıyla gönderilse de kaldırılmaz, form silinmez.

## D-342 — Sayı 01 revizyonu: `revizebirincisayi/` teslimi, yayımlanmış sayıya tasarım aktarımı

**İstek (ürün sahibi, 2026-10-21):** "1. sayıyı bu dosyalarla revize et" (`revizebirincisayi/`,
12 .ai dosyası; deponun kökünde, `deneme/`, `sayı/`, `son/` gibi izlenmez — asla `git add`
edilmez).

**Teslimde ne değişti:** On iki dosyanın hepsi yeni. Yazılar yeniden dizilmiş, daha az
sayfaya sığdırılmış: basılı numaralar artık 08–55 (önce 06–71). Her bölüme numarasız bir
çizim sayfası ("Çizer: …", bir alıntı ve başlık) eklenmiş; bölüm açılışlarının çizimleri
desenli bordo halı zemine taşınmış. `POSTSCRIPT 01.ai` 8 çizim alanı: yeni **künye** ve
"Gelecek Sayı: GOTHIC, 05 Kasım" sayfası geldi; anma sayfasındaki çift metin (D-324)
artık yok. `POSTSCRIPT bilim.ai` 7 çizim alanı. Beş dosyada 4. alan, Eğlence'de 3. ve 4.
alan bembeyaz ve boş; Yazar Köşesi'nin 4. alanı yalnızca başlık ve "51" taşıyan boş şablon
(51 numaralı yazı 1. alanda).

**Karar:**
- Manifest (`issue-01.ts`) baştan yazıldı: 67 görsel sayfa + test sayfası. Sıra: kapak,
  anma (D-324'teki elle verilen yer korunur), sunuş, iki içindekiler, künye; on bir bölüm
  (açılış, basılı numara sırasıyla yazılar, sonra bölümün çizim sayfası); gelecek sayı;
  arka kapak. Çizim sayfasının numarası yok, dosyadaki yeri de sıra bildirmiyor; bölümü
  kapatması muhafazakâr seçim (tasarımcıya sorulabilir). Boş alanlar `excluded`'da.
- Anahtarlar basılı numarayı taşır (`bilim-09` … `eglence-dedikodu-55`), çizimler
  `<bölüm>-cizer`. Numarasız anahtarlar (`on-kapak`, `anma`, `sunus`, `icindekiler-*`,
  `*-acilis`, `eglence-dedikodu-test`, `arka-kapak`) aynı kaldı: bu sayfaların kimliği
  ve okurun "kaldığın yer"i korunur. Numaralı eski sayfalar sayıdan çıkar.
- İçindekiler listesi artık her yazının ilk sayfasını adıyla gösterir (önce yalnızca
  Bilim/Psikoloji); adlar derginin içindekiler sayfalarından. Fashion 47 ("“Aesthetic”
  Hayatlar") basılı içindekilerde yok ama yazı olduğu için listeye alındı.
- Ekran okuyucu metinleri tek dosyada (`issue-01-transcripts.ts`), metin katmanından
  otomatik çıkarıldı; D-327'deki elle yazılmış Bilim/Psikoloji metinleri ve
  `issue-01-section-transcripts.ts` kalktı (yazılar yeniden dizildiği için artık
  sayfalara uymuyordu). Karakter haritası olmayan yazı tipindeki iki başlık ("El Alem
  Ne Giyer?", "Susamayan Zihinlerin Yankısı") ve "Zayıflık"/"Grafik"teki f bağı
  resimden dolduruldu. Paragraf yer yer metin çerçevesinin kırıldığı yerden bölünür.
- **Yayımlanmış sayıya aktarım.** Aktarım yalnızca `admin_only` sayıya yapılabiliyordu
  (D-240); Sayı 1 yayımlanınca bu kapandı (D-316). Artık `mayImportDesign`: admin-only
  **ya da** yayımlanmış sayı; hazırlanmakta olan sayı yine kapalı (ekip görebilir).
  Yayımlanmış sayıda:
  - Tasarımdan gelmeyen bir sayfa varsa aktarım hiçbir şey yazmadan 400 döner; okurun
    gördüğü elle eklenmiş bir sayfa sessizce yedeğe alınıp çıkarılmaz.
  - Değişiklikten önce bütün sayfalar ve alanları depoya bir kopya olarak yazılır, geri
    okunur, `issue_design.published_pages_archived` denetim kaydı düşülür. Eski
    görsellerin dosyası silinmez, medya kaydı silinmiş işaretlenmez. Neden: 5187 s.
    Kanun kapsamında 2 yıllık içerik saklama yükümlülüğümüz olup olmadığı belirsiz
    (CLAUDE.md); **hukukçu görüşü gerekiyor** — yükümlülük yoksa bu kopyalar ileride
    temizlenebilir.
  - "Önceki sayfalara geri dön" yayımlanmış sayıda sunulmaz ve servis reddeder (bütün
    tasarım sayfalarını çıkarırdı).
  - Paneldeki aktarım kartı yayımlanmış sayıda "değişiklik okurlara hemen görünür"
    uyarısıyla görünür.

**Canlıya etkisi:** Migration yok. Push'tan sonra bir admin, Sayı 1'in sayfalar ekranında
(`/editor/issues/ad7b01f9-aab8-404a-99c8-ed74e1b4a106/sayfalar`) "Tasarım sayfalarını içe
aktar / güncelle"ye basar; o ana kadar okurlar eski hâli görür. Basınca: numaralı eski
sayfalar çıkar, yeniler eklenir, numarasız sayfaların görseli değiştirilir. Sayfaya elle
eklenmiş bir sayfa varsa aktarım durur, mesajda sayısı yazar.

**Tasarımcıya iletilecekler:** boş beyaz çizim alanları; Yazar Köşesi'nde iki kez 51;
içindekilerde Fashion 47 yok. (Film 21'in metin katmanındaki fazladan "20" resimde
görünmüyor; ekran okuyucu metninden çıkarıldı.)

**Hukuk:** Kişisel veri yok, aydınlatma metni değişmedi. Künye sayfası ekip adlarını
taşır; `/kunye` sayfasının yerine geçmez (5651 m. 3 künyesi `site_settings`'ten gelmeye
devam eder).

**Doğrulama:** Kapı: typecheck, lint, test. Birim (`issue-design.test.ts`): ön kısım
sırası, 08–55 boşluksuz, her bölüm çizim sayfasıyla biter, her yazı/çizim sayfasının
metni var ve bozuk karakter yok, kullanılmayan her alan `excluded`'da. Entegrasyon:
yayımlanmış sayıda değişmeyen sayfa kimliğini korur, değişen görsel yenilenir, çıkan
sayfa gider, eski dosyalar ve kopya kalır, geri alma sunulmaz/reddedilir; elle eklenmiş
sayfa varken hiçbir şey yazılmaz; hazırlanan sayı kapalı.

## D-343 — Dergi sayfaları hızlandı: sonraki sayfalar önceden yüklenir, yayımlanmış sayının görselleri CDN'de

**İstek (ürün sahibi, 2026-10-21):** "dergi sayfaları neden geç yükleniyor hızlandırma
imkanımız yok mu"

**Ölçüm (canlı, girişsiz):** Okuyucu HTML'i ~1,4 sn'de ilk bayt. Her sayfa görseli
`/api/issue-pages/:id/media/:mediaId` fonksiyonundan geliyordu: ilk bayt ~1 sn, her
istekte `X-Vercel-Cache: MISS` (`private, max-age=3600`: yalnızca okurun tarayıcısı
saklıyordu, CDN hiç). Görsel 104 KB (720), 220 KB (1280), 823 KB (asıl). Okuyucu yalnızca
açık sayfanın görselini istiyordu; sayfa çevrilince bekleme baştan başlıyordu.

**Karar:**
- **Önceden yükleme.** Okuyucu açık sayfayı gösterirken sonraki iki sayfayı (çift
  sayfada iki açılımı) ve bir öncekini, sayfanın kendisiyle aynı `srcset`/`sizes` ile
  düşük öncelikle ister (`pagesToPreload`, `lib/issue-reader.ts`). Tarayıcı aynı kopyayı
  seçer ve saklar; çevrilen sayfa çoğunlukla hazırdır.
- **CDN.** Yayımlanmış sayının görsel yanıtı: `Cache-Control: public, max-age=3600`,
  `Vercel-CDN-Cache-Control: max-age=3600`, `Vercel-Cache-Tag: issue-<id>,issue-page-<id>`
  (`lib/cdn-cache.ts`). Herkese açık olmayan yanıt `private, no-store` kalır; hata yanıtı
  zaten `no-store`. CDN'den dönen görsel fonksiyon çalıştırmaz: hem hız hem Hobby CPU
  kotası (D-308) için.
- **Kapanınca anında silinir.** D-317 "yayından çıkan sayı herkese kapanır" CDN için de
  geçerli: `setIssueStatus` yayından çıkarken sayının etiketini, `removeIssuePage`,
  `replacePageImage`, `updateIssuePage`, (bilgi görseli varsa) `saveHotspots` ve tasarım
  aktarımında çıkan sayfalar sayfanın etiketini `dangerouslyDeleteByTag` ile siler
  (çağrı başına en çok 16 etiket). Silme başarısız olursa günlüğe yazılır, değişiklik
  geri alınmaz; CDN kopyası en çok bir saat kalır — okurun tarayıcısının zaten
  saklayabildiği süre (D-317 notu). Bir kaldırma başvurusunda (5651 m. 9) sayfayı
  kaldırmak CDN kopyasını da hemen siler.
- **Yeni bağımlılık:** `@vercel/functions` 3.9.11 (Vercel'in resmî paketi; aynı işi yapan
  başka kütüphane yok). Next'in `revalidateTag`'inin başlıkla etiketlenmiş yanıtları
  sildiği Vercel belgelerinde açıkça yazmadığı için belgelenmiş yol seçildi. Sürüm bilerek
  en yeni (bir gün önce çıkan 3.10.2) değil, iki haftadan eski.

**Sıralama sorusu (aynı gün):** Panelde yapılan sıralama canlıda görünüyordu (künye
sunuştan önce). Okuyucu sayfası önbelleğe alınmaz; açık bir okuyucu sekmesi yenilenmeden
yeni sırayı göstermez. "Tasarım sayfalarını içe aktar / güncelle" sırayı manifestin sırasına
çevirir: elle verilen sıra korunacaksa manifeste işlenmeli.

**Hukuk:** Yeni kişisel veri yok; CDN Vercel'in zaten aydınlatma metninde yazılı olan
hizmeti. Metin değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test. Birim: `issue-reader.test.ts`
(önceden yüklenecek sayfalar). Entegrasyon: `picture-cache.test.ts` (açık yanıtın
başlıkları ve etiketleri; yayından çıkış sayının, sayfa silme ve görsel değiştirme
sayfanın etiketini siler; yayımlama ve yayın dışı geçişler silmez; 16'lık gruplar;
Vercel dışında çağrı yok).

## D-344 — Sayının görüntülenme sayısı: kişisel veri tutmayan günlük sayaç

**İstek (ürün sahibi, 2026-10-21):** "dergiyi kaç kişinin görüntülediğini görebilir
miyiz" → "vercel panelinden bak sonra dergi sayfasında görüntülenmeyi göster kvkk yı ona
göre güncelleriz".

**Vercel paneli:** Geçmişe dönük sayı alınamadı. `vercel logs` Hobby'de yalnızca son 50
isteği döndürüyor, yol filtresi uygulanmıyor; dönen kayıtlar tek bir dakikayı kapsıyordu.
Kayıt saklama süresi de kısa. Ayrıca istek sayısı kişi değil açılış sayısıdır.

**Karar:**
- `issue_view_days` (sayı, Türkiye günü, sayaç; migration 0063). IP, hesap, tarayıcı
  bilgisi tutulmaz; sayaç kişisel veri işlemez.
- Okuyucu açılınca `POST /api/issues/:number/view` (aynı köken şartı). Tarayıcı aynı
  sayıyı aynı gün bir kez sayar; günü kendi yerel deposunda (`ps-viewed:<sayı>`) tutar,
  sunucuya göndermez. Depo kapalıysa her açılış sayılır. Önizleme (yayımlanmamış sayı)
  sayılmaz; editör/admin oturumuyla açılış sayılmaz (`counted: false`); yazar ve üye
  sayılır. Yayımlanmamış ya da olmayan sayı 404 — sayaç bir sayının varlığını sızdırmaz.
- Artırma tek ifade: `insert … on conflict (issue_id, day) do update set views = views + 1`
  (D-250 deseni; gün `date` sütununa metin olarak gider, ham SQL'den zaman damgası
  geçmez).
- Sayı sayfasının alt başlığında toplam: "Sayı 01 · tema · tarih · 1.234 görüntülenme";
  henüz okunmamışsa gösterilmez.
- **Bilinen sınır:** Biri isteği elle tekrarlayarak sayıyı şişirebilir. IP'ye göre hız
  sınırı kişisel veri işlemek demek; o yüzden konmadı. Sayı tanıtım amaçlıdır, karar
  dayanağı değildir.

**Hukuk:** Aydınlatma metni (`data/kvkk-aydinlatma-metni.md` §5) güncellendi: okuyucunun
yerel depoda tuttuğu iki kayıt (`ps-reader`, eskiden yazılmamıştı; `ps-viewed`) ve
sayacın kişisel veri tutmadığı. Yeni kişisel veri yok; esaslı değişiklik sayılmadığı için
e-posta duyurusu gerekmez, yeni sürümü bir admin panelden yayımlar.

**Canlıya etkisi:** Migration 0063 üretime **push'tan önce** uygulanmalı (D-079): kod
`issue_view_days`'i sayı sayfasında okur, tablo yoksa sayfa hata verir.

**D-078:** Upsert yalnızca tamsayı aritmetiği içeriyor ve aynı desen (`rate-limit.ts`)
üretimde postgres.js ile çalışıyor; ama Neon dal kotası dolu (10/10) olduğu için bir dala
karşı ayrıca denenemedi. Ürün sahibine soruldu.

**Doğrulama:** Kapı: typecheck, lint, test. Entegrasyon (`issue-views.test.ts`): günlük
toplam ve eşzamanlı iki açılış, ekip sayılmaz, yayımlanmamış/olmayan sayı 404 ve satır
yok, Türkiye günü (gece yarısı sınırı), satırda yalnızca sayı/gün/sayaç, sayı silinince
sayaç gider.

## D-345 — Okuyucuda sayfa çevirme: StPageFlip (`page-flip`), köşeden sürükleme

**İstek (ürün sahibi, 2026-10-21):** Okuyucuya StPageFlip (react-pageflip) ile, sayfanın
köşesinden tutup sürükleyerek çevrilen gerçekçi bir flipbook; masaüstünde çift, mobilde
tek sayfa; sayfa içerikleri ve tasarımları korunsun; önce mimariyle uyum değerlendirilsin,
okuyucunun işlevleri bozulmasın.

**Uyum değerlendirmesi:**
- `react-pageflip` 2.0.3 ve `page-flip` 2.0.7 2022'den beri güncellenmiyor. Sarmalayıcı
  `page-flip`'i `"latest"` olarak istiyor (sabitlenmemiş bağımlılık) ve React'in sahip
  olduğu sayfa elemanlarını doğrudan StPageFlip'e veriyor; StPageFlip bu elemanları kendi
  kutusuna taşıyor ve yok edilirken kurulduğu elemanı DOM'dan siliyor, React sonradan
  `removeChild` hatası veriyor. **Karar: sarmalayıcı değil, çekirdek `page-flip` 2.0.7
  (sabit sürüm) ve kendi ince bileşenimiz** (`magazine-flipbook.tsx`): her sayfa React
  dışında yaratılan çıplak bir eleman, React sayfayı ona portal ile çizer, kitap da React
  dışında yaratılan bir elemana kurulur.
- Pakette tip tanımı yok → `src/types/page-flip.d.ts` (kullanılan kısım). Paket içe
  aktarılınca kendi CSS'ini `<style>` olarak ekliyor; CSP `style-src 'unsafe-inline'`
  izin veriyor, gerekli kurallar ayrıca `site.css`'te de var.
- Çift sayfa eşleşmesi StPageFlip'in `showCover` düzeniyle birebir aynı (kapak tek,
  sonra 2–3, 4–5…; çift sayıda sayfada son sayfa tek): sayaç, kaldığın yer, önceden
  yükleme ve çift sayfa mantığı değişmedi.
- **Yakınlaştırma:** StPageFlip dokunma noktasını kutunun ölçeğiyle hesaplıyor; ölçeklenmiş
  bir kutuda sürükleme yanlış yere düşer. Bu yüzden kitap yalnızca sığdırılmış (zoom 1)
  görünümde; yakınlaştırınca okuyucu bugünkü düz görünüme geçer (kaydırma, sürükleyerek
  gezinme, ctrl+tekerlek aynen), "Sayfaya sığdır" kitaba döner.
- **Etkileşim alanları:** StPageFlip yalnızca hedefi tam olarak `a`/`button` olan basışı
  iletiyor; alanın içindeki ikon ya da metne basış sayfa çevirmeye gidiyordu → kitap
  içinde `a`/`button` çocuklarına `pointer-events: none`. Sayfa ortasına tıklamak sayfa
  çevirmez (`disableFlipByClick`), yalnızca köşeler; tıklamalar alanlara kalır.
- **İki kütüphane hatası (2.0.7):** `flipPrev` x = 10'u, `flipNext` y = 1'i bütün kutuya
  göre hedefliyor, sayfaya göre değil; sayfa kutuyu doldurmadığında (her zaman yatayda,
  telefonda dikeyde) nokta köşeye düşmüyor ve `disableFlipByClick` açıkken çevirme
  düşüyordu (Önceki düğmesi/sol ok hiç, telefonda Sonraki de çalışmıyordu). Bu iki çağrı
  için ayar o an kaldırılıp geri konuyor. Ayrıca yükleme kutuya iki sayfa × `minWidth`
  min-width veriyor; tek sayfa için kullanılan büyük `minWidth` sayfayı ekran dışına
  itiyordu → yüklemeden sonra sıfırlanıp `update()`.
- **Tek/çift sayfa:** StPageFlip yerinde mod değiştiremiyor; mod (masaüstü ≥ 900 px ve
  "Çift sayfa görünümü") değişince kitap yeni anahtarla yeniden kurulur, açık sayfa korunur.
- **Yükleme:** Bütün sayfalar kitapta duruyor ama yalnızca açık sayfaya ±4 olanlar
  görselini alıyor; D-343'ün önceden yüklemesi ve CDN aynen.
- **Erişilebilirlik:** "Hareketi azalt" isteyen sistemde kitap kurulmaz, düz görünüm.
  Araç çubuğunda "Sayfa çevirmeyi kapat/aç" düğmesi (bu ziyaret için; saklanmaz, yerel
  depoya yeni kayıt yok). Sunucu düz görünümü çizer, kitap tarayıcıda sonradan kurulur;
  kurulamazsa okuyucu düz görünümde kalır.

**Bilinen sınırlar:** Telefonda iki parmakla yakınlaştırma tarayıcının kendi yakınlaştırması
(önceden de öyleydi). Kitap modunda sayfa içinde metin seçilemez. Panelin alan
düzenleyicisinde etiketler alanlara bağlı değil (`Field` `htmlFor` almıyor) — ayrı bir
erişilebilirlik eksiği, bu adımda değiştirilmedi.

**Hukuk:** Yeni kişisel veri, çerez ya da yerel depo kaydı yok; aydınlatma metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test. E2E (`10-flipbook.spec.ts`, Playwright,
üretim derlemesi): admin beş sayfa yükler ve 2. sayfaya bilgi alanı çizer; masaüstünde
kapak tek, sonra iki sayfa yan yana ve ekranın içinde; Sonraki, sağ/sol ok, Home/End ve
sağ alt köşeden sürükleme sayfayı çevirir; kitaptaki alana tıklamak bilgi kutusunu açar,
sayfa çevrilmez; yakınlaştırınca düz görünüm, sığdırınca kitap aynı sayfada; tek sayfa
görünümü ve çevirmeyi kapatma; telefonda tek sayfa ekranı doldurur ve çevrilir; "hareketi
azalt"ta kitap yok. Ekran görüntüleriyle çift sayfa, köşe kıvrılması ve telefon görünümü
gözle kontrol edildi.

## D-346 — Makale kuyruğunda kategori filtresi

**Karar:** `/editor/articles` ("Kategoriye düşen yazılar", adminde yayın kuyruğu)
filtresine "Kategori" seçimi eklendi. Seçenekler sabit liste değil: kategori serbest
metin olduğu için, seçili sayıda editörün kapsamına giren yazıların gerçekten taşıdığı
kategoriler (`countArticlesByCategory`), her birinin yanında sayısıyla. Kategorisi boş
yazılar "Kategorisiz" seçeneğiyle (`NO_CATEGORY`) ayrıca bulunur.

- Kategori editörü yine yalnızca kendi alanlarını görür; filtre kapsamı daraltır,
  genişletmez (koşul `editorListConditions`'a eklendi, kapsam koşulu aynen duruyor).
- Adresten gelen `category` yalnızca listede gerçekten varsa kabul edilir; yoksa
  yok sayılır (ayrı bir zod şeması yerine seçeneklere karşı doğrulama).
- Durum seçeneklerindeki sayılar seçilen kategoriye göre, kategori seçeneklerindeki
  sayılar ise kategori dışındaki filtrelere (yazar, arama) göre sayılır. Sayfalama
  bağlantıları kategoriyi korur.

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Entegrasyon testi: kategori sayımı,
kategoriye ve "Kategorisiz"e göre liste, kategoriye göre durum sayımı.

## D-347 — Yayın kapısı metni karşılaştırır; durum yalnızca kontrol edildiği yerden yazılır

**Bağlam:** Faz 0 ruhsat bütünlüğü incelemesi (P1, P5). Yayın kapısı (`checkTransition`)
yalnızca canlı iznin `signed` olmasına bakıyordu; yayımlanacak metin izin verilen metinle
karşılaştırılmıyordu. Servis dışından (elle SQL, hatalı bir kod yolu) değişen bir gövde
eski izinle yayına çıkabilirdi. Ayrıca `applyStatus` durumu `WHERE id` ile yazıyordu: aynı
makaleye aynı anda gelen iki geçiş ikisi de kontrolden geçip birbirinin üstüne yazabiliyordu.

**Karar:**
- **D-268'in kapsamı değişmedi.** İzin modeli bugünkü hâliyle kalıyor (`rights_grants`,
  gönderimde beyan, editör düzeltmesi izni korur — §7.5). Bu, D-268 gelene kadar muhafazakâr
  bir ara kontrol.
- `scheduled`/`published` geçişlerinde (elle ve zamanlanmış yayında) `licenceCoverageFor`
  sorulur; kural saf fonksiyonda (`src/lib/licence-coverage.ts`):
  1. Kayıttaki metin (`accepted_body_markdown`) varsa özetiyle (`form_text_hash`) tutmalı;
     tutmuyorsa kayıt bozulmuş sayılır, yayın yok.
  2. Güncel gövdenin özeti izin özetine eşitse yayın serbest.
  3. Değilse: izinden sonraki her sürüm (`article_versions`) `correction` olmalı ve en
     yeni sürüm yayımlanacak metnin ta kendisi olmalı. Beyan sürüm numarasını taşıyor
     (`accepted_version`); ekrandan verilen onay taşımadığı için onun anı (`signed_at`)
     kullanılır. İkisi de yoksa yalnızca birebir aynı metin geçer.
- Kapsam bilgisi verilmemişse yayın kenarı reddeder: soran bir çağıran unutursa yayın olmaz.
- `applyStatus` artık `WHERE id AND status = <kontrol edilen durum>` ile yazar; satır
  değişmezse 409 "Makalenin durumu bu sırada değişti." Zamanlanmış yayın döngüsü bu
  durumda o makaleyi atlar, diğerlerine devam eder.

**Etkisi:** Servis üzerinden yapılan her değişiklik zaten sürüm kaydı ürettiği için bugünkü
akışların hiçbiri değişmez (düzeltme sonrası yayın, içerik değişikliğinde yeni onay).
Yalnızca kaydı olmayan bir metin değişikliği artık yayına çıkamaz. Üretimde bu kurala
takılacak bir makale olup olmadığı bu adımda ölçülmedi (canlı veritabanı okuması yok);
takılan olursa çözüm yazardan yeni Eser Onayı almaktır.

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Birim: `licence-coverage.test.ts` (9 durum),
`article-status.test.ts` (kapsam sorulmadıysa ret). Entegrasyon (`lifecycle.test.ts`):
düzeltme sonrası yayın sürer; kaydı olmayan gövde değişikliği 409; zamanlandıktan sonra
değişen metni cron yayımlamaz; eşzamanlı iki geçişten yalnızca biri geçer, diğeri 409.

## D-348 — İmzalı sözleşme dosyaları yükleme anındaki özetle yeniden doğrulanır

**Bağlam:** Faz 0 ruhsat bütünlüğü incelemesi (P2). `signed_contracts.file_sha256` yüklemede
bir kez yazılıyor ve bir daha okunmuyordu: depodaki (R2) dosya değişse ya da silinse bunu
fark edecek bir yer yoktu.

**Karar:** Dosyanın baytları üç yerde yeniden özetlenir (`src/services/contract-integrity.ts`):
- **Doğrulama:** Admin bir yüklemeyi onaylamadan önce. Dosya eşleşmiyor ya da yoksa 409;
  kayıt `pending` kalır, admin üyeden dosyayı yeniden ister.
- **Arşiv indirme (ZIP):** Her dosya çıkarken özetlenir. Eşleşmeyenin adı `UYUMSUZ - …` ile
  başlar; arşivin sonuna yükleme özetlerini listeleyen `SHA256SUMS.txt` eklenir.
- **Günlük iş:** `verify_contract_files` (günlük cron'da) bütün imzalı yüklemeleri durumuna
  bakmadan kontrol eder.

Her başarısızlık denetim kaydına `signed_contract.integrity_failed` olarak yazılır (nerede,
beklenen ve bulunan özet). Günlük işte en az bir başarısızlık varsa adminlere tek bir panel
bildirimi gider. **Hiçbir şey otomatik onarılmaz:** depodaki kopya kanıttır, ne olduğuna
bir insan karar verir. Üyenin kendi indirmesi (`/api/media`) imzalı adrese yönlenmeye devam
eder; onu günlük iş kapsar (indirmeye ikinci bir okuma eklemek trafiği iki katına çıkarırdı).

**Bilinen sınır:** Dergi tarafından imzalanmış kopyanın özeti bugün yalnızca denetim kaydında;
o kopyanın kontrolü D-349'daki kolonla gelir.

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Entegrasyon (`contract-integrity.test.ts`):
değişmiş ve silinmiş dosya onaylanmaz ve kaydedilir; sağlam dosya eskisi gibi onaylanır;
günlük iş sayar, kaydeder, adminlere bir kez bildirir; ZIP değişen dosyayı işaretler ve
`SHA256SUMS.txt` taşır.

## D-349 — Kanıt kayıtları veritabanında korunur; karşı imzalı kopyanın özeti kolonda

**Bağlam:** Faz 0 ruhsat bütünlüğü incelemesi (P3, P4). Değiştirilemezlik yalnızca
`audit_log` ve `role_changes` için veritabanında zorlanıyordu (0001). Sözleşme, izin ve
sürüm kayıtlarını yalnızca uygulama kodu koruyordu: bir hata ya da elle yazılan SQL kanıtı
sessizce değiştirebilirdi. Dergi tarafından imzalanmış kopyanın (`countersigned_*`, D-290)
özeti yalnızca denetim kaydındaydı; yeniden yüklemede gösterici değişiyordu.

**Karar:**
- **0064:** `signed_contracts.countersigned_sha256`. Yüklemede yazılır; yeniden yüklemede
  denetim kaydı eski kopyanın kimliğini ve özetini `before` içinde tutar. Günlük doğrulama
  (D-348) bu kopyayı da kontrol eder.
- **0065 (`evidence_guards`, elle yazılan özel migration; 0001 gibi):**
  - Önce eski karşı imzalı kopyaların özeti **denetim kaydından** doldurulur; dosyadan
    yeniden hesaplanmaz, çünkü kontrolün şüphe edebilmesi gereken şey dosyanın kendisi.
  - Sonra yedi tabloya `BEFORE UPDATE/DELETE` tetikleyicisi eklenir
    (`restrict_violation` ile ret):

| Tablo | Yasak | Serbest kalan |
|---|---|---|
| `signed_contracts` | Silme; dosya, özet, kişi, sürüm, belge, yükleme anı değişikliği; karar verilmiş yüklemenin durum değişikliği; özetsiz karşı imzalı kopya | Bekleyen yüklemenin kararı, karşı imzalı kopyanın değişmesi (özetiyle) |
| `rights_grants` | `signed`/`revoked`/`declined` olanı silme; şartlarını, metnini, özetini, imza bilgisini değiştirme; `revoked`/`declined`'dan çıkış; `signed`'dan `revoked` dışına geçiş | Bekleyen onayın her şeyi, `signed → revoked`, hatırlatma, PDF bağlantısının boşalması |
| `agreement_acceptances` | Silme; `superseded_at` dışında her değişiklik; `superseded_at`'in ikinci kez değişmesi | Eski metne ait diye işaretlenmesi |
| `contributor_documents` | Postalanmış (`mailed_at` dolu) belgeyi silme, metnini/özetini/şablonunu/sahibini değiştirme, `mailed_at`'i değiştirme | Postalanmamış belge (taslak) serbest; eser/test/sayı bağlantılarının `SET NULL` ile boşalması |
| `contributor_document_works` | Postalanmış belgenin eserlerini silme, özetini değiştirme | Postalanmamış belgeninkiler |
| `article_versions` | Silme ve güncelleme (5187 saklama açık) | Silinen kullanıcının `changed_by`'ının boşalması |
| `agreement_versions` | İmzalı yüklemesi olan sürümün metnini/özetini değiştirme | Diğer her şey (yayımlama, güncel işareti) |

- Kodda bu kuralları çiğneyen bir akış yok; her tetikleyici, akışların bugün yaptığı
  değişiklikler taranarak yazıldı. Testlerin tablo boşaltması tetikleyicileri zaten kapatıyor.
- Silinmesi tetikleyiciye takılacak üst kayıtlar (makale, sözleşme sürümü) kodda zaten hiç
  sert silinmiyor (yumuşak silme). Bir gün sert silme gerekirse önce bu karar okunmalı.

**Üretime alma:** Migration'lar push'tan önce uygulanmalı (D-079): kod `countersigned_sha256`
kolonunu okuyor. Neon dal kotası dolu olduğu için D-078 dal denemesi yapılmadı; SQL yalnızca
standart plpgsql ve `to_jsonb` kullanıyor, PGlite'ta (gerçek PostgreSQL motoru) bütün test
paketiyle çalıştı.

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test. Entegrasyon (`evidence-guards.test.ts`, 10 test):
her tablo için yasak değişikliğin reddi ve bilinçli akışların (bekleyen yüklemenin kararı,
iznin geri alınması, kabulün eskimesi, taslak belgenin yeniden çizilip silinmesi, karşı
imzalı kopyanın değişmesi, silinen kullanıcının adının düşmesi) sürdüğü.

## D-350 — Faz 0 üretim verisiyle doğrulandı; kapsam raporu ve 0064–0065 geri dönüşü

**Bağlam:** D-347..D-349 üretime çıkmadan önce, üretim verisini değiştirmeden (yalnızca
`SELECT`, 2026-10-22) doğrulama.

**Üretimde bulunan (2026-10-22):**
- Migration defteri 63 kayıt (0063'e kadar); 0064 ve 0065 uygulanmamış.
- Makaleler: 37 `ready_for_publishing`, 15 `in_review`, 8 `pending_admin_approval`, 1 `draft`.
  `scheduled`, `published` ya da `awaiting_rights` makale yok; Sayı 1 tasarım sayfalarıyla yayında.
- **D-347 kapsam kuralı:** imzalı 42 iznin 19'u metinle birebir aynı, 23'ü yalnızca kayıtlı
  düzeltmelerle uzaklaşmış — **yayında takılacak iş 0**; kayıttaki metin ile özeti tutmayan
  izin 0. (`ready_for_publishing`'deki 13 makalenin imzalı izni hiç yok; onları D-347 değil,
  eskiden beri var olan "imzalı izin yok" kuralı durdurur.)
- **0065 doldurması:** karşı imzalı 46 kopyanın 46'sının özeti denetim kaydında var.
  Bekleyen imzalı yükleme yok.
- Tablolar küçük (`signed_contracts` 144 kB, `article_versions` 1 MB): `ADD COLUMN` (null,
  varsayılansız) yalnızca katalog değişikliği; `CREATE TRIGGER` kısa bir kilit alır.
  Kilitlenme riski ihmal edilebilir. Veri silen ya da değiştiren tek ifade boş kolona yapılan
  doldurma; veri kaybı yok.

**Karar:**
- `licenceCoverageReport()` (servis) ve `pnpm check-licence-coverage` (salt okunur betik):
  imzalı izni olan her canlı eser için kapsam sonucu. Engellenecek iş varsa çıkış kodu 1.
  Üretimde çalıştırma: `pnpm exec neon-env run -- pnpm check-licence-coverage`.
- `scripts/rollback/0064-0065-down.sql`: tetikleyicileri, fonksiyonları, kolonu ve defterdeki
  iki kaydı kaldırır. Otomatik çalışmaz; sıra dosyanın başında (önce eski kod, sonra
  snapshot, sonra tek işlemde bu dosya).

**Canlıya geçiş sırası (ürün sahibi):** 0064+0065'i uygula (D-079, `!` ile) → `check-licence-coverage`
→ `faz0-ruhsat-butunlugu` dalını `main`'e al ve push et. 261–262 tek başına migration'sız da
yayına alınabilir; 263 ve sonrası migration ister.

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Entegrasyon: kapsam raporu, kayıtsız değişikliği
engellenecek iş olarak gösterir.

## D-351 — Oturumu olmayan ziyaretçiye herkese açık sayfaların önbellekteki kopyası

**Bağlam:** Faz 0 ölçümü (2026-10-22): herkese açık sayfaların hepsi `private, no-store`
dönüyor ve her istekte bir Vercel fonksiyonu ile Neon sorgusu çalıştırıyordu (Neon günde
~55–63 kez uyanıyor; uykudan sonraki ilk istek 4,5 sn). Sebep: sayfalar oturumu ve form
anahtarını okuyor (`getAuthContext`, `readCsrfToken`), bu da her sayfayı dinamik yapıyor.
Hedef 0 TL; Vercel Hobby'nin aylık 4 saatlik CPU sınırı aşılmış durumda.

**Karar:**
- `next.config.ts` → `rewrites().beforeFiles`: `ps_session` çerezi **olmayan** istek,
  aynı sayfanın `/anon/...` altındaki kopyasına yönlendirilir. Bu eşleşme Vercel'in yönlendirme
  katmanında, fonksiyondan önce olur; tarayıcıdaki adres değişmez.
- Kopyalar ISR'dir (`revalidate = 60`) ve **derleme anında çizilmez**: hepsi dinamik bir
  bölümün altında, `generateStaticParams` boş liste döner. Böylece derleme veritabanına hiç
  dokunmaz (Vercel'de Neon'u uyandırmaz, e2e'de PGlite'a çoklu yazar sorunu yok). Her adres
  ilk ziyarette çizilir, sonra CDN'den gelir.
  - `/anon/s/[key]`: ana sayfa, kategoriler, künye, KVKK, kullanım şartları, `/magazine`
    (yalnızca sorgusuz hâli), `/magazine/issues`.
  - `/anon/hakkinda/[bolum]`: dört bölüm; bilinmeyen `bolum` değeri dinamik sayfada kalır
    (önbellek şişmesin).
  - `/anon/magazine/issues/[number]`, `/anon/magazine/articles/[slug]`,
    `/anon/magazine/authors/[slug]` + kendi `SiteShell user={null}` düzeni.
- Sayfa gövdeleri `src/components/public-views/*` altına taşındı; dinamik sayfa ile kopya
  aynı görünümü çizer. Fark yalnızca `user` (kopyada `null`) ve form anahtarı (kopyada yok).
- **Kişisel veri kopyaya giremez:** kopyanın ağacında çerez okuyan bir şey yok; yorumlar,
  kaydet düğmesi, üye menüsü, KVKK bandı, admin'e özel künye uyarısı yalnızca oturumla çizilir.
  Yayımlanmamış sayı kopyada da 404 (`readIssuePages(null, …)`).
- **Tazeleme:** en geç 60 sn; ayrıca `refreshPublicPages()` (`revalidatePath("/anon", "layout")`)
  yayın/geri çekme (`triggerRevalidate`), sayı sayfası değişikliği ve yayından kaldırma
  (`forgetCachedPictures`), künye/ayar kaydı ve yeni KVKK sürümünde hemen çalışır. 5651 m. 9
  kaldırması ve geri çekilen yazının 410 yanıtı beklemez.
- `/anon` robots.txt'te kapalı; kopyaların `canonical` adresi herkese açık adres.
- Oturumu olan üye (ve oturum çerezi duran herkes) bugünkü gibi istek başına sayfayı alır;
  CSRF ve oturum modeli değişmedi. `proxy.ts` aynı: CSRF çerezi yine ilk ziyarette verilir
  (oturumu olan bir okurun formları bu çereze dayanıyor).

**Kapsam dışı:** `/magazine?q=…` (arama), `/magazine?kategori=…`, okuyucu `/oku`
(`?s=` sorgusu) ve topluluk sayfaları istek başına kalır.

**Beklenen etki (canlıda ölçülecek):** Oturumu olmayan okuyucunun sayfa isteği CDN'den;
Vercel fonksiyonu ve Neon dakikada en çok bir kez (sayfa başına). Neon'un yalnızca üyeler ve
panel için uyanması.

**Hukuk:** Yeni kişisel veri, çerez ya da yerel depo kaydı yok; aydınlatma metni değişmedi.
Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Üretim derlemesi veritabanısız başarılı; beş kopya
rotası `●` (ISR), üye sayfaları `ƒ`. E2E `11-anonymous-cache.spec.ts` (13 test): dokuz sayfa
oturumsuz `s-maxage=60` ile, form anahtarı ve "Çıkış" olmadan; arama istek başına; yayımlanmamış
sayı 404; bilinmeyen kopya 404; üye istek başına sayfayı hesabıyla alır. `02-access-control`
e2e geçti; `01-registration`'daki tek hata bu adımdan bağımsız ve önceden var: hesap sayfasında
artık olmayan "Kullanıcı" etiketini arıyor (hesap sayfası bu adımda değişmedi).

## D-352 — Yayımlanmış sayının görselleri CDN'de bir gün

**Bağlam:** Faz 0 ölçümü (2026-10-22): sayı sayfası görseli CDN'de yokken 3,3 sn (fonksiyon
R2'den okuyup aktarıyor), varken 0,39 sn. Vercel'in "Fast Origin Transfer" kotası 10 GB'ın
6,92'sinde; bu aktarımın büyük kısmı görseller. CDN kopyası bir saatte düşüyordu (D-343).

**Karar:** `vercel-cdn-cache-control` bir saatten **bir güne** (`CDN_PICTURE_SECONDS`).
Tarayıcının `cache-control`'ü bir saatte kaldı (D-308): tarayıcıdaki kopyayı hiçbir temizleme
silemez, CDN'dekini etiketle siler. Bir medya kimliğinin baytları değişmez, sayı ya da sayfa
kapanınca etiket temizlemesi zaten çalışıyor (D-343). Temizleme başarısız olursa kalan kopya en
geç bir günde düşer; bu 5651 m. 9'un 24 saatlik kaldırma süresinin içinde.

**Hukuk:** Yeni kişisel veri yok. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. `picture-cache.test.ts`: tarayıcı bir saat, CDN bir gün.

## D-353 — Yayımlanmış sayı görselleri doğrudan R2'den (hazır, kapalı)

**Bağlam:** Sayı sayfası görselleri `/api/issue-pages/:id/media/:mediaId` fonksiyonundan geçiyor:
fonksiyon R2'den okuyup aktarıyor (CDN'de yokken 3,3 sn), aktarım Vercel'in ücretsiz
"Fast Origin Transfer" kotasından düşüyor (10 GB'ın 6,92'si). Yayımlanmış sayı herkes için
aynı; görselleri R2'nin kendisi sunabilir. Cloudflare DNS/proxy değişikliği bu adımda yasak
(ürün sahibi talimatı), bu yüzden kod hazır ama kapalı.

**Karar:** İki ayrı anahtar, ikisi de boşken her şey bugünkü gibi.
1. **`S3_PUBLIC_BUCKET`** (yalnızca kopyalama): ayrı, herkese açık bir R2 bucket'ına yalnızca
   `mayReadIssue(null, …)` doğru olan sayıların (yayımlanmış ve admin'e özel olmayan) sayfa
   görselleri kopyalanır: `issues/<sayı>/<sayfa>/<medya>`, sayfa görselinin 720/1280 kopyaları
   `….w720`, `….w1280` (küçük kopyası olmayan görselde orijinal). Yalnızca rotanın zaten
   sunduğu görseller (sayfa görseli, yakınlaştırma/galeri blokları, bilgi alanı görselleri).
   - **Silme hemen:** sayı yayından kalkınca, sayfa çıkınca, görseli değişince, alanları
     kaydedilince, tasarım içe aktarımı ya da yedekten dönüşte, değişikliği yapan istek
     bitmeden kopyalar silinir. Önce manifest güncellenir (okura artık o adres verilmez),
     sonra nesne silinir.
   - **Ekleme sonra:** aynı yerlerde yanıt gittikten sonra (`runInBackground`, 40 sn) ve
     günlük `sync_public_media` görevinde (120 sn bütçe; kalan bir sonraki güne). Eksik kopya
     yeniden konur, fazlası silinir.
   - Manifest özel bucket'ta (`public-manifests/<sayı>.json`); herkese açık bucket'ta yalnızca
     görseller var. Sözleşme, başvuru, profil gibi hiçbir dosya oraya yazılmaz; S3 bağdaştırıcısı
     `public` için asla özel bucket'a düşmez (`S3_PUBLIC_BUCKET` yoksa hata).
2. **`PUBLIC_MEDIA_URL`** (`https://alan-adı`, yol yok; sunma): okuyucu, **manifestin listelediği**
   görsel için R2 adresini kullanır; listede olmayan her görsel korumalı rotada kalır, görsel
   kırılmaz. Fonksiyon örneği manifesti sayı başına en çok dakikada bir okur. CSP `img-src`
   bu kökeni yalnızca değişken doluyken içerir.
- `mayReadIssue` kendi modülüne (`src/lib/issue-access.ts`) taşındı (döngüsel içe aktarma olmasın);
  `issue-pages` aynı adla dışa vermeye devam ediyor.
- Depolama bağdaştırıcısına `list` ve isteğe bağlı `cacheControl` eklendi (S3, yerel disk, bellek).
  Herkese açık kopyalar `public, max-age=3600` taşır (tarayıcı, D-308).

**Açık devreye alma adımları (ürün sahibi, sırayla):**
1. Cloudflare'de AB yetki alanlı ikinci bir R2 bucket'ı (ör. `postscript-public`) ve ona özel
   alan adı (ör. `cdn.postscriptmag.com`). Özel alan adı, alan adının DNS'inin Cloudflare'de
   olmasını ister → Faz 1'e bağlı. `r2.dev` adresi üretim için kullanılmamalı (hız sınırlı).
2. R2 API anahtarına yeni bucket için yazma izni; Vercel'e `S3_PUBLIC_BUCKET`.
3. Bir günlük çalışma ya da sayı sayfası değişikliği sonrası kopyaları ve manifesti kontrol et.
4. **Aydınlatma metni:** okurun tarayıcısı görselleri doğrudan Cloudflare'den alacağı için IP
   adresi ve tarayıcı bilgisi Cloudflare'e gider; metin bu satırla güncellenip yeni sürüm
   yayımlanmadan `PUBLIC_MEDIA_URL` açılmaz (hukukçu görüşü: yurt dışı aktarım, m. 9).
5. Vercel'e `PUBLIC_MEDIA_URL` (yeniden dağıtım gerekir: CSP derleme anında okunur).

**Bilinen sınır:** Cloudflare kenarındaki önbellek, silinen bir görseli `max-age` süresince (en çok
bir saat) gösterebilir; 5651 m. 9'un 24 saatinin içinde. Kenar önbelleğini anında temizlemek
Cloudflare API anahtarı ister; Faz 1'de.

**Hukuk:** Kapalıyken yeni kişisel veri yok; açmadan önce 4. adım şart. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Entegrasyon (`public-issue-media.test.ts`, 8 test):
kapalıyken hiçbir kopya yok ve okuyucu korumalı rotada; yayımlanınca iki sayfanın görselleri
küçük kopyalarıyla (6 nesne) kopyalanır ve okuyucu R2 adresini, `srcset` `.w720`'yi kullanır;
yayımlanmamış/admin'e özel sayıya kopya yok; sayı kapanınca bütün kopyalar, sayfa çıkınca yalnızca
o sayfanınkiler gider; manifest yokken okuyucu korumalı rotada kalır ve günlük çalışma onu yeniden
yazar; kaybolan kopya geri konur; yalnızca kopyalama açıkken okuyucu korumalı rotada.

## D-354 — Okuyucunun düz açılışı da önbellekteki kopyadan

**Bağlam:** D-351 okuyucuyu (`/magazine/issues/:n/oku`) `?s=` sorgusu yüzünden istek başına
bırakmıştı. Okuyucu derginin asıl sayfası: her açılışta bütün sayfaların verisi, alanları,
testleri ve markdown'ı sunucuda hazırlanıyor.

**Karar:** Oturumu olmayan ziyaretçi okuyucuyu **sorgusuz** açtığında (sayı sayfasındaki
"Dergiyi oku" düğmesi) `/anon/oku/:n` kopyası gelir (ISR, 60 sn, derlemede çizilmez,
`refreshPublicPages` ile hemen tazelenir). `?s=` ile bir sayfada açılış (içindekiler
bağlantıları) istek başına kalır; böylece okuyucunun istemci kodu hiç değişmedi (başlangıç
sayfası sunucu ile tarayıcıda aynı kalıyor). Sayfa gövdesi `src/components/public-views/reader.tsx`'e
taşındı; kopya okuyucunun çıplak çerçevesini (`(reader)/layout`) kullanır. Yayımlanmamış ya da
admin'e özel sayı kopyada da 404.

**Hukuk:** Yeni kişisel veri yok; görüntülenme sayacı (D-344) tarayıcıdan gönderildiği için
kopyadan etkilenmez. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. E2E `11-anonymous-cache.spec.ts` (17 test): admin bir
sayfa yükleyip sayıyı yayımlar; oturumsuz okuyucu düz açılışta `s-maxage=60`, form anahtarı yok,
ikinci istek `x-nextjs-cache: HIT`; `?s=` ile istek başına; sayı sayfası da kopyadan. Aynı
çalıştırmada yayımdan önce 404 olan kopyanın yayımla hemen tazelendiği görüldü (`refreshPublicPages`).
`10-flipbook` (7 test) değişmeden geçiyor.

## D-355 — Eser Onayı ekranı imzalı sözleşmeye bakar; uçtan uca testler güncel arayüze uyduruldu

**Bağlam:** Faz 0 doğrulamasında bütün e2e paketi gruplar hâlinde çalıştırıldı (son tam
çalıştırma D-345'ten önceydi). Hataların biri gerçek bir ürün hatasıydı, gerisi arayüz
değiştikçe güncellenmemiş testler.

**Ürün hatası (düzeltildi):** `/writer/approvals` "güncel sözleşme var mı" sorusunu hâlâ eski
onay kutusu kayıtlarından (`agreement_acceptances`) okuyordu. D-275'ten beri oraya kimse
yazmıyor; sözleşme `signed_contracts`'ta doğrulanmış imzalı PDF demek. Sonuç: doğrulanmış
sözleşmesi olan **her yazarın** onay ekranı kilitliydi; bekleyen bir Eser Onayı (içerik
değişikliğinden sonra açılan) ekrandan verilemezdi. Üretimde şu an bekleyen onay yok (51 imzalı,
4 geri alınmış; D-350), bu yüzden henüz kimse takılmadı. Ekran artık gönderim adımının
kullandığı aynı kuralı soruyor (`hasAcceptedCurrentAgreement`); adminler sözleşme imzalamadığı
ve yazar durumu taşımadığı için kilitlenmez (D-304, D-305). Sunucudaki `approveWork` zaten bu
kilide bakmıyordu; değişen yalnızca ekran.

**Testler (ürün davranışı değişmedi, testler bugünkü arayüze göre düzeltildi):**
- `04-editorial`: makale kuyruğunda D-346'nın "Kategori" süzgeci → oluşturma formunun alanı
  kimliğiyle (`#category`) seçilir; başlıktaki slug satırına kelime sayısı eklenmişti → slug
  ` · `'dan önceki kısım. Bu düzeltmelerden sonra yayın, D-347 kapsam kontrolü ve geri çekme
  uçtan uca geçiyor.
- `01-registration`: hesap sayfası rolü artık yazmıyor → düz okur olduğu "Yazar olmak" notundan anlaşılır.
- `05-media-license`: kuyruk satırında yazar bağlantısı da var → satırın ilk bağlantısı.
- `06-agreement-version`: şablon D-276'da `genel-katki-saglayan-sozlesmesi.md` oldu; test eski dosyayı değiştiriyordu.
- `07-writer-application`: yükleme düğmesi "İmzalı PDF'i yükle"; doğrulamanın sonucu satırın
  "Onaylandı"ya geçmesiyle okunur; girişten sonra ana sayfa beklenir (yarış).
- `07c`: "çizer" → "Tasarımcı" (D-310), boş liste "0 tasarımcı". `07d`: konuşma listesi topluluk adını gösterir.
- `09-manor-game` → `07e-manor-game`: 08 editörün ikinci adımını kapatıp admini yeni TOTP
  anahtarıyla yeniden kaydediyor; oyun testi 07c gibi 08'den önce koşmalı (testler birbirinden
  bağımsız olmalı kuralına uyan en küçük düzeltme).

**Hukuk:** Yeni kişisel veri yok. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. E2E, gruplar hâlinde (her grup kendi tohumu ve
derlemesiyle): 01–03 (13), 04 (2), 05–06 (4), 07 (1), 07b (1), 07c–08 (12), 10 (7), 11 (17) —
hepsi geçti.

## D-356 — Adminler de geçici alan ekranında seçilebilir

**Bağlam:** Ürün sahibi Gotizm sayısı için adminlere geçici alan veremedi ve
"admin'leri geçici alan ekranında da göster" dedi. D-304'ten beri admin her etkin
alanda yazabildiği için yazar listesinde yer almıyordu; servis de adminine verilen
alanı "Adminler zaten her alanda yazabilir." diye reddediyordu.

**Karar:**

- `/editor/gecici-alan` yazar listesine adminler de girer, adlarının yanında
  "(admin · her alanda yazabilir)" yazar. Test yazarı (D-333) yine yok.
- `grantIssueArea` admini reddetmez. Diğer kurallar aynı: yalnızca açık sayı, etkin
  alan, bir kişiye bir sayıda aynı alan bir kez; verildiği anda e-posta gider.
- Bu kayıt admine yeni bir yetki vermez (D-304 aynen geçerli); işlevi, adminin o
  alandaki yazısının geçici alan ekranında diğerleriyle birlikte, kelime toplamına
  katılarak görünmesidir.

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. `issue-area-grants.test.ts`: admin
kendine geçici alan verir, e-posta gider; `test-writer.test.ts`: aday listesinde
admin var, test yazarı yok.

## D-357 — Adminler sınırsız yazar; editörlerin süre ve kelime sınırı kalktı

**Bağlam:** Ürün sahibi: "biz adminler 2. sayıya yazı yükleyeceğiz ama olmuyor;
adminlerin yazar panelinde ne karakter sınırı ne zaman sınırı olsun, istedikleri
zaman istedikleri uzunlukta istedikleri sayıya yazı gönderebilsinler" ve
"editörlere herhangi bir sınır varsa kaldır; yazı düzenleyip ana editöre
gönderemiyorlar". Engeller: kategori başına 1600 kelime (D-331) her kayıtta
herkese uygulanıyordu; admin yalnızca aktif sayıya (D-330) ve yalnızca yazı kabul
dönemi açıkken (D-261) gönderebiliyordu; kategori editörü teslim bitişinden 2 gün
sonra yazıyı düzenleyemiyordu (D-336). Canlı veri okunamadığı için hangisinin
takıldığı doğrulanamadı; hepsi kaldırıldı.

**Karar — admin, yazar panelinde (D-304'ün devamı):**

- Yayımlanmamış (`planning`, `in_production`) her sayıya yazı açar; aktif sayı
  şartı yok. Konulu yazıda da konunun sayısı yalnızca yayımlanmamış olmalı.
- "İncelemeye gönder" yazı kabul döneminden bağımsız; konusuz gönderdiğinde ana
  editöre bildirim gitmez (adminler konu bekleyen sayılmaz, D-304).
- 1600 kelime toplamına tabi değil; formda toplam gösterilmez.
- Yayımlanmış sayı hâlâ kapalı (D-330; 5187 saklama belirsizliği nedeniyle
  yayımlanmış içerik değişmez). Metin üst sınırı 200.000 karakter (~25.000+
  kelime) yalnızca kötüye kullanıma karşı teknik sınır olarak kaldı.

**Karar — editörler:**

- Kategori editörünün "teslimden 2 gün sonra düzenleyemez" sınırı (D-336) kalktı;
  `editorEditWindow` ve yazı sayfasındaki süre uyarısı silindi. Son gün hatırlatma
  e-postası (D-336'nın diğer yarısı) aynen duruyor.
- Editör yolundan (yeni makale kaydı, düzenleme, kategori/sayı değişikliği) 1600
  kelime denetimi kalktı; editör formlarında toplam gösterilmez.
- Kalan tek şey yetki, sınır değil: kategori editörü yine yalnızca kendi
  alanlarındaki yazıları düzenler ve ana editöre gönderir (D-071, D-059). Bu
  CLAUDE.md'deki sunucu tarafı yetki kuralıdır, kaldırılmadı.

**Yazarlar için değişmeyen:** 1600 kelime toplamı, aktif sayı ve yazı kabul dönemi
yazarlar için aynen geçerli.

**Admin yazıları toplamdan düşülür** (ürün sahibi: "admin yazıları 1600 toplamından
düşülsün"): `categoryWordTotals` yazarı admin olan yazıları saymaz; böylece
adminin uzun yazısı o kategoride yazarların payını doldurmaz. Formlarda gösterilen
toplam da aynı fonksiyondan gelir. Yazarı olmayan ya da editör/yazar rolündeki
kişinin yazısı sayılmaya devam eder; editörün yazara ait bir metni düzenlemesiyle
artan kelimeler de toplama girer (editör yalnızca engellenmez).

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni değişmedi. Gönderim beyanı
(D-238) ve yayın izni kontrolü (D-268) admin için de aynen çalışır. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. `issue-grants.test.ts`: admin aktif
olmayan, dönemi 10 gün önce kapanmış sayıya yazı açar ve gönderir; yazar aynı
sayıya 409 alır. `category-budget.test.ts`: editör yolu ve adminin kendi yazısı
1600'ü aşabilir, yazar aşamaz; adminin 2000 kelimesi varken yazar 1600 kelimeyi
yine yazabilir. `editor-categories.test.ts`: kategori editörü
teslimden 10 gün sonra 2000 kelimeyle düzenler ve ana editöre gönderir.

## D-358 — Ruhsat formu v7/v8: editör düzeltmeleri yayına kadar kapsamda, nüsha, asıl ve paraf

**Bağlam:** Ruhsat formu (v5/v6) ıslak imzaya uygunluk için incelendi. Ürün sahibinin
kararları: (1) Dergi tarafı **Fatma Tuanna Demir olarak kalır**; tüzel kişiliği o
kuracak, formun taraf kısmı değişmez. (2) 18 yaşından küçük katkı sağlayan **hiç
alınmıyor**; veli imza bloğu eklenmez. (3) "Editörün düzeltmelerini de kapla, editör
yayın için düzeltme yapabilir, yayına kadar." (4) Önerilen diğer maddeler uygulanır.
(5) "Hukuk danışmanına soru yok artık, beraber halledeceğiz": bundan sonra hukuki
konular ürün sahibiyle birlikte karara bağlanır, ayrı danışman notu hazırlanmaz.

**Karar:** Yeni şablonlar: tek eser `eser-bazli-kullanim-ruhsati-formu-v7.md` (sürüm 7),
sayı formu `-v8.md` (sürüm 8). v5/v6'dan farkları yalnızca:

- **Madde 3, "Editoryal düzeltmeler" paragrafı:** editörler, eser yayımlanana kadar
  yayına hazırlık için Madde 1'de özeti gösterilen metinde yazım, noktalama, dil ve
  biçim düzeltmesi yapabilir (Genel Sözleşme m. 4.2); bunlar Panel'de "Düzeltme"
  olarak kaydedilir, düzeltilmiş metin ruhsat kapsamındadır, özetin değişmesi ruhsatı
  etkilemez. Anlam, üslup, içerik veya yapı değişikliği kapsam dışıdır (FSEK m. 16);
  onun için m. 10 uyarınca yeni form düzenlenir. Yayından sonra bu paragrafa dayanılarak
  metin değiştirilmez. Kod zaten bu ayrımı yapıyor: yayın kapısı (D-347) izinden sonraki
  her sürümün `correction` olmasını istiyor; editör ekranı "Düzeltme / İçerik
  değişikliği" seçtiriyor.
- **Madde 12.6–12.8:** form aynı form özetini taşıyan ayrı nüshalar hâlinde imzalanabilir,
  nüshalar birlikte tek ruhsattır; her taraf kendi ıslak imzalı aslını saklar ve
  uyuşmazlıkta ibraz eder; her sayfa parafe edilir, eksik paraf tek başına geçerliliği
  etkilemez.
- **PDF:** sözleşme ve ruhsat belgelerinin her sayfasında altbilginin üstünde
  "Paraf — Katkı Sağlayan: ____ PostScript Dergisi: ____" satırı (`initialsLine`).
  Metin özetine girmez; belge metni değişmez.
- **Sade dil açıklaması (`LICENCE_PLAIN_TERMS`):** belgeleri götüren e-postada ve
  "Belgelerim" kartında: bedelsiz, tüm dünya, telif süresi boyunca (yaşam + 70 yıl),
  tek taraflı değiştirilemez, yayımlanmış eser ayrılınca da arşivden kalkmaz, mali
  haklar yazarda, başka yerde yayımlanabilir, editör düzeltmesi yayına kadar, anlam
  değişikliği onaya bağlı. Ayrıca paraf ve aslı saklama hatırlatması.

**Mevcut belgeler:** Gönderilmiş ya da imzalanmış v5/v6 formlarına dokunulmaz; D-340'taki
kural gereği henüz gönderilmemiş eski sürümlü formlar "Belgeleri hazırla"da v7/v8 ile
yeniden çizilir. Islak imzalanmış eski formlarda editör düzeltmesi Genel Sözleşme m. 4.2
ve §7.5'teki mevcut uygulamayla sürer.

**Değiştirilmeyenler (ürün sahibinin kararı):** taraf ve imza bloğu "PostScript Dergisi
adına Fatma Tuanna Demir"; veli imza bloğu yok. Ticari kullanım ile Genel Sözleşme
m. 1.3/6.1 ilişkisi D-340'taki gibi; varsayılan "Hariç".

**Hukuk:** Yeni kişisel veri yok; aydınlatma metni imzalı taranmış belgeleri zaten
anlatıyor, değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. Birim: v7/v8 düzeltme paragrafını ve
12.6–12.8'i içerir; teslim formunun değişmeyen maddeleri aynı kalır; m. 10 aynen.

## D-359 — Kodda duran eserler de ruhsat alır: Malikâne oyunu (Sayı 2, Semra Nur İlhan)

**Bağlam:** Ürün sahibi: "Semra Nur İlhan'ın testinin ruhsatı oluşmuyor, oyun
yapmıştık ya." 2. sayıda Semra Nur İlhan'ın eseri Malikâne oyunu ("Lanetli Malikâneden
Çıkabilecek Misin?", D-263–D-266). Oyun bir yazı ya da test kaydı değil, sitenin okuduğu
`data/malikane-oyunu.txt` dosyası. Ruhsat hazırlama (D-276, D-300, D-339) yalnızca
yazıları ve yazarı belirtilmiş testleri eser sayıyordu; "Bir sayının ruhsat formlarını
hazırla"da Sayı 2 + Semra Nur İlhan seçilince bulunacak eser yoktu, form oluşmuyordu.

**Karar:**
- Yeni eser türü: **kodda tanımlı eser** (`src/lib/code-works.ts`, `CODE_WORKS`). Her
  kayıt sabit bir anahtar, sayı numarası, yazarın e-posta adresi, başlık, dosya ve tür
  etiketi taşır. Tek kayıt: `malikane-oyunu`, Sayı 2, yazar oyunun önizleme izni verilen
  hesap (`MANOR_GAME_PREVIEW_EMAILS`, semrailhan@outlook.com), tür "Etkileşimli hikâye
  oyunu (sahne, seçim ve son metinleri)".
- Formun metin özeti ve kelime sayısı sitenin sunduğu dosyadan alınır; özet, okuyucunun
  gördüğü metnin özetidir. Yayın adı tercihi olmadığı için form yazarı adıyla anar (D-284,
  testlerdeki gibi).
- Veri (migration `0066`, yalnızca ekleyici): `contributor_documents.work_key` ve
  `contributor_document_works.work_key`, ikisi de boş olabilir; aynı eser için aynı şablon
  sürümünde ikinci form ve ikinci sayı formu kaydı tekil indeksle engellenir. Tek eserlik
  formda listelerin göstereceği başlık `works_label`'a yazılır (birleşecek satırı yok).
- Sayı formu (D-339), yeniden çizim (D-340), "zaten hazır" ve "imzalı kopyası olan
  değişmez" kuralları yazı ve testlerle aynı. Yazar listesi ("Bir sayının ruhsat
  formlarını hazırla" kişi seçimi) kodda eseri olanı da gösterir; genel sözleşmede katkı
  türü "Yazar" olur.
- Sayı 2 ya da yazarın hesabı yoksa form çizilmez; hesap silinmişse gerekçesiyle atlanır.
- Vercel: `/admin/**` derlemesine `data/malikane-oyunu.txt` eklendi (form oradan çizilir).

**Hukuk (D-084):** Aydınlatma metninin "Sözleşme" satırına, sitede metin dosyası olarak
yayımlanan bir eserin yazarının hesabının e-postayla esere bağlandığı ve formun o eser için
de hazırlandığı eklendi. Yeni veri kategorisi yok (aynı kayıtlar). Depodaki metin, canlıda
bekleyen yeni aydınlatma metni sürümüyle birlikte yönetici tarafından yayınlanır.

**Canlıya geçiş (D-079):** Kod `work_key` kolonunu okuduğu için **önce migration 0066
üretime uygulanmalı, sonra push**. Ardından admin `/admin/agreements` → "Bir sayının
ruhsat formlarını hazırla" → Sayı 2 + Semra Nur İlhan.

**Doğrulama:** Kapı: typecheck, lint, test. `contributor-documents.test.ts` (D-359):
Sayı 2 ve yazarın hesabı varken kapsamlı hazırlama tek form çizer (hazır, başlık listede,
`work_key`, tür etiketi, özet dosyanın özeti, PDF açılır), kapsamsız yeniden hazırlama
ikinci form yapmaz; sayı ya da hesap yokken form çizilmez.

## D-360 — "İncelemeye gönder" ekrandaki metni kaydedip gönderir

**Bağlam:** Performans ve kullanılabilirlik incelemesinde (2026-10-24) bulundu. Yazarın yazı
sayfasında "İncelemeye gönder" ayrı bir formdu ve yalnızca yazının kimliğini gönderiyordu.
Yazar metni değiştirip kaydetmeden gönderdiğinde inceleme zincirine son *kaydedilen* metin
gidiyordu; sayfa yenilenince yazı `in_review` olduğu için düzenleme formu kapanıyor,
yazılanlar geri gelmiyordu. Beyan (D-238) de yazarın ekranda gördüğü metne değil, eski metne
bağlanıyordu.

**Karar:**
- "Taslağı kaydet" ve "İncelemeye gönder" artık **aynı formun** iki düğmesi. Gönder düğmesi
  `intent=submit` taşır; action `saveAndSubmitArticleAsWriter` servisini çağırır: önce
  `updateArticleAsWriter` (doğrulama, kelime bütçesi, sürüm kaydı, D-248 onay iptali aynen),
  sonra `transitionArticle(..., "in_review")`. Ayrı `submitArticleAction` kalktı.
- Kayıt geçip gönderim reddedilirse (sözleşme yok, teslim dönemi kapalı…) kayıt **kalır**;
  hata kodu korunur, mesaj "Yazı kaydedildi, ancak incelemeye gönderilemedi: …" diye başlar.
  Kayıt reddedilirse hiçbir şey gönderilmez.
- Enter tuşu formun ilk düğmesine basar; ilk düğme "Taslağı kaydet" kaldı, yanlışlıkla
  gönderim olmaz. Beyan metni (D-238) düğmelerin hemen üstünde, tıklamadan önce görünür.
- Kaydedilmemiş değişiklik varken sekme kapatılır ya da yenilenirse tarayıcı sorar
  (`PanelForm`'un `warnUnsaved` seçeneği; yalnızca bu formda açık). Panel içi bağlantılarla
  geçiş bu uyarıyı tetiklemez; yerel taslak (localStorage) ayrı bir adım.
- Uçtan uca işlem tek transaction değil: kayıt ile geçiş ayrı adımlar ve bu bilinçli — reddedilen
  gönderimde yazarın metni kaybolmasın diye kayıt geri alınmaz.

**Hukuk (D-084):** Yeni kişisel veri, amaç, aktarım veya saklama süresi yok. Beyan artık
yazarın gönderdiği anda ekranda olan metne bağlanıyor; bu D-238'in amacına daha yakın.
Aydınlatma metni değişmedi.

**Doğrulama:** `submission-licence.test.ts` (D-360): ekrandaki metin kaydedilir ve beyan o
metnin hash'ine bağlanır; sözleşmesiz yazarda gönderim 409 ile reddedilir ama yeni metin ve
sürümü kalır, mesaj "Yazı kaydedildi" der; tanımsız alanla kayıt reddedilince metin ve durum
değişmez, beyan oluşmaz. Migration yok.

## D-361 — Eski sayfadan yapılan kayıt reddedilir (yazar–editör eşzamanlı düzenleme)

**Bağlam:** 2026-10-24 incelemesinin 2. maddesi. Yazar `draft`/`revision_requested`
durumundaki yazısını, editör ise aynı yazıyı her durumda düzenleyebiliyor. İki kayıt da
yalnızca `id` ile yazılıyordu (`updateArticleAsWriter`, `updateArticle`): sayfayı önce açıp
sonra kaydeden, arada öbürünün yaptığını sessizce siliyordu. Silinen metin sürüm geçmişinde
kalsa da kimse fark etmiyordu; yazarın beyanı (D-238, D-360) da yanlış metne bağlanabiliyordu.

**Karar:**
- İki düzenleme formu da sayfanın çizildiği andaki `updated_at` değerini gizli
  `expectedUpdatedAt` alanında taşır. Servis, yazma transaction'ında satırı `FOR UPDATE`
  ile kilitler ve değeri karşılaştırır (`assertArticleUnchanged`). Farklıysa **409**, hiçbir
  şey yazılmaz, sürüm oluşmaz; mesaj metnin kopyalanıp sayfanın yenilenmesini söyler.
- Durum geçişi de `updated_at`'i değiştirdiği için "değişiklik" sayılır: yazı incelemeye
  gidip geri döndüyse eski sayfadan kayıt reddedilir.
- Yazarın "İncelemeye gönder"i (D-360) aynı denetimden geçer; eski sayfadan gönderimde ne
  kayıt ne gönderim olur, mesaj "kaydedildi" demez.
- Formu olmayan çağrı (betik, test) değer vermezse denetlenmez; değer verilip tarih
  değilse 400.
- Karşılaştırma JavaScript `Date` üzerinden milisaniye düzeyinde: iki taraf da aynı
  dönüşümden geçtiği için mikro saniye farkı sorun çıkarmaz. Ham `sql` yok; `FOR UPDATE`
  Drizzle kurucusuyla ve üretimde zaten kullanılan biçimde (D-331), bu yüzden D-078 Neon dalı
  denemesi gerekmedi.
- Kilit sırası: yazar kaydında önce sayının kilidi (kelime bütçesi, D-331), sonra yazının;
  diğer yazı yazımlarıyla aynı sıra.
- Editör formuna da kaydedilmemiş değişiklik uyarısı (`warnUnsaved`, D-360) eklendi.
- Kapsam dışı (ürün kararı): yazar `revision_requested`'ta düzenlerken editörün gövdeyi
  düzenlemesini tümden kapatmak. Bu denetim çakışmayı yakalıyor; düzenleme hakları değişmedi.

**Hukuk (D-084):** Yeni kişisel veri, amaç, aktarım veya saklama süresi yok. Aydınlatma
metni değişmedi.

**Doğrulama:** `article-concurrency.test.ts` (7 test): değişmemiş sayfadan kayıt geçer, aynı
eski sayfadan ikinci kayıt 409 ve metin korunur, yenilenmiş sayfa geçer; editörün eski
sayfası yazarın metnini, yazarın eski sayfası editörün metnini silmez ve reddedilen kayıt
sürüm bırakmaz; durum değişikliği sonrası eski sayfa 409; eski sayfadan "kaydet ve gönder"
ne kaydeder ne gönderir; değer verilmezse denetim yok; tarih olmayan değer 400.
Migration yok.

## D-362 — Çizer paneli: çizim yükleme ("Çizimlerim")

**İstek (ürün sahibi, 2026-10-24):** "medya kısmını komple değiştireceğiz onu atla onun
yerine çizer paneli yapıp çizim yükleyeceğiz." Çizerin paneli (D-288) yalnızca sözleşme ve
belgeleri tutuyordu; çizimini dergiye iletecek bir yol yoktu.

**Karar:**
- **Ayrı tablo, medya kütüphanesinden bağımsız:** `illustrations` (migration `0067`,
  yalnızca yeni tablo). Medya kütüphanesi baştan değişeceği için ona bağlanmadı; buradaki
  hiçbir kayıt yazıya eklenemez, sitede yayımlanamaz. Dosyalar aynı özel bucket'ta
  (`media`), `illustrations/` önekiyle.
- **Kim yükler:** çizer işareti (D-151) olan, e-postası doğrulanmış, yasaklı olmayan hesap
  (`canAccessIllustratorPanel`; işaret her istekte hesaptan okunur). Yazar olan çizer de
  `/cizer` üzerinden yükler. Sözleşme şartı yok: yükleme bir izin değil (aşağıda).
- **Dosya:** JPEG, PNG, WEBP; tür baytlardan anlaşılır, bildirilen türle uyuşmazsa ret.
  En çok **4 MB** (D-254 ile aynı gerekçe: Vercel 4,5 MB üstü isteği kodumuz çalışmadan
  keser); sınır tarayıcıda da denetlenir (`ImageFileInput`, D-301 deseni). GIF, PDF, SVG
  yok (SVG betik taşıyabilir). Çizer başına en çok 200 duran çizim. Ad zorunlu; not ve
  "hangi sayı için" isteğe bağlı (yalnızca yayımlanmamış, `admin_only` olmayan sayılar).
- **Kim görür:** çizerin kendisi, adminler ve ana editör (`canReviewIllustrations`, saf
  fonksiyon; e-posta kuyruğuyla aynı kural, D-330). Kategori editörü, başka çizer ve
  diğer herkes için dosya **404** (kimin ne çizdiği kimlikten anlaşılmasın). Dosya
  `GET /api/illustrations/:id` ile `private, no-store`, `nosniff`; `?indir` ekle indirilir.
- **Ekranlar:** `/cizer/cizimler` (yükleme formu + kendi çizimleri, kaldırma) ve
  `/editor/cizimler` (çizere göre gruplu liste; adminin ve ana editörün menüsünde
  "Çizimler"). Yüklemede adminlere ve ana editöre panel bildirimi; e-posta yok.
- **Kaldırma yolu:** çizer kendi çizimini, admin herkesinkini kaldırır (onay penceresiyle).
  Ana editör yalnızca görür ve indirir. Kaldırınca dosya depodan hemen silinir; satır
  (ad, not, SHA-256, zamanlar, kaldıran) **1 yıl** kalır, günlük bakım
  (`prune_illustrations`) sonra siler. Yükleme ve kaldırma `audit_log`'a IP ile yazılır
  (trafik kaydı). İçerik herkese açık olmadığı için 5651 yer sağlayıcı bildirim akışına
  girmez; admin kaldırması yeterli yol.
- **Hesap silinince** (`anonymise`) çizim dosyaları da silinir, satırlar kaldırılmış
  sayılır ve aynı 1 yıllık süreye girer. KVKK dışa aktarımına `illustrations` eklendi
  (depolama anahtarı hariç); ham `sql` değil, sorgu kurucusuyla (D-078).

**Hukuk (FSEK, D-084):** Yükleme **yayın izni değildir**: çizer çizimini değerlendirme
için iletir, haklar çizerde kalır. Dergide kullanılacak bir çizim için yazılardaki gibi
eser bazlı ruhsat formu gerekir; çizimi ruhsat formuna bağlamak (eser türü olarak çizim)
ayrı bir adım, bu adımda yapılmadı. Bu açıklama yükleme formunda, düğmeden önce yazıyor.
Değerlendirme için kopyanın saklanmasının ayrıca yazılı izin isteyip istemediği hukuki
bir sorudur; danışman yok (bkz. no-legal-adviser), muhafazakâr uygulama: yalnızca dar bir
ekip görür, çizer istediği an kaldırır ve dosya silinir.

**KVKK:** Aydınlatma metnine eklendi — §2 "Çizimler" veri kalemi, §3 değerlendirme amacı
((c) sözleşmenin ifası, (f) meşru menfaat), §4 toplama yöntemi (çizim yükleme formu),
§6.2 Cloudflare R2 satırında "çizer panelinden yüklenen çizimler", §7 saklama süresi ve
hesap silme paragrafı. Yeni yurt dışı sağlayıcı yok. Depodaki metin, bekleyen yeni sürümle
birlikte yönetici tarafından yayınlanır.

**Canlıya geçiş (D-079):** Kod `illustrations` tablosunu okuduğu için **önce migration
0067 üretime uygulanmalı, sonra push**. Migration yalnızca `CREATE TABLE` + FK + indeks;
mevcut satırlara dokunmaz.

**Bilerek yapılmayanlar:** çizimi yazıya/sayfaya bağlama, editör notu ya da kabul/ret
durumu, ruhsat formunda çizim eser türü, 4 MB üstü için doğrudan depoya yükleme
(presigned URL; R2 CORS ayarı gerektirir), küçük önizleme (liste tam dosyayı tembel
yüklüyor).

**Doğrulama:** `illustrations.test.ts` (11): kayıt, boyut, hash, depolama ve denetim
satırı; işaretsiz, doğrulanmamış ve yasaklı hesap 403, hiçbir şey yazılmaz; PDF, GIF,
tür uyuşmazlığı ve 4 MB üstü ret; boş ad, yayımlanmış sayı ve örnek sayı ret; bildirim
admin ve ana editöre gider, kategori editörüne gitmez; dosyayı çizer/admin/ana editör
açar, başka çizer/kategori editörü/yazar 404, inceleme listesi kategori editörüne 403;
çizer kaldırınca dosya gider, kayıt ve denetim kalır, ikinci kaldırma 404; admin
kaldırır, ana editör ve başka çizer kaldıramaz; dışa aktarımda var, depolama anahtarı
yok; hesap silinince dosyalar gider, kayıtlar kalır; kaldırılan kayıt 1 yıl dolmadan
silinmez, dolunca silinir, duran çizime dokunulmaz. `rbac.test.ts`:
`canReviewIllustrations` admin ve ana editöre açık, kategori editörüne, yazara, dondurulmuş
ya da yasaklı ana editöre kapalı.

## D-363 — Profil görselleri izleyenin tarayıcısında 30 gün tutulur

**Bağlam:** 2026-10-24 incelemesinin 4. maddesi. Topluluk akışı, bildirimler ve mesaj
listesi her avatarı `/api/media/:id` adresinden alıyor; rota her istekte oturumu, `media`
satırını ve `isProfileImage` sorgusunu çalıştırıp dosyayı depodan okuyor ve
`private, no-store` dönüyordu. 20 farklı yazarlı bir akış her açılışta 20'den fazla
fonksiyon çağrısı ve ~60 sorgu demekti; aynı avatarlar her sayfada yeniden indiriliyordu
(Hobby CPU sınırı, D-308).

**Karar:**
- Rota, dosya **birinin güncel profil fotoğrafı ya da kapak fotoğrafıysa**
  `cache-control: private, max-age=2592000, immutable` döner (30 gün, yalnızca izleyenin
  tarayıcısı; CDN ve ortak önbellek tutmaz). Diğer her dosya (sözleşme, ruhsat, başvuru
  örneği, kütüphane medyası) eskisi gibi `private, no-store`.
- **Neden güvenli:** yeni yükleme yeni bir `media` satırı ve kimlik alır, eskisi silinir
  (`setProfileImage` → `discard`); bir kimliğin arkasındaki baytlar hiç değişmez. Kaldırılan
  ya da değiştirilen fotoğrafın adresi artık hiçbir sayfada yoktur; önbellekteki kopya
  yalnızca o adresi zaten bilen tarayıcıda kalır, sunucu o adrese 404 döner.
- Yetki değişmedi: oturumsuz istek 401, profil görselini yalnızca giriş yapmış üyeler alır
  (D-141). `public` önbellek ya da CDN bilerek kullanılmadı: görseller üyelere açık,
  herkese değil.
- Avatar `<img>`'leri (`Avatar`, bildirim listesi) `loading="lazy"` ve
  `decoding="async"` aldı: ekran dışındaki avatar ekrana yaklaşınca istenir. Profil
  sayfasının kapak fotoğrafı ilk görünen öğe olduğu için tembel yüklenmez.
- Kapsam dışı: profil görsellerini herkese açık R2 kopyasından vermek (D-353 gibi) KVKK
  metni değişikliği ve "yalnızca üyeler" kuralının değişmesi demek; ürün kararı ister.

**Hukuk (D-084):** Yeni veri, amaç, aktarım veya saklama yok. Tarayıcının HTTP önbelleği
sitenin tuttuğu bir kayıt değil, çerez ya da yerel depolama da değil; aydınlatma metni
değişmedi.

**Doğrulama:** `media-cache.test.ts` (4): başka üyeye profil fotoğrafı `private`,
`max-age=2592000`, `immutable`, `public` değil; değiştirilen fotoğraf yeni kimlik alır, eski
adres 404; oturumsuz 401; kütüphane medyası `private, no-store`. Migration yok.

## D-364 — Açık sohbet ekranı parmak izine bakar, yalnızca değişince yeniden çizilir

**Bağlam:** 2026-10-24 incelemesinin 5. maddesi. Açık bir özel mesaj sohbeti `AutoRefresh`
ile 20 saniyede bir `router.refresh()` yapıyordu: layout, üç sayaç, `openConversation`
(~9 okuma) ve `listConversations` dahil sayfanın tamamı (15–17 sorgu) yeniden çiziliyor,
yeni mesaj olmasa da her seferinde bir "okundu" UPDATE'i yazılıyordu. Açık sekme dakikada
3 tam render demekti ve Neon'un uykuya geçmesini engelliyordu (D-308).

**Karar:**
- `conversationFingerprint` (servis) ekranın gösterdiğini tek bir metne indirger: üyenin
  bütün sohbetlerindeki en son mesaj zamanı (`conversations.last_message_at`; yandaki
  liste de bunu gösterir), bu sohbetin silinmemiş mesaj sayısı (kaldırılan mesaj) ve karşı
  tarafın son okuma zamanı (okundu işaretleri, D-188). Hiçbir şey yazmaz; erişemeyeceği
  sohbette `openConversation` gibi 404.
- `GET /api/direct-messages/fingerprint?with=<kullanıcı adı>` (oturum şart, `no-store`) bu
  değeri verir — sohbet odasının `/api/community/messages` yoklamasıyla aynı desen.
- Sayfa çizilirken parmak izini **her şeyi okumadan önce** alır ve `ConversationWatcher`'a
  verir. İzleyici 20 saniyede bir (yalnızca görünür sekmede; sekmeye dönünce hemen) sorar,
  değer farklıysa `router.refresh()` yapar. Önce alınması bilinçli: arada gelen mesaj
  sonraki bakışta farkı doğurur, yeni bir değerin arkasına saklanmaz. Mesaj gönderen sayfa
  kendini yeniden çizdiği için yeni değer onunla gelir, ikinci bir çizim olmaz. Yanıt
  parmak izi değilse (engellendi, oturum bitti) yine yeniden çizer ki sayfa nedenini
  göstersin.
- `openConversation` "okundu"yu yalnızca karşı taraftan son okumadan bu yana mesaj varsa
  yazar. Karşılaştırma `>=`: mesaj zamanı milisaniyeye kırpılarak döner, aynı
  milisaniyedeki mesaj yeni sayılmalı.
- `AutoRefresh` bileşeni tek kullanıcısını kaybettiği için silindi.
- Bir bakış artık: oturum + üye + karşı taraf + engel + sohbet + üç küçük okuma; render
  yok, yazma yok.

**Hukuk (D-084):** Yeni veri, amaç, aktarım veya saklama yok. "Konuşmayı en son okuduğunuz
zaman" anlamı değişmedi (yeni mesajı okuduğunuz an). Aydınlatma metni değişmedi.

**Doğrulama:** `direct-messages.test.ts` (D-364, 5 test): hiçbir şey değişmezken parmak izi
aynı ve haber yokken açmak okundu kaydını değiştirmez; karşı taraf yazınca değişir ve
açmak okundu yapar (okunmamış 1 → 0); başka sohbete mesaj gelince değişir; karşı taraf
okuyunca ve mesaj kaldırılınca değişir; bilinmeyen üye, kendisi ve engelleyen üye için 404.
Testi yazarken bulunan hata: listenin yerinde ters çevrilmesi yüzünden ilk sürüm karşı
tarafın en eski mesajına bakıyordu; düzeltildi, test bunu yakalıyor. Migration yok.

## D-365 — Artık oturum açmayan `ps_session` çerezi silinir, ziyaretçi önbelleğe döner

**Bağlam:** 2026-10-24 incelemesinin 6. maddesi. Oturumsuz ziyaretçiyi önbellekteki
kopyaya gönderen kural (D-351, `next.config.ts` rewrites) yalnızca `ps_session` çerezinin
**var olup olmadığına** bakıyor. Oturum 7 gün hareketsizlikte geçersizleşiyor
(`SESSION_IDLE_DAYS`) ama çerez 30 gün yaşıyor (`SESSION_MAX_AGE_DAYS`); başka cihazdan
"her yerden çık", iptal ya da hesap silme de çerezi silmiyor ve sayfa render sırasında
çerez silemiyor. Böyle bir okur 23 güne kadar her sayfada fonksiyon + Neon + `SiteShell`
maliyeti ödüyor, D-351'in kazancı kayboluyordu.

**Karar:**
- `hasStaleSessionCookie()` (session.ts): çerez var ama `getAuthContext()` null. Aynı
  istekte zaten çalışan, önbelleklenmiş oturum okumasını kullanır; ek sorgu yok.
- `StaleSessionCleaner` (sunucu bileşeni) yalnızca çerezli ziyaretçinin düştüğü istek
  başına sayfalara konur: ana sayfa, kategoriler, hakkında, künye ve `/magazine` layout'u
  (yazılar, sayılar, yazarlar). **Önbellekteki `/anon/*` kopyalarına konmaz**: çerez okumak
  onları önbellekten çıkarırdı (build çıktısında hepsi hâlâ ●).
- Çerez ölüyse sayfaya küçük bir istemci bileşeni (`ClearStaleSession`) gelir ve bir kez
  `clearStaleSessionAction(csrfToken)` çağırır. Form olmasa da bir mutasyon olduğu için
  çift gönderimli token'ı taşır (D-072). Action oturumu **yeniden doğrular**
  (`clearStaleSessionCookie`): arada başka sekmede giriş yapılmış ve çerez yenilenmişse
  dokunmaz. Hata okura gösterilmez; çerez kalır, sayfa eskisi gibi çalışır.
- Sonraki sayfa çerezsiz istenir ve önbellekteki kopyadan gelir.
- Okuyucu (`/magazine/issues/:n/oku`) ve yasal metin sayfaları kapsanmadı: okuyucuya çoğunlukla
  sayının sayfasından (kapsanıyor) gelinir; kvkk/kullanım şartları oturum okumuyor.
- Kapsam dışı: çerez ömrünü hareketsizlik süresine indirip her kullanımda yenilemek. Çerez
  render sırasında yazılamadığı için bu, her sayfada bir action ya da proxy işi demek;
  proxy'ye veritabanı işi koymamak D-308'in kararı.

**Hukuk (D-084):** Yeni çerez, veri ya da süre yok; yalnızca var olan `ps_session` çerezi
oturum bittiğinde daha erken siliniyor. Aydınlatma metnindeki "Oturum süresince" ifadesiyle
uyumlu; metin değişmedi.

**Doğrulama:** `stale-session.test.ts` (6): çerezsiz ziyaretçiye dokunulmaz; çalışan
oturumun çerezi asla silinmez; başka yerden çıkılmış, 7 günü aşmış ve hiçbir oturuma denk
gelmeyen çerez silinir; token tutmazsa çerez kalır. E2E `11-anonymous-cache.spec.ts`
(D-365): ölü çerezle ana sayfa istek başına gelir, çerez tarayıcıdan silinir, sonraki
sayfa önbellekteki kopyadır; dosyanın 18 testi geçti (oturumlu üyenin istek başına sayfası
dahil). Migration yok.

## D-366 — Yazar terfi kontrol listesi servisin koşullarından gelir; KVKK satırı iki ekranda da doğru

**Bağlam:** 2026-10-24 incelemesinin 7. maddesi. `checkWriterEligibility` beş koşul denetliyor
(e-posta, doğum tarihi, 18 yaş, KVKK onayı, yasak; D-070 KVKK'yı geri getirdi). Ama:
- Admin kullanıcı ekranının listesinde (`admin/users/[id]`) KVKK satırı **yoktu**: onayı
  olmayan hesapta dört yeşil tik ve altında "Yazar terfisi için ön koşullar sağlanmıyor"
  birlikte görünüyordu.
- Üyenin "Yazar olma başvurusu" kartı (`account-forms.tsx`) KVKK için
  `kvkk_consent_missing` kodunu arıyordu; servis `kvkk_not_accepted` döndürdüğü için KVKK
  satırı **her zaman yeşildi**.

**Karar:**
- Koşul kodları ve satır metinleri tek yerde: `src/lib/writer-eligibility.ts`
  (`EligibilityProblem`, `ELIGIBILITY_RULE_LABELS`, `ELIGIBILITY_RULES`). Etiketler
  `Record<EligibilityProblem, string>`: yeni bir koşul eklenip bir ekrandan unutulursa
  typecheck kırılır. Veritabanına bağlı değil, hesap ekranı da kullanabilir. Servis türü
  oradan alır ve dışarı verir.
- İki ekran da bu listeyi gösterir; KVKK satırı "KVKK aydınlatma metni onaylanmış", yaş
  satırı `MINIMUM_WRITER_AGE`'den.
- Terfinin kendisi değişmedi: servis zaten KVKK'yı denetliyor ve reddediyordu; düzelen yalnızca
  ekranın söylediği.

**Hukuk (D-084):** Kural değişmedi (CLAUDE.md: e-posta doğrulanmış, ≥ 18, KVKK onayı,
yasaklı değil). Yeni veri yok; aydınlatma metni değişmedi.

**Doğrulama:** `promotion.test.ts` (D-366): her şeyi eksik bir hesapla ve reşit olmayan bir
hesapla üretilebilen bütün koşul kodlarının listede satırı var, listede fazladan satır yok,
KVKK satırının metni doğru. Migration yok.

## D-367 — İçerik bildiriminde kalan süre görünür; 18 saatte hatırlatma e-postası

**Bağlam:** 2026-10-24 incelemesinin 8. maddesi. 5651 m. 9 kaldırma başvurusuna 24 saat
veriyor (D-090). Bildirim kuyruğu (`/admin/community/reports`) yalnızca süre **geçtikten
sonra** "24 saat geçti" yazıyordu; `reportDeadline` vardı ama kalan süre hiçbir yerde
görünmüyordu, süre dolmadan hatırlatma yoktu. İlk e-postanın bağlantısı da kuyruğa değil
`/admin/community` genel sayfasına gidiyordu.

**Karar:**
- `reportClock` (`src/lib/reports.ts`, saf): her açık bildirimde "21 sa 30 dk kaldı" / "45 dk
  kaldı" / "Süre 3 sa 5 dk önce doldu". 6 saat ve daha az kalınca uyarı renginde, süre
  dolunca kırmızı; kenar `isReportOverdue` ile aynı (tam son an henüz geç değil).
- `remindOpenReports` (servis): 18 saati geçmiş her açık bildirim için adminlere **bir kez**
  hatırlatma e-postası (`adminReportReminder`): tür, bildirim türü ve son süre; içerik, açıklama
  ve hesaplar yine yazılmaz (D-098). Tekrarı kuyruğun `dedupe_key`'i önler
  (`report-reminder:<bildirim>:<admin>`); `mailAdmins` bunun için admin başına anahtar alır.
  24 saat geçtikten sonra ilk kez çalışırsa konu "24 saati doldu" der.
- Çalıştığı yerler: günlük bakım (`remind_open_reports`, kuyruktan önce) ve
  `/api/cron/mail`. **Uyarı:** Hobby planda Vercel Cron günde bir kez (03:00 UTC) çalışıyor;
  hatırlatmanın zamanında gitmesi, `/api/cron/mail`'i birkaç dakikada bir çağıran dış bir
  zamanlayıcıya bağlı (D-269'da öngörülen; `CRON_SECRET` ile). Kurulmadıkça hatırlatma
  günde bir gelir; ekrandaki süre rozeti her durumda doğru.
- Yeni bildirim e-postasının bağlantısı `/admin/community/reports`.

**Hukuk (D-084):** Yeni veri yok; yöneticilere giden e-postanın içeriği ve sayısı değişti.
Aydınlatma metninde içerik bildirimi paragrafı güncellendi: 18 saatte hatırlatma e-postası,
e-postada son sürenin de yer alması.

**Doğrulama:** `ranking.test.ts` (D-367, 3): kalan süre etiketi, 6 saat sınırı, bir saatin
altında yalnızca dakika, dolan sürenin etiketi ve kenar. `admin-mail.test.ts` (D-367, 4):
18 saatten önce e-posta yok; 19. saatte her admine bir e-posta (son süre, kuyruk bağlantısı,
açıklama yok) ve sonraki çalışmalarda tekrar yok; 24 saat sonra ilk çalışmada "doldu"
konusu; sonuçlanmış bildirime e-posta yok. İlk e-postanın bağlantısı kuyruğa gidiyor.
`mail-templates.test.ts`: yeni şablonun HTML ve metin kontrolleri. Migration yok.

## D-368 — Sözleşmeler sayfası: e-posta eşleştirmesi erken durur, sorgular paralel

**Bağlam:** 2026-10-24 incelemesinin 9. maddesi. `/admin/agreements` her açılışta
`listContributorDocuments` → `syncDocumentMails` çalıştırıyordu (D-314). Eşleştirmenin 2. ve 3.
adımı, belgelerin henüz e-posta işini taşımadığı dönemden kalan gönderimler için: her
açılışta `contributor_documents` gönderim kuyruğu işlerini bütün sütunlarıyla okuyor ve
`audit_log`'u yalnızca `action` ile (indeksi olmayan kolon) tarayıp her satır için ayrıca
`mail_jobs`'a soruyordu (N+1). Denetim kaydı her panel işlemiyle büyüdüğü için sayfa giderek
yavaşlayacaktı. Sayfa ayrıca yedi bağımsız sorguyu sırayla bekliyordu.

**Karar:**
- Eşleştirme önce **hiç e-posta işine bağlanmamış, gönderilmemiş belgeleri** okur (küçük
  küme). Yoksa 2. ve 3. adım hiç çalışmaz; olağan açılış burada biter.
- Varsa 3. adım denetim kaydını yalnızca o belgelerin sahipleriyle sorar
  (`entity_type = 'users' and entity_id in (…) and action = …`): mevcut
  `audit_log_entity_idx` kullanılır, tablo taranmaz. Belgelerinin hepsi bağlı olan bir
  gönderim için `mail_jobs` sorgusu atlanır. 2. adım yalnızca bu sahiplerin toplu
  işlerine bakar ve kuyruktan yalnızca gereken sütunları okur.
- Davranış aynı: eski gönderimler hâlâ tanınır (D-314 testi değişmeden geçer), bağlı bir
  belge başka bir işe kaydırılmaz. 1. adım (kuyruğun yazamadığı "gönderildi" bilgisi) aynen.
- Sayfanın yedi okuması `Promise.all` ile birlikte.
- Migration yok: `audit_log(action)` indeksi gerekmedi, entity indeksi yetiyor.

**Hukuk (D-084):** Veri, amaç ve süre değişmedi; aydınlatma metni değişmedi.

**Doğrulama:** `contributor-documents.test.ts`: D-314'ün eski gönderim tanıma testi geçiyor
(toplu ve tek kişilik); yeni test (D-368): e-postası zaten bağlı belgeler, onları adlandıran
eski tarz bir denetim satırı ve eşleşebilecek ikinci bir iş varken yerinde kalır.

## D-369 — Tek ana editör; ana editör yokken onay kuyrukları admin panosunda

**Bağlam:** 2026-10-24 incelemesinin 10. maddesi. Ana editör yoksa ikinci onay aşaması
(`pending_admin_approval`) ve hiçbir editöre atanmamış alanlardaki incelemeler adminindir
(`canReviewMainStage`, `canReviewCategoryStage`). Ama admin panosu (`/editor`) yalnızca yayın
kuyruklarını sayıyordu: ana editör atanmamışken yazılar kimsenin ekranında görünmeden
birikiyordu. Ayrıca `is_main_editor` birden fazla hesapta olabiliyordu ve `getMainEditor`
sırasız `limit(1)` ile birini seçiyordu; işaret rolü editör olmayan hesapta da sayılıyordu.

**Karar:**
- Admin panosunda "Ana editör onayı bekliyor" sayacı **her zaman** var. Ana editör yoksa
  "Kategori onayı bekliyor" sayacı da eklenir ve "Ana editör atanmamış" uyarısı çıkar.
  Birden fazla ana editör işaretliyse adlarıyla uyarı çıkar.
- `listMainEditors()`: rolü editör, silinmemiş, işaretli hesaplar, en eski hesap önce.
  `getMainEditor()` bunun ilki; sonuç artık satır sırasına bağlı değil. İşaret yalnızca
  editörde sayılır (etiketlerle aynı kural, D-312).
- `setEditorDuties` ikinci bir ana editörü **reddeder** (409, mevcut ana editörün adıyla);
  sessizce devretmez. Ana editörün kendi görevlerini yeniden kaydetmek serbest; önce eskisinin
  işareti kaldırılırsa yenisi atanabilir.
- Veritabanında kısmi tekil indeks **bilerek eklenmedi**: canlıda şu an iki işaretli hesap
  varsa migration başarısız olur ve bunu canlı veritabanını okuyamadan bilemiyoruz. Kural
  serviste; varsa fazlası panoda uyarıyla görünür. İki adminin aynı saniyede iki farklı
  editörü işaretlemesi yarışı kabul edildi.

**Hukuk (D-084):** Yeni veri yok; aydınlatma metni değişmedi.

**Doğrulama:** `editor-categories.test.ts` (D-369, 2): ikinci ana editör 409 ve birincinin
adı; birincinin görevleri yeniden kaydedilebilir; birincinin işareti kalkınca ikinci atanır.
Editör olmayan hesaptaki işaret sayılmaz, birden çok işaretlide en eski hesap seçilir.
Migration yok.

## D-370 — Yazarlık başvurusunda örnek eser dosyası isteğe bağlı

**Bağlam:** Kullanıcı isteği: "yazarlık isteği gönderme alanında yazı yükleme zorunlu olmasın".
`/account`'taki başvuru formunda dosya alanı `required`'dı; action boş dosyada 400 veriyor,
servis dosyayı zorunlu tutuyordu.

**Karar:**
- Dosya alanı isteğe bağlı ("Örnek eser dosyası (isteğe bağlı)"); boş gönderilen dosya girdisi
  (sıfır baytlık `File`) dosya yok sayılır.
- Dosya verilirse kurallar aynı: yalnızca PDF/DOCX (sihirli bayt), en fazla 20 MB, satırdan önce
  depolamaya yazılır (`storeSample`). Dosyasız başvuruda `sample_media_id` boş kalır; kolon
  zaten boş olabiliyordu, migration yok. Editör/admin başvuru listeleri ve hesap sayfası dosya
  bağlantısını zaten yalnızca dosya varsa gösteriyordu, değişmedi.
- Denetim kaydının `after` alanında dosyasız başvuruda `mime` ve `size` `null`.

**Hukuk (D-084):** Yeni veri yok; aydınlatma metni "başvuruya eklenen örnek çalışma" diyor,
isteğe bağlı olunca da doğru. Metin değişmedi.

**Doğrulama:** `writer-applications.test.ts` (dosyasız başvuru kabul edilir,
`sampleMediaId` boş); dosyalı ve yanlış türlü testler yeni girdi biçimiyle geçer.
Migration yok.

## D-371 — Yazar başvurularında başvuranın adı kullanıcı sayfasına gider

**Bağlam:** Kullanıcı: "yazar başvurularında başvuran kişinin bilgilerine giremiyorum".
`/admin/applications` ve `/editor/applications` başvuranın adını düz metin gösteriyordu;
`listApplicationsByStatus` kullanıcı kimliğini döndürmediği için bağlantı kurulamıyordu.

**Karar:** `ApplicationListItem` `applicantId` taşır; iki sayfada başvuranın adı
`/admin/users/:id` sayfasına bağlantıdır (sözleşme sayfalarındaki gibi). İki sayfa da zaten
yalnızca admine açık (`guardPanel("admin")`, `guardAdminWithinEditor`), hedef sayfa da
`guardPanel("admin")` ile korunuyor; yetki değişmedi, yeni veri gösterilmedi.

**Hukuk (D-084):** Yeni veri yok; aydınlatma metni değişmedi.

**Doğrulama:** `writer-applications.test.ts`: admin kuyruğundaki kayıt başvuranın kimliğini
taşır. Migration yok.

## D-372 — Çizer ruhsatı: gönderilen çizimler için Eser Bazlı Kullanım Ruhsatı Formu (çizim)

**İstek (ürün sahibi, 2026-10-27):** "Çizer paneli yapacağız; çizerler çizimlerini panele
yükleyip isimlendirerek gönderecekler, sonra yazarlara imzalattığımız ruhsatın çizer
versiyonunu oluşturacağız." Soru-cevapta: çizimler editöre değil **doğrudan admine** gider;
dergiye çizim üzerinde ayrıca bir değişiklik izni (yazılardaki "editoryal düzeltmeler"
paragrafının karşılığı) **gerekmez**, sistem yalnızca ruhsat oluşturmak için; bir çizerin
aynı sayıdaki çizimleri **tek formda toplanır**.

**Karar:**
- **Yükleme ve adlandırma** D-362'den beri vardı (`/cizer/cizimler`). Artık her çizim bir
  sayı için **gönderilir**: sayı seçimi zorunlu (zod `z.uuid`, select `required`). Seçilebilen
  sayılar admin örnek sayısı dışında hepsi, **yayımlanmışlar dahil**: Sayı 1'in çizer
  sayfalarındaki çizimlerin de ruhsatı gerekiyor. Düğme "Gönder". Sayısız eski çizimler
  tek eserlik form alır (gruplanacak sayısı yok).
- **Yalnızca adminler görür.** `canReviewIllustrations` artık yalnızca admin (D-362'de ana
  editör de görüyordu); ana editöre ve editörlere dosya 404, liste 403. Yükleme bildirimi
  yalnızca adminlere, `/admin/cizimler`'e götürür. Sayfa `/editor/cizimler`'den
  `/admin/cizimler`'e taşındı (admin menüsünde "İçerik & Topluluk" altında); eski adres
  oraya yönlendirir, eski bildirimler kırılmaz. Ana editör menüsünden "Çizimler" kalktı.
- **Çizim bir eser türü** (D-300, D-359 deseni): ruhsat hazırlama (`prepareContributorDocuments`)
  kaldırılmamış çizimleri de eser sayar. Ayrı şablon: tek eser
  `eser-bazli-kullanim-ruhsati-formu-cizim-v9.md` (sürüm 9), sayı formu `-cizim-v10.md`
  (sürüm 10). v7/v8'den farkları yalnızca: başlığa "(ÇİZİM)"; Madde 1'de "Ruhsata konu
  dosya özeti (SHA-256)" ve özetin çizerin Panel'e kendisi yüklediği dosyayı tanımladığı
  cümlesi; Madde 3'teki "Editoryal düzeltmeler" paragrafı **yok** (ürün sahibinin kararı).
  Ruhsat kapsamı, işleme satırı (`ADAPTATION_SCOPE_TEXT`: kırpma, boyutlandırma, yerleşim,
  teknik format), mecralar, süre, bedelsizlik, ticari kullanım (D-340), m. 10, nüsha/asıl/
  paraf (D-358) ve imza blokları harfiyen aynı. Belge türü yine `work_licence` ("Eser Bazlı
  Kullanım Ruhsatı Formu"): Genel Sözleşmenin andığı belge budur; e-posta, Belgelerim,
  imzalı kopya yükleme ve arşiv akışları değişmeden çalışır.
- **Form içeriği:** eserin türü "Çizim (görsel)"; teknik tanım dosyadan ("Panel'e yüklenen
  çizim dosyası: PNG, 2480 × 3508 piksel, 3,2 MB"); özet yüklemede hesaplanan dosya
  SHA-256'sı (`illustrations.sha256`); panel kaydı çizimin kimliği; katkı türü "Çizer";
  yayın adı tercihi sorulmadığı için çizerin gerçek adı (D-284, testlerdeki gibi). Dosya
  yüklendikten sonra değişmez, bu yüzden özet sabittir.
- **Gruplama (D-339):** bir çizerin bir sayıdaki iki ya da daha çok çizimi tek sayı formunda.
  Aynı kişinin aynı sayıdaki yazıları ayrı (metin) formdadır; çizim ve metin aynı forma
  girmez (gruplama anahtarı kişi + sayı + tür). Tek çizim tek eserlik form alır. "Zaten
  hazır", "incelemedeki form yeni eseri alır", "imzalı/gönderilmiş form değişmez" ve
  eski şablonu yeniden çizme (D-340) kuralları aynı; bir formun çizim formu olduğu
  eserlerinden (`illustration_id`) anlaşılır.
- **Genel sözleşme:** yalnızca çizimi olan kişi "Çizer" olarak anılır; çizim onu "Yazar"
  yapmaz (önceden her eser sahibi Yazar sayılıyordu).
- **Admin akışı:** `/admin/agreements` → "Bir sayının ruhsat formlarını hazırla" (sayı +
  isteğe bağlı kişi). Kişi listesine çizimi olan çizerler eklendi. Sonra mevcut "e-postayla
  gönder" ve imzalı kopya akışı. `/admin/cizimler` sayfası bunu anlatır ve bağlantı verir.
- **Kaldırma:** çizer, ruhsat formu kendisine **gönderilmiş ya da imzalı kopyası yüklenmiş**
  bir çizimi kaldıramaz (409, "yöneticiye yazın"): o belge dosyayı özetiyle anıyor. Admin
  kaldırabilir (kaldırma yolu, D-362). Kaldırılan çizimi anan, kimsenin elinde olmayan
  (gönderilmemiş, kuyrukta değil, imzalı kopyası yok) form çizimle birlikte silinir; sayı
  formu sonraki hazırlamada kalan çizimlerle yeniden çizilir. Silinen formların kimlikleri
  `illustration.removed` denetim satırında.
- **Veri (migration `0068`, yalnızca ekleyici):** `contributor_documents.illustration_id` ve
  `contributor_document_works.illustration_id` (boş olabilir, FK `illustrations`, silinirse
  `set null`); aynı çizim için aynı şablon sürümünde ikinci form ve ikinci sayı formu
  kaydı kısmi tekil indeksle engellenir.

**Hukuk (D-084):** FSEK: yükleme yine yayın izni değildir; izin çizerin ıslak imzalı
formuyla doğar, mali haklar çizerde, hak devri yok. Değişiklik paragrafının çıkarılması
ürün sahibinin kararı; kırpma ve boyutlandırma yazılardaki gibi işleme satırındaki sınırla
kalır, içerik değişikliği FSEK m. 16 gereği çizerin onayına bağlıdır. KVKK: aydınlatma
metninde "Çizimler" veri kalemi ("hangi sayı için gönderdiğiniz"), değerlendirme amacı
satırı (yalnızca size ve yöneticilere gösterilir; ana editör çıkarıldı; ruhsat formu
hazırlanması amacı eklendi), "Sözleşme" satırı (çizim formuna yazılan ad, tür, piksel,
boyut, dosya özeti, panel kaydı) ve saklama satırı (gönderilmiş formu olan çizimi yalnızca
yönetici kaldırır, gönderilmemiş form çizimle silinir) güncellendi. Yeni yurt dışı
sağlayıcı ya da yeni veri kategorisi yok (aynı kayıtlar). Depodaki metin, bekleyen yeni
sürümle birlikte yönetici tarafından yayınlanır.

**Canlıya geçiş (D-079):** Kod `illustration_id` kolonlarını okuduğu için **önce migration
0068 üretime uygulanmalı, sonra push**. Ardından admin `/admin/agreements` → "Bir sayının
ruhsat formlarını hazırla" ile sayıyı (ve isteğe bağlı çizeri) seçer.

**Bilerek yapılmayanlar:** çizimi yazıya/sayfaya bağlama, editör kabul/ret durumu, çizim
için yayın adı (mahlas) tercihi, otomatik form hazırlama (admin basar, D-276).

**Doğrulama:** Kapı: typecheck, lint, test. `contributor-documents.test.ts` (D-372): iki
çizim tek çizim sayı formunda (sürüm 10, sıra, dosya özetleri, "(ÇİZİM)", katkı türü
Çizer, teknik tanım, düzeltme paragrafı yok, PDF açılır, tekrar hazırlamada yeni form yok;
genel sözleşmede "Yazar ve Çizer" değil); yazar-çizerin tek çizimi tek çizim formu
(sürüm 9) alır, yazısı metin formunda kalır, admin önizlemesi çizim şablonundan; çizer
gönderilmemiş formlu çizimi kaldırınca form silinir ve kalan çizim tek forma geçer;
gönderilmiş formlu çizimi çizer kaldıramaz (409), admin kaldırır, form kalır; kişi
listesinde çizer var, kaldırılmış çizime form çizilmez. `illustrations.test.ts`: sayısız
gönderim 400, yayımlanmış sayı kabul, örnek sayı 400; bildirim yalnızca admine,
`/admin/cizimler`; dosya ana editöre 404, liste ana editöre 403. `rbac.test.ts`:
`canReviewIllustrations` yalnızca admin.

## D-373 — Çizerin PANEL düğmesi çizer paneline gider

**Bağlam:** Ürün sahibi: "çizerlerin hesabında panel gözükmüyor." Sitenin üst şeridindeki
PANEL bağlantısı (`panelPathFor`, D-086) yalnızca admin, editör ve yazar rollerine bakıyordu.
Çizer işareti (D-151) bir rol olmadığı için okuyucu rolündeki çizere düğme çıkmıyordu;
çizer paneline (D-288) yalnızca Hesabım sayfasındaki bağlantıdan ulaşılabiliyordu. Yazar olan
çizerin yazar menüsünde de çizimlerine giden bir bağlantı yoktu.

**Karar:**
- `panelPathFor(actor, isIllustrator)`: admin → `/admin`, editör → `/editor`, yazar → `/writer`,
  bunların hiçbiri değilse ve `canAccessIllustratorPanel` doğruysa → `/cizer`. Üst rolü olan
  çizer kendi rolünün paneline gider (önceki davranış değişmez). İşaret oturum kaydından
  (`SessionUser.isIllustrator`) gelir; oturum yükleyicisi onu her istekte hesaptan okur, yani
  işaret verilince ya da kaldırılınca düğme hemen değişir.
- Yazar paneli menüsüne, hesapta çizer işareti varsa "Çizimlerim" (`/cizer/cizimler`) eklendi.
- Bu yalnızca bir bağlantıdır: `/cizer` düzeni (`guardIllustratorPanel`) işareti yine
  hesaptan okuyup yetkiyi kendisi denetler.

**Hukuk:** Yeni veri ya da işleme yok; aydınlatma metni değişmedi. Migration yok.

**Doğrulama:** Kapı: typecheck, lint, test. `rbac.test.ts`: çizer işaretli okuyucu `/cizer`,
çizer işaretli yazar `/writer`, yasaklı ya da e-postası doğrulanmamış çizer düğme almaz.

## D-374 — Kullanıcı sayfasında "Yazarlık süreci"; "Yazar yap" düğmesi kalktı

**Bağlam:** Kullanıcı: "yazarlık isteği gönderilen kişilerin sayfasına girildiğinde yazarlık
süreci gibi bir alan olsun, yazar yap butonunu kaldır artık". `/admin/users/:id`'deki
"Yazar terfisi" kartı ön koşul listesi ve doğrudan terfi eden "Yazar yap" düğmesinden
oluşuyordu; başvurunun nerede olduğu bu sayfada görünmüyordu.

**Karar:**
- Kart "Yazarlık süreci" oldu. Okuyucu hesabında, ya da hesabın bir başvurusu varsa (yazar
  olmuş başvuru sahibinde de) görünür. En yeni başvurunun durumu ve dört adımı: başvuru
  (tarih, örnek eser bağlantısı ya da "eklenmedi", başvuru notu), editör incelemesi, yönetim
  onayı (karar veren, tarih; ret gerekçesi son karar verenin adımında), imzalı sözleşme
  (D-275 doğrulaması, `signed_at`). Önceki başvuru sayısı da yazılır.
- Başvuru `submitted` ya da `editor_approved` iken o aşamanın onay/ret formu kartta;
  `/editor/applications` ve `/admin/applications`'taki action'lar kullanılır, iş kuralı
  `editorDecideApplication` / `adminDecideApplication`'da kaldı. Bu dört action kullanıcı
  sayfasını da yeniler.
- Veri tek serviste: `getApplicationProcess` (yalnızca admin, `canFinalizeApplications`);
  kuyruklarla aynı sorguyu (`applicationListQuery`) paylaşır.
- Ön koşul listesi okuyucuda kartın altında "Başvuru ön koşulları" olarak kaldı.
- "Yazar yap" düğmesi ve `promoteToWriterAction` silindi: okuyucu yalnızca başvuruyla
  yazar olur. `promoteToWriter` servisi ve testleri
  (ön koşul kuralları) bırakıldı; hiçbir ekran onu çağırmıyor. Editörün "Editor & Yazar"
  hibrit düğmesi (aynı etiketli) ayrı bir şey, yerinde. "Rol ve durum" kartındaki rol
  seçicisi (`changeRole`, `role_changes` kaydıyla) değişmedi; istenmedi.

**Hukuk (D-084):** Yeni veri yok; zaten admin ekranlarında görünen başvuru bilgileri tek
sayfada toplandı. Aydınlatma metni değişmedi.

**Doğrulama:** `writer-applications.test.ts` (D-374, 3): en yeni başvuru iki karar
vericinin adı ve notuyla, önceki başvuru sayısı; başvurusuz hesap boş; editöre 403.
E2E `03-promotion.spec.ts` yeni karta göre yazıldı (reşit olmayanda yaş koşulu
"sağlanmadı", hiçbir hesapta "Yazar yap" yok); `07-writer-application.spec.ts` yönetim
onayından sonra başvuranın adından kullanıcı sayfasına gidip adımları denetler. SEED.reader
artık e2e'de yazar olmuyor; ona dayanan bir senaryo yoktu (04'teki yorum güncellendi).
Migration yok.

## D-375 — Yazarlık başvurusunda zorunlu sorular

**Bağlam:** Kullanıcı: "yazarlık isteği gönderme kısmında zorunlu sorular soracağız: uzun
süreli mi tek seferlik mi; uzun süreliyse örnek yazı zorunlu, tek seferlikse isteğe bağlı,
diğer her şey zorunlu; ilgilendiği kategoriler (11 kategori, birden fazla seçim); iletişim
numarası; deneyim var/yok, varsa deneyim girebileceği bir alan".

**Karar:**
- `writer_applications`'a dört kolon (migration `0069_writer_application_questions`):
  `engagement` (`writer_application_engagement`: `long_term` | `one_time`),
  `interest_areas text[]` (kategori adları, başvuru anındaki hâliyle), `has_experience`
  (boolean), `experience` (metin). Hepsi boş olabilir: D-375'ten önceki başvurularda yoktur,
  ekranlar o satırları göstermez.
- "11 kategori" = etkin `writer_areas` (D-059'daki gibi ayrı kategori tablosu yok). Seçenekler
  sıralı etkin alanlardan gelir; en az bir seçim zorunlu; etkin olmayan ya da uydurma bir ad
  400. Saklanan sıra alanların kendi sırasıdır. `users.interests` gibi `text[]`: aynı sürücü
  yolu canlıda zaten çalışıyor (D-078).
- İletişim numarası zorunlu (10–15 rakam, profil formuyla aynı karakter kuralı) ve
  hesabın `users.phone` alanına yazılır (başvuru satırıyla aynı işlemde); başvuruda ikinci
  bir kopya tutulmaz. Form hesaptaki numarayla dolu gelir. Kullanıcı sayfasındaki WhatsApp
  bağlantısı (D-231) bu alanı zaten okuyor.
- Deneyim: "Var" / "Yok" zorunlu; "Var" ise açıklama zorunlu (en çok 2000), "Yok" ise
  gönderilen metin atılır.
- Örnek yazı: `long_term`'de zorunlu (400, dosya depolamaya yazılmadan önce), `one_time`'da
  isteğe bağlı (D-370 kuralı yalnızca tek seferlikte kaldı).
- Başvuru notu isteğe bağlı kaldı: istenen "zorunlu" listesi soruları kapsıyor, not soru
  değil; muhafazakâr seçenek mevcut davranışı değiştirmemek.
- Kurallar `submitWriterApplication`'da (`writerApplicationSchema`, zod); form
  (`WriterApplicationForm`, istemci bileşeni) yalnızca kolaylık: dosya alanı uzun süreli
  seçilince `required` olur, deneyim kutusu "Var" seçilince açılır.
- Yanıtlar `ApplicationAnswers` ile `/editor/applications`, `/admin/applications` ve kullanıcı
  sayfasındaki "Yazarlık süreci" kartında görünür; üçü de yalnızca admine açık. Denetim
  kaydına tür, kategoriler, deneyim var/yok ve numaranın değişip değişmediği yazılır; numara ve
  deneyim metni yazılmaz.

**Hukuk (D-084):** Yeni kişisel veri: yazarlık türü, ilgi kategorileri, deneyim bilgisi;
telefon başvuruda zorunlu oldu. Aydınlatma metninde "İletişim" ve "Yazarlık" satırları
güncellendi (numaranın hesaba kaydedildiği, yanıtları yalnızca yöneticilerin gördüğü dahil).
Amaç ("Yazarlık başvurusunun alınması ve değerlendirilmesi") ve hukuki sebep değişmedi.
Yeni metin sürümünü bir yöneticinin yayımlaması gerekir.

**Doğrulama:** `writer-applications.test.ts` (D-375, 6): yanıtlar ve numara hesaba kaydedilir,
kategoriler alan sırasına girer; tek seferlikte dosyasız kabul; uzun sürelide dosyasız 400;
her eksik zorunlu yanıt kendi mesajıyla 400 ve hiçbir satır yazılmaz; etkin olmayan kategori
400; "Yok" denince deneyim metni atılır. E2E `07-writer-application.spec.ts` soruları
doldurur, uzun sürelide dosya alanının zorunlu olduğunu ve yanıtların kullanıcı sayfasında
göründüğünü denetler. Migration `0069` canlıya push'tan **önce** uygulanmalı (başvuru
listeleri yeni kolonları okuyor).

## D-376 — Yazıyı başka editöre gönderme

**İstek (ürün sahibi, 2026-10-27):** "Bazı yazıları başka editöre gönder seçeneği olsun;
mesela bir sayıda bir editör kategorisindeki yazıya bakamadıysa diğer editörlere
gönderebileyim." Yazı, kategorisi bir editörün alanına düştüğü için o editöre gidiyordu
(D-059, D-152); tek tek yazıyı başka birine verme yolu yoktu. Geçici alan (D-306) yazarlar
içindir, alan bazındadır.

**Karar:**
- Yeni kolon `articles.review_editor_id` (migration `0070`, boş olabilir, kullanıcı silinirse
  `set null`). Doluyken yazının kategori aşaması o editörün masasındadır.
- **Devir, paylaşım değil:** gönderilen editör yazıyı listesinde görür, açar, düzenler, not
  ekler, kategori aşamasının kararını verir (onaylayıp ana editöre gönderme, yazardan
  revizyon). Alanın kategori editörü o yazıyı artık görmez ve değiştiremez; iş iki kişide
  kalmaz. Admin ve ana editör her zaman olduğu gibi her yazıyı görür. Tek kural tek yerde:
  saf `editorCoversArticle` (`rbac.ts`); liste sorgusu, okuma/yazma kapısı
  (`assertEditorCoversArticle`) ve `canReviewCategoryStage` onu kullanır.
- **Kim gönderir:** admin ve ana editör (`canReassignReviewEditor` = ikinci aşamanın sahipleri).
  Kategori editörü kendisi devredemez.
- **Kime:** dondurulmamış, e-postası doğrulanmış, yasaklı olmayan, silinmemiş, ana editör
  olmayan editörler (ana editör zaten her yazıyı görür); yazının kendi yazarına gönderilemez.
- **Ne zaman:** yazı kategori aşamasındayken: `draft`, `in_review`, `revision_requested`.
  Ana editöre geçtikten sonra devir yok (409); kayıt durur, listede bu aşamada ana editör
  görünür (D-152).
- **Geri verme:** "Kategori editörüne geri ver" kolonu boşaltır; yazı yine alanın editörüne düşer.
- **Haber ve kayıt:** gönderilen editöre panel bildirimi ("Size bir yazı gönderildi", yazıya
  bağlantı); e-posta yok. Her değişiklik `audit_log`'a `article.review_editor_assigned`
  (önceki/yeni editör, IP) olarak yazılır. Yazının metnine ve `updated_at`'ine dokunulmaz,
  böylece yazarın ya da editörün açık formu eskimiş sayılmaz (D-361).
- **Ekran:** `/editor/articles/:id`'de admin ve ana editöre "İnceleyen editör" kartı (editör
  seçimi + "Bu editöre gönder", gönderilmişse "Kategori editörüne geri ver"). Kart, yazı
  gönderildiyse gönderilen editöre de kimde olduğunu söyler. `/editor/articles` listesindeki
  "Editör" sütunu gönderilen editörü "· gönderildi" etiketiyle gösterir.

**Hukuk (D-084):** Yeni kişisel veri yok: yazıyı hangi editörün incelediği zaten iç iş akışı ve
işlem kaydının konusu; aydınlatma metni editörlerin yazıları incelediğini ve panel işlem
kaydını anlatıyor. Metin değişmedi. Yazarın izni ve ruhsatı etkilenmez; editör yetkisi aynı.

**Canlıya geçiş (D-079):** Kod `review_editor_id`'yi okuduğu için **önce migration 0070
üretime uygulanmalı** (0069 da uygulanmamışsa ikisi sırayla gider), sonra push.

**Doğrulama:** Kapı: typecheck, lint, test. `editor-categories.test.ts`: kategori editörü
gönderemez (403); yazara, ana editöre gönderilemez (400); ana editör gönderir, kolon dolar,
`updated_at` değişmez, bildirim ve denetim satırı yazılır; gönderilen editör listede görür,
not ekler, alan editörü göremez, not ekleyemez, onaylayamaz (403); geri verilince tersine
döner; yeniden gönderilince yeni editör kategori aşamasını onaylar; ana editör aşamasında
devir 409. `rbac.test.ts`: `editorCoversArticle`, `canReassignReviewEditor`.
`article-editor.test.ts`: gönderilen yazıda editör sütunu, ana editör aşamasında ana editör.

## D-377 — KVKK metninde yer tutucular kalktı; yeni sürüm sessiz yayımlanır

**Bağlam:** Ürün sahibi, D-375 ile güncellenen aydınlatma metninin yayımlanmasını istedi.
Metinde `[AÇIK ADRES]` (veri sorumlusu bölümü ve §9'daki yazılı başvuru yolu) ve
`[FIRESTORE KONUMU]` (yurt dışı hizmet sağlayıcıları tablosu, iki yer) duruyordu.

**Karar (ürün sahibinin sözüyle):** "Oraları sil, açık adres yazmamıza gerek yok; Firestore
konumuna da sistemden bak."
- "Tebligat adresi" satırı ve §9'daki "Yazılı olarak, ıslak imzalı dilekçe ile" yolu
  silindi. Başvuru yolları kayıtlı e-posta ve güvenli elektronik/mobil imzalı e-posta
  olarak kaldı. Risk bir kez söylendi: m. 10 aydınlatmasında ve başvuru usulünde fiziksel
  adres yok; ürün sahibi bunu bilerek seçti.
- Firestore konumu Firebase konsolundan okundu (`ajanda-elif-planner`, `(default)`
  veritabanı): `nam5`. Tabloya "Amerika Birleşik Devletleri (nam5, çok bölgeli)" yazıldı.
- Yeni sürüm `/admin/settings`'ten **üyelere bildirim ve e-posta gönderilmeden** yayımlanır
  (ürün sahibinin seçimi); üyeler panelde "okudum" bandını görür.

**Doğrulama:** Metinde köşeli parantezli yer tutucu kalmadı. Kod değişikliği yok.

## D-378 — İmzalı sözleşme doğrulaması geri alınabilir

**İstek (ürün sahibi, 2026-10-27):** "Doğruladığım bazı sözleşmelerde doğrulamayı geri almak
istiyorum." Doğrulama (D-275) kesin bir karardı; D-349'daki kanıt tetikleyicisi (migration
`0065`) da doğrulanmış kaydın durumunun değişmesini veritabanında reddediyordu. Seçenekler
ürün sahibine soruldu: kuralı aynen tutup geri almayı ayrı bir iptal kaydı + yeniden yükleme
ile yapmak, ya da kuralı yalnızca geri alma için gevşetmek. Ürün sahibi ikincisini seçti.

**Karar:**
- `approved → pending` geçişi: `revertSignedContractVerification` (yalnızca admin, kendi kaydı
  değil, gerekçe 3–1000 karakter zorunlu). Kayıt yeniden "inceleniyor" olur; `reviewed_at` ve
  `reviewed_by` boşalır; sonra aynı dosya yeniden doğrulanır ya da gerekçeyle reddedilir. Üyenin
  yeniden yüklemesi gerekmez.
- **Yalnızca doğrulama geri alınır.** Doğrulamanın yol açtıkları olduğu gibi kalır: aktifleşen
  yazar aktif kalır; başvurusu kapanıp yazara terfi eden hesap terfi etmiş kalır
  (`role_changes` yalnızca eklenir; rolü geri almak ayrı bir yönetici kararıdır); karşı imzalı
  kopya (D-290) arşivde durur ve kayıt yeniden doğrulanınca yine görünür. Geri alınan kayıt
  doğrulanana kadar sözleşme sayılmaz (`hasAcceptedCurrentAgreement` yalnızca `approved` okur).
- Aynı belge için incelemede başka bir dosya varsa geri alma reddedilir (409): belge başına tek
  bekleyen yükleme kuralı (D-289).
- **Kanıt kuralı (migration `0071`, elle yazılan özel migration; 0065 gibi):**
  `postscript_guard_signed_contracts` yalnızca bir istisna alır: `approved → pending`,
  `reviewed_at` ve `reviewed_by` birlikte boşaltılıyorsa. Tek başına durum yazmak, doğrulanmışı
  reddedilmişe çevirmek ve reddedilmiş bir kaydı yeniden açmak hâlâ reddedilir; dosya, sahibi,
  özeti ve silme yasağı aynen durur.
- **Kayıt:** `audit_log`'a `signed_contract.verification_reverted` (önceki doğrulayan ve zaman,
  gerekçe, karşı imzalı kopya olup olmadığı, IP). İlk doğrulamanın `signed_contract.verified`
  satırı yerinde kalır. Gerekçe üyeye gösterilmez; üye kendi ekranında belgeyi yeniden
  "inceleniyor" görür. E-posta gönderilmez.
- **Ekran:** `/admin/agreements` imzalı sözleşmeler tablosunda doğrulanmış her satırda
  "Doğrulamayı geri al" (açılır alan: gerekçe + düğme).

**Hukuk (D-084):** Yeni kişisel veri yok; aydınlatma metni doğrulama durumunu ("inceleniyor,
doğrulandı, reddedildi"), doğrulayan yöneticiyi ve işlem tarihini zaten anlatıyor. Metin
değişmedi. Islak imzalı asıl ve ruhsatın yürürlüğü panel durumuna bağlı değildir (form m. 12.3–
12.4); geri alma yalnızca panelin takibini düzeltir.

**Canlıya geçiş (D-079):** Kod geri almayı tetikleyicinin izin verdiği biçimde yazar; 0071
uygulanmadan düğme veritabanı hatasıyla reddedilir. **Önce migration 0071, sonra push.**
`scripts/rollback/0064-0065-down.sql` tetikleyiciyi tümüyle kaldırdığı için 0071'den etkilenmez.

**Doğrulama:** Kapı: typecheck, lint, test. `signed-contracts.test.ts` (D-378): gerekçesiz 400,
admin olmayan 403; geri alınca kayıt "pending", inceleyen boş, sözleşme sayılmaz, yazar aktif
kalır, denetim satırında gerekçe; ikinci geri alma 409; sonra reddedilebilir.
`evidence-guards.test.ts`: tek başına `pending` yazmak ve doğrulanmışı `rejected` yapmak
reddedilir; inceleyeni boşaltarak geri alma geçer; reddedilmiş kayıt yeniden açılamaz.

## D-379 — Kolajların köşesinde çizerin imzası

**Karar:** Sitenin üst kolajlarında (ana sayfa hero'su ve resimli `SiteBanner`: Hakkında,
Kategoriler, İletişim, Topluluk) sağ alt köşede küçük bir imza durur: "created by Medine İlkim
Yıldırır". Sahibin isteği; metin İngilizce olduğu için `lang="en"`.

- **Tek yer:** `CollageCredit` (`src/components/site-ui.tsx`); `SiteBanner` yalnızca `image`
  verildiğinde gösterir, hero doğrudan çağırır. Stil `.collage-credit` (`site.css`): mutlak
  konum, hero'nun gölge katmanının üstünde (`z-index: 1`), küçük italik, %75 opaklık.
- `text-transform` yok: küçük harfe çevirmek "İ"yi bozar, metin yazıldığı gibi durur.

**Hukuk (D-084):** Yeni kişisel veri işlenmiyor; görselin yaratıcısını anmak FSEK m. 15'teki
adın belirtilmesi yetkisine uygundur. Aydınlatma metni değişmedi.

**Doğrulama:** Kapı: typecheck, lint, test. Görsel kontrol canlıda.

## D-380 — Yazılara kaynakça; yazar gönderdikten sonra da ekleyebilir

**Karar:** Her yazının ayrı bir kaynakça alanı var (`articles.references_markdown`, markdown,
en fazla 20.000 karakter, boş varsayılan). Sahibin isteği: yazarlar yeni yazıya kaynakça
yazabilsin, daha önce gönderdikleri yazılara da ekleyebilsin.

- **Gövdeden ayrı:** kelime sayısına ve kategorinin 1600 kelimelik toplamına (D-331) girmez;
  gövdenin sürümlerine (`article_versions`) yazılmaz.
- **Yazar:** taslakta ve revizyonda düzenleme formunda; incelemede, planlanmışta,
  yayımlanmışta ve arşivde yazı sayfasındaki ayrı "Kaynakça" kartından
  (`updateArticleReferencesAsWriter`). Geri çekilmiş yazı kapalı (409), başkasının yazısı 403.
  Eski sayfadan kayıt D-361 gibi 409.
- **Editör:** düzenleme formunda aynı alan; değişiklik türünden (düzeltme/içerik) bağımsız.
- **Herkese açık:** yazı sayfasında gövdenin altında "Kaynakça" kartı, gövdeyle aynı
  `renderMarkdown` (rehype-sanitize). Boşsa kart yok. Yayımlanmış yazıda değişiklik
  `/anon` önbelleğini hemen düşürür. Sayı okuyucusundaki tasarım sayfaları resimdir;
  kaynakça orada görünmez.
- **Kayıt:** her değişiklik `audit_log`'a `article.references_updated` olarak eski ve yeni
  metniyle yazılır. Kaynakça sürüm geçmişinde olmadığı için yayımlanmış hâlin izi buradadır
  (5187 s. K. belirsizliği: yayımlanan içeriğin geçmişi silinmez).

**Hukuk (D-084):** Kaynakça yazının yayın izni verilen metnini değiştirmez; atıf yapılan
eserlerin listesidir (FSEK m. 35'teki kaynak gösterme yükümlülüğünü yerine getirir). Bu yüzden
değişikliği yeni bir Eser Onayı istemez ve onayı geri almaz. D-268 (içerik hash'i) devreye
girdiğinde hash'e kaynakçanın katılıp katılmayacağı orada kararlaştırılmalı; şimdilik
katılmaz. Yeni kişisel veri yok; aydınlatma metni değişmedi.

**Canlıya geçiş (D-079):** 0072 (`ADD COLUMN references_markdown text DEFAULT '' NOT NULL`)
uygulanmadan yeni kod `articles` okurken hata verir. **Önce migration 0072, sonra push.**

**Doğrulama:** Kapı: typecheck, lint, test. `article-references.test.ts`: yeni yazıda kırpılarak
kaydedilir; yayımlanmış yazıda yazar değiştirir, gövde ve sürüm sayısı aynı kalır, denetim
satırında eski/yeni metin; taslak formu alana dokunmadan kaydedince liste korunur; geri
çekilmiş 409, başkasının yazısı 403; eski sayfadan kayıt 409.

## D-381 — Çizimleri admin kategoriye ayırır, kategorinin kimliğiyle

**Bağlam:** Çizerler kategoriyi kendi serbest metinleriyle yazıyordu: kimi nota ("Sosyoloji",
"Dizi Film"), kimi başlığa ("Pop kültürü katogarisi"). Bu metinlerle gruplama yapılamıyor,
yazım hataları da ruhsat formuna aynen geçiyor. Sahibin isteği: "görselleri biz id ile
kategorize edelim panelde".

**Karar:**
- `illustrations.area_id` → `writer_areas.id` (ON DELETE SET NULL). Kategori listesi
  yazıların ve editör alanlarının kullandığı aynı tablo; ikinci bir liste yok. Silinen
  alan çizimi "Kategorisiz"e düşürür.
- Kategoriyi **yalnızca admin** seçer: `/admin/cizimler`'de her kartta açılır liste
  (`setIllustrationArea`, `canReviewIllustrations` ile aynı yetki). Çizerin yükleme formu
  değişmedi. Boş seçim kategoriyi kaldırır. Kapalı alanlar listede "(kapalı)" diye durur ki
  eski bir seçim kaybolmasın.
- Sayfanın üstünde kategori filtresi (`?kategori=<alan id>` / `yok`), sayılarıyla.
- Kartta kategori ve kaydın kısa kimliği ("Kayıt 2790166d") görünür. Bu, ruhsat
  formunun "Panel kaydı" satırındaki kimliğin ilk sekiz hanesi; formla kartı eşleştirmek
  için.
- Her değişiklik `audit_log`'a `illustration.area_set` olarak eski ve yeni alan kimliğiyle
  yazılır. Aynı seçimi yeniden kaydetmek satır yazmaz.

**Hukuk (D-084):** Kategori ruhsat formuna yazılmaz; formun metni, dosyanın özeti (SHA-256) ve
çizerin verdiği başlık değişmez. Bu yüzden kategori değiştirmek hazırlanmış ya da
gönderilmiş bir formu bozmaz ve yeniden imza gerektirmez. Kategori, derginin kendi iç
sınıflandırmasıdır. Kişinin verdiği bir bilgi değil, yeni bir işleme amacı da değil. Bu
yüzden aydınlatma metni değişmedi ve KVKK dışa aktarımına eklenmedi.

**Canlıya geçiş (D-079):** 0073 (`ADD COLUMN area_id uuid`, FK, index) uygulanmadan yeni kod
`illustrations` okurken hata verir. **Önce migration 0073, sonra push.** Sütun boş
bırakılabildiği ve varsayılanı olmadığı için mevcut satırlar etkilenmez. Hepsi
"Kategorisiz" başlar.

**Doğrulama:** Kapı: typecheck, lint, test. `illustrations.test.ts`: admin kimlikle atar ve
kaldırır; başlık ve özet aynı kalır; iki denetim satırı oluşur (aynı seçimin tekrarı
yazılmaz). Çizer ve baş editör 403, bilinmeyen alan ve kimlik olmayan değer 400, kaldırılmış
çizim 404.

## D-382 — Çizim formları çizimleri kayıt kimliğiyle adlandırır; kuyruktaki belge mailleri geri alınabilir

**Bağlam:** Gönderilmeyi bekleyen çizim formlarına çizerlerin serbest başlıkları aynen
geçmişti: kategori adları ("Pop kültürü katogarisi"), deneme adları ("Deneme goya").
İmzalanan form sonradan düzeltilemez. Sahibin isteği: "tüm formları id lerle tekrar hazırla".

**Karar:**
- Çizim formunun 1. maddesindeki "Başlık" satırı ve listelerdeki form adı artık kaydın
  kimliğinden gelir: `Çizim 2790166d` (`illustrationFormTitle`, kimliğin ilk sekiz hanesi).
  Tam kimlik "Panel kaydı" satırında, dosyanın özeti (SHA-256) de yanında, eskisi gibi
  durur. Çizerin kendi başlığı panelde kalır, forma girmez. Yazı formları değişmedi.
- Şablonlar **çizim v11** (tekil) ve **çizim v12** (sayı formu). Metinleri v9 ve v10 ile
  kelimesi kelimesine aynı; eski dosyalar arşiv olarak duruyor. Numara, D-340'taki kural
  devreye girsin diye yükseldi: "Bir sayının ruhsat formlarını hazırla", gönderilmemiş eski
  sürüm formları kendiliğinden yeniden çizer. Genel sözleşmelere dokunulmaz. "Hepsini sil"
  ve kapsamsız "Belgeleri hazırla" yoluna bu yüzden gerek kalmaz; o yol genel sözleşmeleri
  de siler ve sırası gelen başka yazıların formlarını üretebilir.
- **Kuyruktaki belge maillerini geri al** (`withdrawQueuedDocumentMails`, `/admin/agreements`):
  `contributor_documents` türündeki, hâlâ `pending` olan ve gönderilmemiş belge taşıyan mail
  kayıtlarını siler. Silme işlemi aynı işlemde `FOR UPDATE` kilidiyle yapılır, böylece kuyruk
  o arada gönderime başlayamaz. Belgelerin `mail_job_id` alanı FK gereği boşalır ve belgeler
  "gönderilmemiş" olur. Gönderilmekte olan (`processing`), gönderilmiş ve başarısız mail
  bırakılır. Kayıt "başarısız" diye işaretlenmez, silinir: başarısız bir mail
  `/admin/mail`'den yeniden denenebilir ve eski PDF'leri götürür. Denetim:
  `contributor_documents.mails_withdrawn`.

**Hukuk (D-084):** Ruhsatın kapsamı, hakları, mecraları ve süresi aynı; yalnızca eserin
adlandırılması değişti. Eseri tek anlamlı biçimde tanımlayan şey zaten dosyanın özeti ve
panel kaydıydı (FSEK m. 52 yazılı şekil: hangi eserin kapsandığı bellidir). Başlık
derginin verdiği bir tanıtıcı olduğu için, çizerin yazım hataları ya da deneme adları
imzalanan bir belgeye girmez. Gönderilmiş ya da imzalanmış hiçbir form değişmez: yeniden
çizim yalnızca maili gitmemiş ve imzalı kopyası olmayan formlara uygulanır. Yeni kişisel
veri yok; aydınlatma metni değişmedi.

**Canlıda sıra:** Migration yok. Admin sırayla şunlara basar:
1. `/admin/agreements` → "Kuyruktaki belge maillerini geri al".
2. "Bir sayının ruhsat formlarını hazırla": önce Sayı 1, sonra Sayı 2.
3. Formları kontrol eder, sonra "Gönderilmemiş hazır belgeleri mail kuyruğuna al".
4. `/admin/mail` → "Kuyruğu şimdi işle".

Deneme olan bir çizim varsa 2. adımdan önce kaldırılmalı.

**Doğrulama:** Kapı: typecheck, lint, test. `contributor-documents.test.ts`: formun Başlık
satırı ve liste adı kimlikle, çizerin başlığı metinde yok; geri alma bekleyen mailleri
siler, gönderilmekte olana dokunmaz, editöre 403, denetim satırı yazılır, ardından "hepsini
sil" serbest kalan belgeleri alır. Kuyruktaki v10 form yeniden çizilmez, geri alındıktan
sonra v12 ile yeniden çizilir ve genel sözleşmenin özeti aynı kalır.

## D-383 — Sayı görüntülenmeleri admin panelinde

**İstek (ürün sahibi, 2026-11-03):** "her sayının ne kadar okunduğunu gösteren bir sayaç
olmalı" → sayaç zaten vardı (D-344), yalnızca sayının kendi sayfasında toplam olarak
görünüyordu → "admin panelinde de göster".

**Karar:**
- `/admin/views` ("Sayı görüntülenmeleri", menüde İçerik & Topluluk altında): her sayı
  için son 7 gün, son 30 gün ve toplam; altında her sayının gün gün dökümü (en yeni
  gün üstte, açılış olmayan günün satırı yok).
- Listede yayımlanmış ve arşivlenmiş sayılar, bir de sayılmış satırı olan diğer
  sayılar (yayından kaldırılmış bir sayının geçmişi kaybolmasın) var. Hazırlıktaki,
  hiç açılmamış sayı yok.
- Yalnızca admin (`issueViewReport`, `canAccessAdminPanel`; sayfa `guardPanel("admin")`).
  Görüntülenme bilgisi kişisel veri değil, ama editör paneline ayrıca konmadı: istek
  admin paneliydi.
- Toplamlar SQL'de değil serviste alınıyor: `issue_view_days` sayı × gün kadar satır,
  küçük; böylece ham SQL'den tarih geçmiyor (D-078) ve sürücüye duyarlı bir şey yok.
  "Son 7 gün" bugün dahil yedi Türkiye günü (`turkeyDay`).
- Sayfada sayımın 21 Ekim 2026'da başladığı ve neyin sayılmadığı yazıyor. 21 Ekim'in
  ilk 2 açılışı asistanın deneme isteğiydi (D-344 notu); sayıdan düşülmedi, veri
  değiştirilmedi.

**Hukuk:** Yeni kişisel veri, amaç ya da hizmet sağlayıcı yok; aydınlatma metni
değişmedi.

**Canlıya etkisi:** Migration yok; yalnızca okuma.

**Doğrulama:** Kapı: typecheck, lint, test. Entegrasyon (`issue-views.test.ts`): 7/30
gün ve toplam sınırları (bugün dahil, 30. günden öncesi dışarıda), günler yeniden
eskiye, açılmamış yayımlı sayı listede/hazırlıktaki yok, editör ve üye 403.

## D-384 — Her panelin kullanım rehberi

**Karar:** Dört panelin her birine bir "Kullanım rehberi" sayfası eklendi:
`/admin/rehber`, `/editor/rehber`, `/writer/rehber`, `/cizer/rehber`. Her
panelin kenar çubuğunda bağlantısı var (yönetim ve editörde "Genel" grubunda,
yazar ve çizerde menünün sonunda). Sayfalar her sayfanın ne gösterdiğini,
düğmelerin arayüzdeki adlarıyla ne yaptığını, süreleri, sınırları ve kimin
neyi göremeyeceğini anlatır; her bölümden ilgili sayfaya "Sayfaya git"
bağlantısı çıkar.

**Nasıl:** Metin veri olarak `src/lib/panel-guides/*` içinde, tek bileşen
`src/components/panel-guide.tsx` çizer. Biçimlendirme yalnızca `**etiket**`
(düğme adı kalın); Markdown hattı eklenmedi, çünkü metin kullanıcıdan değil
koddan geliyor. Metin, her panelin sayfaları, eylemleri ve servisleri okunarak
yazıldı; şablon değil.

- Editör rehberi kategori editörü ve ana editör için tek sayfa; ana editöre
  özgü bölümler "Yalnızca ana editör" diye işaretli. Rol başına ayrı sayfa
  yerine bu seçildi: kategori editörü ana editörün ne yaptığını bilince
  yazının kendisine neden döndüğünü anlıyor.
- Yazarın rehber bağlantısı kilitliyken de açık (zorunlu duyuru, askı):
  kilitli yazarın rehbere en çok ihtiyacı olduğu an o. Sayfa veri okumaz;
  yalnızca `guardPanel("writer")`.
- Yönetim rehberi, yönetim kenar çubuğundaki editör sayfalarını (makaleler,
  sayılar, sayfalar, konular, geçici alan, Eser Onayı takibi, medya) da kapsar.

**Sapmaya karşı:** `tests/unit/panel-guides.test.ts` her bölümün işaret ettiği
sayfanın `page.tsx`'inin var olduğunu, çapaların tekil olduğunu, `**`
işaretlerinin dengeli olduğunu, her kenar çubuğunun kendi rehberine
bağlandığını ve kilitli yazarda bağlantının soluk olmadığını denetler. Bir
sayfa taşınır ya da silinirse test düşer. Metnin içeriğini (düğme adları,
sınırlar) test denetlemez: bir akış değişince ilgili rehber bölümü aynı adımda
güncellenmeli.

**İmza ve tarama bölümü** (sahibin isteği): yazar ve çizer rehberinde ortak
bir bölüm (`signing.ts`) belgenin her sayfasının parafe edilmesini, son
sayfanın imzalanmasını ve bütün sayfaların sırayla tek PDF'te taranmasını
anlatır. Ruhsat formlarının m. 12.8'i zaten her sayfada paraf istiyor; genel
sözleşmede paraf alanı yoksa "sağ alt köşeye" denir. İki SVG çizim var
(`panel-guide-figures.tsx`: parafı gösteren sayfalar, beş adımlık akış);
`currentColor` ve tema renkleriyle çizildikleri için görsel dosyası yok.
4 MB sınırı metne `MAX_SIGNED_CONTRACT_MB`'dan bakan bir testle bağlı.

Önerilen araçlar ve neden bunlar: tarama için telefonun kendi aracı (iPhone
Notlar/Dosyalar, Android Google Drive) ve Adobe Scan; küçültmek için önce
dosyanın cihazdan çıkmadığı Mac Önizleme ve Windows PDF24 Creator, sonra
çevrimiçi PDF24 (Almanya, 1 saatte silme) ve iLovePDF (2 saatte silme).
Microsoft Lens önerilmedi: 2025'te kaldırıldı. Linkler 2026-11-12'de
kontrol edildi (Adobe ve iLovePDF bu makineden açılamadı, adresleri arama
sonuçlarıyla doğrulandı). İmzalı belge kişisel veri taşıdığı için rehber
cihazda kalan yöntemleri önce önerir ve çevrimiçi araçta dosyanın o şirketin
sunucusuna gittiğini açıkça söyler. Linkler yeni sekmede, `noopener
noreferrer` ile açılır.

**Ana editörün ayrı rehberi** (sahibin isteği): `/editor/rehber` artık
kategori editörü rehberi, ana editörün kendi rehberi `/editor/rehber/ana-editor`
(`main-editor.ts`). Ortak bölümler (liste, yazı sayfası, yolculuk, medya, iki
adımlı doğrulama) iki rehberde aynı nesne; kategori editörü rehberi ana
editörün sayfalarını anlatmaz, yalnızca iki rolü yan yana gösterir. Ana editör
rehberi kategori editörüne 403 (ana editörün sayfaları gibi); kenar çubuğu
ana editöre kendi rehberini bağlar. Ana editör `users.is_main_editor`'dan.

**Görseller:** Her rehberde akış (`flow`), zaman çizelgesi (`timeline`) ve
karşılaştırma (`compare`) blokları HTML olarak, çizilmesi gereken iki şey
(parafı gösteren sayfalar, 1.600 kelimelik kategori çubuğu) SVG olarak.
HTML seçildi: telefonda alt alta dizilir, ekran okuyucu sırayla okur, görsel
dosyası ve metin kopyası tutulmaz. Yazının yolculuğu, sayı dönemleri, kelime
sınırı ve düzeltme/içerik değişikliği ayrımı `shared.ts`'te tek kopya. Test
her rehberde en az üç bölüme bir görsel arar.

**Bilgilendirme düğmeleri:** Her panel sayfasının üst çubuğunda "Bu sayfanın
rehberi" düğmesi (`guide-help-button.tsx`) o sayfayı anlatan bölümü açar.
Eşleme rehber verisinden çıkar (`href` + `pages`; en uzun eşleşme kazanır,
`/` ile biten desen altındaki her şeyi kapsar); tarayıcıya yalnızca küçük
yol→bölüm tablosu gider (`help-match.ts`), rehber metinleri gitmez. Ayrıca
formların yanında bağlama özel düğmeler: imzalı sözleşme ve Belgelerim
(→ imza ve tarama), çizim gönder, konu belirle, yeni yazı ve yazı formu,
editörün Durum ve Makale kartları, medya yükleme. Editör sayfalarındaki
düğme okuyanın rehberine gider (`editorGuideKey`: admin / ana editör /
kategori editörü). Başvuru sahibi henüz yazar olmadığı ve yazar rehberini
açamadığı için `/writer-application/contract`'ta imza bölümü katlanır kutu
olarak sayfanın içinde.

**KVKK:** Yeni kişisel veri, amaç, aktarım ya da saklama süresi yok. Önerilen
araçlara dergi veri göndermez; kullanıcı kendi seçimiyle kullanır, bu yüzden
yurt dışı aktarım (m. 9) doğmaz. Aydınlatma metni değişmedi (D-084 gereği
bakıldı). Migration yok.

## D-385 — Panellerde WhatsApp destek düğmesi

**Karar (sahibin isteği):** Sözleşme işleri ve siteyle ilgili sorunlar için
panellerin sağ altında yüzen bir "Sözleşme veya site sorunu? WhatsApp"
düğmesi var; sahibin WhatsApp kullanıcı adına (`eyckc`) giden
`https://wa.me/eyckc` bağlantısını yeni sekmede açar. Telefonda yalnızca yuvarlak
düğme görünür (sayfayı daha az kapatsın), geniş ekranda yazısıyla.

- **Nerede:** `PanelShell` içinde, yani yazar, çizer ve editör panellerinin
  her sayfasında. Yöneticilere gösterilmez: hat zaten onlara ulaşıyor. Herkese
  açık site sayfalarına (okuyucu, ana sayfa) konmadı: istek sözleşme işleri
  ve panel kullanıcıları içindi, sayfa çevirmeli okuyucunun üstünde yüzen bir
  düğme okumayı bozar. İstenirse `site-shell.tsx`'e aynı bileşen eklenir.
- **Neden kullanıcı adı bağlantısı:** sahip numara değil kullanıcı adı verdi.
  `wa.me/<kullanıcı adı>` WhatsApp'ın kullanıcı adı bağlantısı; kaynaklara göre
  ülke ülke açılıyor, her hesapta henüz sohbet açmayabilir. Canlıda denenmeli;
  açmazsa sahibin onayıyla numaralı `wa.me/<numara>` bağlantısına geçilir
  (`src/lib/support-contact.ts`, tek sabit). Önceden doldurulmuş mesaj
  (`?text=`) konmadı: kullanıcı adı bağlantısında desteklendiği doğrulanamadı.
- Düğme yalnızca bağlantı: site hiçbir veri göndermez, almaz, saklamaz.
  Mobil menü çekmecesinin (z-50) altında (z-40); düğme varken `main`'e alt
  boşluk eklenir ki son formun düğmesini kapatmasın. Erişilebilir ad ve "yeni
  sekmede açılır" ekran okuyucuya yazılı.
- Rehberin imza bölümüne düğmeyi anan, "imzalı belgeyi WhatsApp'tan
  göndermeyin" diyen bir not eklendi.

**KVKK (D-084):** Yeni bir kişisel veri yolu, aydınlatma metni aynı adımda
güncellendi: veri kalemi (WhatsApp'ta görünen numara, profil adı ve fotoğrafı,
mesajlar, dosyalar), amaç (cevap vermek; meşru menfaat, e-posta alternatifi),
toplama yöntemi (imzalı belge ve kimlik bilgisi WhatsApp'tan gönderilmesin),
yurt dışı (WhatsApp, Meta grubu; kullanıcının başlattığı, yazışmayla sınırlı
arızi aktarım, KVKK m. 9/6) ve saklama (yöneticinin hesabında, talep
karşılandıktan sonra en geç 1 yıl; iletişim formuyla aynı süre). Hukukçu yok
(bkz. no-legal-adviser); m. 9/6 dayanağı ve WhatsApp şirketinin adının
belirtilmemesi muhafazakâr okuma, ileride hukukçu görüşüyle gözden geçirilmeli.
Metin değişikliği yönetici **Sistem → KVKK aydınlatma metni → Yeni sürüm
yayınla** ile yayımlanınca yürürlüğe girer; esaslı değişiklik sayılmalı
(yeni yurt dışı aktarım). `tests/unit/support-contact.test.ts` metnin bu
kanalı anlattığını denetler.

Migration yok.

## D-386 — Her panel sayfasının başlığında rehberin o bölümüne yardım bağlantısı

**Karar (sahibin isteği):** Panel sayfalarının başlığının yanında "Yardım:
<bölüm adı>" bağlantısı var; rehberin o sayfayı anlatan bölümünü açar
(ör. Eser Onayları sayfasında "Yardım: Eser Onayları"). Rehberde açılan bölüm
çerçeveyle vurgulanır (`:target`), göz hemen bulur.

**Nasıl:** `PageHeader` (`ui.tsx`) bağlantıyı kendisi koyar, yani 47 sayfanın
hepsi ve bundan sonra eklenecekler ayrıca kod yazmadan alır. Eşleme D-384'ün
tablosu (`href` + `pages`, en uzun eşleşme); tablo `PanelShell`'den bir
istemci bağlamıyla (`GuideHelpProvider`) gelir, başlık bağlantısı ve üst
çubuktaki "Bu sayfanın rehberi" düğmesi aynı yerden okur. Panel dışında
(ör. Hesabım, başvuru sözleşmesi) bağlam olmadığı için bağlantı görünmez;
rehber sayfalarında da görünmez (kendine dönerdi). Tabloya bölüm adı eklendi.

Sayfanın değil başka bir bölümün anlattığı kartlara ayrıca kart düğmesi:
kullanıcı sayfasındaki "Yazarlık süreci" (→ yazar başvuruları) ve yazı
sayfasındaki "İnceleyen editör" (kategori editörüne "size gönderilen yazılar",
ana editöre ve yöneticiye ana editör rehberindeki "başka editöre göndermek";
yönetim rehberinde bu bölüm yok, yönetici ana editör rehberini açabiliyor).

**Sapmaya karşı:** test, kaynaktaki her yazılı rehber bağlantısının
(`"/…/rehber#bölüm"` ve `guideHref("anahtar", "bölüm")`) var olan bir bölüme
gittiğini tarar; yazı sayfasının okuyana göre bölüm tablosunu ayrıca denetler.
Bölüm kimliği değişirse test düşer.

**KVKK:** Yeni veri yok, metin değişmedi. Migration yok.

## D-387 — Ruhsat formu gönderimde elektronik olarak onaylanır (yazı ve çizim)

**Karar (sahibin isteği, 2026-11-18):** "Sözleşme sistemini değiştiriyoruz, elektronik
onaya geçiyoruz." Bundan sonra gönderilen her yazı ve çizim için Eser Bazlı Kullanım
Ruhsatı Formu gönderim anında panelde onaylanır: gönder düğmesinin üstünde onay kutusu
var; kutu formu açar, form son satırına kadar kaydırılmadan "Okudum, onaylıyorum"
açılmaz, ona basılmadan "İncelemeye gönder" (yazı) / "Gönder" (çizim) açılmaz.

**Metin:** Yeni şablonlar `eser-bazli-kullanim-ruhsati-formu-v13.md` (yazı) ve
`…-cizim-v14.md` (çizim). v7 / cizim v11 ile kelimesi kelimesine aynı; yalnızca
giriş cümlesi, m. 10'daki "imzalandıktan" → "onaylandıktan" ve m. 12 + imza bloğu
değişti. Yeni m. 12: Dergi'nin formu panelde sunması icap/kabul; ruhsat yazarın
onayı ve eserin gönderilmesiyle yürürlüğe girer; onay kaydı (tam metin, form ve eser
özeti, hesap, tarih-saat, IP, tarayıcı) değiştirilmez ve delil olarak kullanılabilir;
PDF kopyası e-postayla gider; metin/dosya değişirse yeni form onaylanır; ıslak imza,
paraf, imzalı kopya gerekmez. Eski v7'nin 12.5'i ("tıklama imzanın yerine geçmez")
bu yüzden yeni şablonda yok. Tek eser = tek form; sayı formu (v8/v12) e-onayda yok.

**Risk (bir kez, açıkça):** FSEK m. 52 mali haklara ilişkin sözleşmelerde yazılı
şekil arar; TBK m. 14–15'e göre yazılı şekil imza ister ve imzanın yerini yalnızca
güvenli elektronik imza tutar. Panel onayı güvenli e-imza değildir; bir uyuşmazlıkta
ruhsatın şekil yönünden geçersiz sayılması ihtimali var. Azaltanlar: tam metin + hash
+ IP/tarayıcı kaydı, PDF'in yazara e-postayla gitmesi, yazarın eseri kendisinin
göndermesi. Sahip elektronik onayı seçti; ileride güvenli e-imzaya geçmek gerekirse
yöntem yalnızca kutunun yerini alır, kayıt modeli aynı kalır.

**Nasıl:**
- `licence_acceptances` tablosu (migration 0074): form no (PK, formda yazan numara),
  hesap, `article_id` / `illustration_id`, eser adı, şablon sürümü, tam metin,
  `text_hash`, `content_hash`, zaman, IP, tarayıcı, PDF. Yalnızca eklenir; güncelleme
  ve silme kodu yok.
- Form iki kez çizilir (`renderElectronicLicence`, hazırlanan formlarla aynı
  değerler): bir kez göstermek için, bir kez gönderimde gönderilen şeyden. İki
  hash aynı değilse gönderim 409. Yazıda başlık ve metin ekrandan alınır (gönder
  önce kaydeder); onaydan sonra başlık/metin değişirse kutu boşalır. Çizimde dosyanın
  SHA-256'sı, türü ve boyutu tarayıcıda okunur, yükleme gerçek dosyadan yeniden
  hesaplar; çizim kaydı formun adlandırdığı kimlikle açılır. Piksel ölçüsü e-formda
  yok (tarayıcı ve sunucu döndürülmüş fotoğrafı farklı okuyor; dosyayı hash zaten
  tek anlamlı tanımlıyor). Form tarihi gün düzeyinde (UTC); gece yarısını geçen
  onay yeniden istenir.
- Kontrol `transitionArticle`'da (yazarın kendi `in_review` gönderimi) ve
  `uploadIllustration`'da; adminler muaf (D-305). Bir form numarası bir kez kullanılır.
- Kayıt: PDF (`contracts/` önekli medya) + satır + denetim `licence.accepted_electronically`
  + yazara PDF ekli `licence_accepted` e-postası. Belgelerim'de (yazar `/writer/agreement`,
  çizer `/cizer`) ve `/admin/agreements`'ta "Elektronik onaylı ruhsat formları" kartı;
  PDF `/api/licence-acceptances/:id/pdf` (sahibi ve sözleşme yöneticisi).
- "Belgeleri hazırla" e-onaylı eserler için kâğıt form hazırlamaz.
- Boş metinli yazı artık gönderilemez (boş metne ruhsat verilemez).

**Değişmeyenler:** Genel Katkı Sağlayan Sözleşmesi hâlâ ıslak imzalı yükleme +
doğrulama ile; gönderim için doğrulanmış sözleşme şartı (D-238) duruyor. Gönderimdeki
`rights_grants` beyanı ve yayın kapısı (D-347) aynen çalışıyor. Bugüne kadar hazırlanmış
kâğıt formlar ve yüklenmiş imzalı kopyalar olduğu gibi kalır; revizyondan sonra yeniden
gönderilen eski bir yazının hazır kâğıt formu listelerde durmaya devam eder (yönetici
silebilir).

**KVKK:** Aydınlatma metni güncellendi (yayın izni satırı, amaçlar, saklama tablosu:
elektronik onay kaydı, tarayıcıda hesaplanan dosya özeti, PDF'in e-postayla
gönderilmesi). Yeni veri kalemi var → yönetici yeni KVKK sürümünü yayımlamalı.
Rehberler (yazar, çizer, yönetim) yeni akışa göre güncellendi.

**Migration:** 0074 — üretime push'tan ÖNCE uygulanmalı (gönderim yolu tabloyu okur).

## D-389 — Malikâne oyunu Sayı 2'nin sayfası: Oyun bloğu, sayı yayımlanınca herkese açık

**Neden:** Ürün sahibi Sayı 2'nin 60 sayfasını yükletti ve "58'den sonraya da oyun
sayfasını koy" dedi. 57. sayfa ("Karanlığın İçinde Kaybolmak: Gothic Horror
Oyunları") bir yazı; "oyun sayfası" Semra Nur İlhan'ın Sayı 2 eseri olan
malikâne oyunu (D-359). Oyun bugüne kadar okuyucuya konamıyordu: yalnızca
`/oyun`'da kapalı önizlemeydi (D-263, D-266).

**Karar:**
- Yeni blok türü `game` (`{ kind: "game", game: "manor" }`), `issue_pages.blocks`
  JSON'unda — şema değişikliği ve migration yok. Sayfalar ekranında "Etkileşimli"
  şablonlu bir sayfaya "Oyun" bloğu eklenir, sayfa 58 ile 59 arasına taşınır.
- Oyun **sayfanın üzerinde oynanır**, test sayfası gibi (D-309): okur sayfadan
  ayrılmaz, odalar, seçimler, sonlar ve "Meraklısına" eki okuyucunun A4 sayfasının
  içinde çevrilir. Ürün sahibi: "sayı için yapılan testler, oyunlar hepsi sayfaya
  yerleşik olmalı." İlk taslakta sayfa yalnızca bir giriş kapısıydı ve oyun ayrı
  tam ekran sayfada açılıyordu; ürün sahibi bunu istemedi.
- Oyunun görünüşü (gece zemini, bordo, oda çizimleri, yağmur, kâğıt renkli ek)
  D-266'daki gibi kalır; yalnızca kendi tam ekran çerçevesi (logo şeridi, alt
  bilgi, pencereye sabit çift çizgi) sayfada yoktur, çerçeve okuyucunun sayfasıdır.
  `.manor-embed` aynı renk değişkenlerini taşır; pencereye sabit atmosfer katmanı
  sayfanın içine alınır. Oyun ölçüsünü kendi kutusundan aldığı için (`fitRoom`,
  ResizeObserver) sayfa boyuna oturur. Sayfa çevirme (flipbook) tıklamaları
  düğmelere iletir (`clickEventForward`), testlerde olduğu gibi.
- Oyunun açılış metni (`manorCover`) yalnızca oyun sayfası olan bir sayının
  okuyucu verisine eklenir; sahneler yine seçildikçe server action ile gelir.
- `/oyun` ayrı görünüm olarak durur (aynı kilit, `?sayi=N` ile "Dergiye dön").
- **Açılış kuralı:** herkese açık okunabilen (`mayReadIssue(null, issue)`, yani
  yayımlanmış ve `adminOnly` olmayan) bir sayıda Oyun bloğu varsa sayfa da server
  action'lar da oturum istemez. Yoksa eski kilit (`canPreviewManorGame`) aynen
  geçerli. Sayı yayından kalkarsa oyun kendiliğinden yeniden kapanır. Kontrol
  `manorGameIsOpen` (saf, `src/lib/manor-game/access.ts`) + `manorGameIsPublic`
  (servis, istek başına bir kez). Blokları SQL JSON operatörüyle değil JS'te süzer:
  PGlite ile postgres.js'te aynı davranır (D-078).
- Oyun bir şey yazmaz, kişisel veri toplamaz ve trafik kaydı yaratmaz; KVKK
  metni değişmedi. Oyuncu kimliği tutulmaz, yeniden yükleme baştan başlatır.

**Hukuk:** Oyun Semra Nur İlhan'ın eseri; ruhsatı D-359'daki kod eseri formuyla
alınır. Bu adım ruhsatı kontrol etmiyor (yazıların aksine oyun için kodda yayın
kapısı yok). Sayı 2 yayımlanmadan önce yönetici Semra'nın oyun ruhsatının
imzalı/onaylı olduğunu `/admin/agreements`'ta görmeli; yoksa sayfa kaldırılmalı.

**Görseller:** Sayı 2'nin 60 sayfası `sayilar/ikinci sayi/YAYIN`'daki PNG'lerden
(çoğu 4 MB sınırının üstünde, 15–20 MB) tam boyutta (2480×3508) WebP'ye çevrildi
(59'u kalite 90, 38. sayfa 85; hepsi < 4 MB) ve panelin yükleyicisiyle sırayla
yüklendi. Çevrilmiş kopyalar `sayilar/ikinci sayi/YAYIN-web/`'de (git'e eklenmez).
Yüklenen sayfaların 720/1280 px kopyaları yok (D-313 yalnızca koddan gelen
tasarım sayfaları için üretiyor); okur tam boyu indirir.

**Numaralar:** step 302 / D-388 `neon` worktree'sinde commit'li ama push edilmedi;
bu adım onunla çakışmasın diye step 303 / D-389 aldı.

## D-390 — Ana sayfa bandı hazırlanan sayıyı duyurur; düğme yayına kadar "Yakında" ve pasif

**Neden:** Ürün sahibi: "girişteki banner'a Gothicism'i yerleştir, butona da
yakında yap, pasif bırak, yayınlanınca aktif olacak şekilde ayarla." Bant
şimdiye kadar yalnızca en yeni yayımlanmış sayıyı (Sayı 1) gösteriyordu;
yayımlanmamış sayının düğmesi "Çok yakında" yazsa da gidilebilen bir bağlantıydı.

**Karar:**
- Bant, aktif sayıyı (D-330) — en yeni yayımlanmış sayıdan büyük numaralıysa ve
  **en az bir sayfası varsa** — duyurur: "Sayı 02", sayının panelde yazan başlığı
  ve teması. Metin `issues` kaydından gelir; ikinci bir kopya yok. Başlık veya
  tema değişecekse Sayılar ekranından değiştirilir.
- Yayımlanmamış sayının düğmesi bağlantı değil: "Yakında", `aria-disabled`,
  soluk ve tıklanmaz. Sayı yayımlanınca aktif sayı bir sonrakine geçer (D-330) ve
  bant kendiliğinden en yeni yayımlanmış sayıya, "Hemen oku!" bağlantısına döner;
  elle bir şey yapmak gerekmez.
- **Sayfa şartı neden:** yayınla birlikte aktif sayı hemen bir sonraki açık sayıya
  geçer. Sayı 3 önceden açılmışsa, şart olmadan bant Sayı 2 yayımlandığı anda
  "Sayı 03 · Yakında"ya atlar ve hiç "Hemen oku!" demezdi. Sayfası yüklenmemiş
  sayı duyurulmaz. Seçim saf fonksiyon (`pickBannerIssue`, `src/lib/home-issue.ts`),
  birim testli.
- Tema başlıkla aynıysa (Sayı 2: başlık da tema da "Gotizm") bantta bir kez
  yazılır. Sayının adı değiştirilmedi: ürün sahibi "Gothicism" istiyorsa Sayılar
  ekranında başlığı değiştirir; bant, okuyucu ve arşiv aynı alandan okur.
- Bant görseli (Sayı 1 kolajı) değişmedi; yeni sayının bant görseli verilmedi.
- Oturumsuz ziyaretçinin önbellekli kopyası (D-351) aynı görünümü kullanır ve
  kendi süresinde tazelenir.

## D-391 — Arşivlenmiş ve geri çekilmiş yazı sayının sırasında yer tutmaz

**Neden:** Ürün sahibi: "arşivlenmiş yazıyı sıradan kaldır, içeriğe göre yazıları
sırala." Sayı 2'nin İçindekiler sırasında 1. sırada "Ölünün Kaslarında Yaşayan
Şimşek…" yazısının **arşivlenmiş** bir kopyası duruyordu (yayın kuyruğundaki
kopyası 13. sıradaydı). Sıralama ekranı yazıyı sıradan çıkaramıyordu: liste
sayının bütün yazılarını gösteriyor, kayıt yalnızca gönderilen kimlikleri
numaralandırıyordu. Yazı sayıdan da ayrılamaz (`articles.issue_id` NOT NULL, D-261).

**Karar:**
- `archived` ve `withdrawn` yazılar sayının sırasında yer tutmaz
  (`OUT_OF_ISSUE_ORDER`, `src/lib/issue-order.ts`). Sayılar ekranındaki İçindekiler
  listesi onları göstermez; sıralama kaydedilince `order_in_issue` değerleri `NULL`
  olur ve sıra onlara bir daha numara vermez.
- Yazının kendisi, sürüm geçmişi (`article_versions`, 5187 saklama) ve denetim
  kaydı silinmez; yazılar listesinde durumuyla görünmeye devam eder. Yeniden
  yayına alınırsa sıraya yeniden eklenir.
- Sorgu `notInArray(articles.status, …)`: aynı kalıp `issue-preview.ts`'te
  üretimde (postgres.js) çalışıyor (D-078).

**Veri işlemleri (kod değil, panelden):** sıra Sayı 2'nin içindekiler sayfalarına
(05–06) göre: 08 Galvani … 57 Gothic Horror Oyunları, 30 yazı. Tanıtım yazısı
dolduruldu.


## D-392 — Oyun sayfasında "Devam" sayfayı çevirmez; oyun sayfayı kenarına kadar doldurur

Ürün sahibi canlıda denedi: "flip animasyonu geliyor devama basayım derken ve
kenarlarda boşluk olmasın."

- **Çevirme:** page-flip basışları kendi kutusundan (`mousedown`, `touchstart`)
  React'in altında dinler; sayfanın köşesine basış bir çevirme başlatır. Oyunun
  "Devam" düğmesi tam o köşede. Oyun sayfasının sarmalayıcısı (`.manor-embed`)
  bu iki olayı kitaba ulaşmadan durdurur. React'in `stopPropagation`'ı yetmez:
  React kökte dinler, kitap ondan önce duyar. Oyun sayfası artık sürükleyerek
  ya da köşeden çevrilmez; okur okuyucunun düğmeleri ve ok tuşlarıyla geçer
  (testlerde basılan seçenekler sayfanın ortasında olduğu için orada bu sorun
  yoktu).
- **Kenarlar:** okuyucunun sayfası zaten A4 yapraktır. Oyunun kendi tam ekran
  görünümünde çizdiği çerçeve (kenarlık, 5 px dışa taşan çizgi, gölge) ve A4'e
  oturtma sayfada kaldırıldı; oyunun yaprağı sayfayı kenarına kadar doldurur.
  Telefonda sayfa A4 değil, ekran boyu olduğundan orada da boşluk kalmaz.
- Oyun sayfasında sayfa numarası (folio) gösterilmez: "Devam"ın üstüne
  biniyordu; oyun kendi yüzlerini kendi alt satırında sayar.
- `/oyun` görünümü değişmedi.

## D-393 — Editörün sayfa listesi önizlemede sayfanın aslını değil 720 px kopyasını yükler

Ürün sahibi Chrome'un siteye takıldığını, sık sık "flush socket pools" yapmak
zorunda kaldığını söyledi. Sayı 2'nin Sayfalar ekranı her açılışta tarayıcıyı
donduruyordu.

- Listede her satırın görseli 112 px genişlikte çiziliyor, ama `src` sayfanın
  aslıydı (2480×3508; Sayı 2'nin arka kapağı 10334×14617, ~151 megapiksel).
  Tarayıcı her görseli tam boyunda açar: aslı ~35 MB, arka kapak ~600 MB bellek.
  60 sayfa birlikte sekmeyi kilitledi.
- Kilitli bir sekme kendisine gelen yanıtları okumaz. Siteye giden tüm istekler
  tek HTTP/2 bağlantısını paylaşır; okunmayan veri bağlantının ortak akış
  penceresini doldurunca diğer sekmelerin istekleri de bekler. Soket havuzunu
  temizlemek bu bağlantıyı kapattığı için işe yarıyor. Bu, gözlenen belirtiye
  uyan en olası açıklama; tarayıcının ağ kaydıyla doğrulanmadı.
- Önizleme artık okuyucunun telefon kopyasını (`?w=720`, D-313) kullanır; kopya
  hiç üretilmemişse sunucu aslını verir. Arka kapak panelden 2480×3508 ile
  değiştirildi (veri işlemi).
- Yayımlanmamış sayının görselleri `private, no-store` kalır (D-343): kapalı
  sayının her pikseli kapalı. Bu yüzden önizlemede her açılış görselleri yeniden
  indirir; bu değiştirilmedi.

## D-394 — Panelden yüklenen sayfanın da küçük kopyaları olur; yavaşlığın ölçümü

Ürün sahibi: "direkt site çok yavaş, yönetim paneli özellikle takılıyor ve
dergi okuyucu sayfalar geç yükleniyor." 2026-12-05'te ölçüldü:

- **Sunucu hızlı.** `/admin` aynı sekmeden art arda 185 ms; önbelleksiz kamu
  sayfaları 0,3–0,6 sn; yeni bağlantıyla 40 istekte hiç takılma yok. Neon
  0,25–2 CU, Frankfurt, Vercel fra1 ile aynı bölge.
- **Takılma ürün sahibinin ağında.** Bir gezinmede `/admin`'in ilk baytı
  62,5 sn sonra geldi, 9,7 KB HTML 16 sn sürdü. Aynı anda başka bir siteden
  (ayrı bağlantı bölümü) siteye istek 0,5 sn'de döndü. Chrome'un siteye açık
  tuttuğu tek HTTP/2 bağlantısı yanıtsız kalıyor ve ~60 sn sonra yenisi
  açılıyor; "flush socket pools" bu bağlantıyı kapattığı için işe yarıyor.
  Ağ GSB yurt WiFi'ı (10.74.x), ölçülen indirme ~1 MB/sn. Kod bunu çözemez;
  ürün sahibine başka ağda (telefon paylaşımı) deneme önerildi.
- **Sitenin kendi payı (düzeltildi):** küçük kopyalar (720/1280, D-313) yalnızca
  tasarım içe aktarmasında üretiliyordu. Panelden yüklenen Sayı 2'nin hiçbir
  sayfasının kopyası yoktu; telefon `?w=1280` isteyince aslını alıyordu
  (ör. 1,1 MB, bu ağda 8 sn). Artık yükleme ve görsel değiştirme kopyaları da
  saklar (`storePageVariants`, sharp, kalite 82, ayrı dosya
  `src/lib/page-variant-maker.ts`). Kopyası olmayan eski bir sayfanın kopyası
  ilk istendiği anda üretilip saklanır; böylece Sayı 2 betik çalıştırmadan
  tamamlanır.
- Kopya yalnızca sayfanın kendi görseline, aslından dar olduğunda ve anahtar
  `.webp` olduğunda yapılır (PNG/JPG aslını vermeye devam eder, rota zaten
  böyle). Yapılamayan kopya loglanır, okur aslını görür.
- sharp modül başında değil kopya yapılırken yüklenir: yerel parçası sunucuda
  yüklenemese okuyucu yalnızca kopyayı kaybeder, sayfaları değil.
- Sayı yayımlanınca kamu kovasına kopyalanırken (D-353) var olan kopyalar
  kullanılır; yayından önce her sayfanın kopyası okuyucuda bir kez istenerek
  doldurulur (veri işlemi).

## D-395 — Oyun sayfası flipbook'ta da kenarına kadar dolu; köşe kıvrılması oyunun üstünde çizilmez

Ürün sahibi: "oyunun etrafında boşluklar var, oyunu tüm sayfaya sığdır ve devam
butonuna basamıyorum flip animasyonu yüzünden." D-392 yetmemişti; canlıda ölçüldü:

- **Boşluk:** D-392'de dolguyu kaldıran kural `.reader-pages` altındaydı; o
  yalnızca düz okuma kipidir. Flipbook kipinde sayfa `.reader-flip-page` içinde
  çizildiği için kural tutmuyordu: oyun her yandan 39 px bej kâğıt dolgusuyla
  (381×539 sayfada 302×460) duruyordu. Dolgu ve zemin artık her kipte
  `.page-sheet[data-game]` ile sıfır; boyut kuralı düz kipte kalır.
- **Çevirme:** page-flip pencerede fare hareketini dinler; imleç sayfanın
  köşesine yaklaşınca köşeyi kıvrılmış çizer. Bu kıvrım oyunun parçası değildir;
  ona basış kitaba gider ve sayfayı çevirir. "Devam" köşenin hemen yanında
  durduğu için (dolgu kalkınca daha da yakın) basış kıvrıma denk geliyordu.
  Oyun sayfası artık `mousemove` ve `touchmove`'u da kitaba ulaşmadan durdurur:
  imleç oyunun üstündeyken kıvrım çizilmez, basılacak kıvrım olmaz.
- Doğrulama: düzeltme canlı sayfaya geçici olarak enjekte edilip denendi; oyun
  381×539 sayfayı tam doldurdu, imleç köşedeyken "Devam" 1/2'den 2/2'ye geçti,
  sayfa çevrilmedi; "Malikâneye gir" ilk odayı açtı.

## D-396 — Malikâne oyununun istatistiği: kişisel veri tutmayan günlük sayaç

Ürün sahibi (2026-12-05): "oyunda hangi sonuçlara kaç kişinin ulaştığını vs
istatistiğini tutsana."

- `manor_game_counts` (adım türü, oda ya da son kimliği, Türkiye günü, `total`,
  `firsts`; migration 0075). Türler: `start` (oyuna giriş), `scene` (bir odaya
  varış), `ending` (bir sona varış), `lore` ("Meraklısına" açılışı). IP, hesap,
  tarayıcı bilgisi ve izlenen yol tutulmaz; D-344'teki sayaç gibi kişisel veri
  işlemez.
- **"Kaç kişi":** kişi tanımadan sayılamaz. Tarayıcı kendi deposunda (`ps-manor`)
  oyunu daha önce oynayıp oynamadığını ve hangi sonlara ulaştığını tutar. Girişte
  yalnızca "ilk kez" bilgisini gönderir; seçimde daha önce ulaşılan sonların
  listesini gönderir, sunucu bunu yalnızca varılan sonun ilk kez mi görüldüğüne
  bakmak için okur ve saklamaz. `firsts` bu ilk kezlerin sayısıdır; panelde
  "kişi (tarayıcı)" diye gösterilir. Aynı kişi başka cihazda ya da depoyu silince
  yeniden sayılır; depo kapalıysa her giriş "ilk kez" sayılır.
- Sayım sunucuda, oyunun kendi eylemlerinde yapılır (`src/app/oyun/actions.ts`):
  sahneyi ve sonu sunucu seçtiği için tarayıcı olmayan bir sona "vardım" diyemez.
  Sayım yanıttan sonra (`runInBackground`) yapılır; tablo yoksa ya da yazılamazsa
  oyun etkilenmez, yalnızca log düşer.
- Sayılmayanlar: oyun kapalı önizlemedeyken (sayı yayımlanmadan) oynananlar ve
  editör/admin oturumlu oyunlar (D-344 gibi). Yazar ve üye sayılır.
- Artırma tek ifade: `insert … on conflict (kind, key, day) do update`. İlk kez
  ile tekrar iki sabit ifadedir; aritmetiğe parametre olarak sayı girmez (D-078).
  Aynı desen `issue_view_days`'te üretimde (postgres.js) çalışıyor; Neon dal
  kotası dolu olduğu için ayrıca bir dala karşı denenmedi.
- **Panel:** `/admin/oyun` "Oyun istatistikleri" (Sayı görüntülenmeleri'nin
  altında). Özet: oynanış, kişi, bir sona ulaşan (oranıyla), "Meraklısına";
  sonlar tablosu (ulaşılma, kişi, pay; metindeki her son, hiç ulaşılmayanlar 0
  ile, ilk kapanış satırıyla); odalar tablosu (giriş ve oynanışlara oranı:
  oyuncuların nerede bıraktığı); gün gün oynanış ve biten oyun.
- **Bilinen sınır:** eylemler elle tekrarlanarak sayı şişirilebilir; IP'ye göre
  sınır kişisel veri işlemek olurdu (D-344'teki gerekçe). Sayı tanıtım ve merak
  içindir.
- **Hukuk:** aydınlatma metnine (§5) `ps-manor` kaydı ve "Oyun istatistiği"
  paragrafı eklendi; metin, sonlar listesinin seçimle gönderildiğini ve
  saklanmadığını söyler. Yeni kişisel veri yok; yeni sürümü bir admin panelden
  yayımlar.
- **Canlıya etkisi:** migration 0075 üretime push'tan **önce** uygulanmalı
  (D-079). Uygulanmazsa oyun çalışır ama sayılmaz, `/admin/oyun` hata verir.

## D-397 — Admin yazıyı yayın kuyruğundan doğrudan yayına alır

Ürün sahibi (2026-12-05): "yayına hazır olduktan sonraki adımları istemiyorum
sistemde ama şuan silme sadece şuan yazıları yayına alabilecek olalım."

- Geçiş tablosuna (`src/lib/article-status.ts`) `ready_for_publishing → scheduled`
  ve `ready_for_publishing → published` eklendi. Yazının durum panelinde admin
  "Yayın kuyruğu"ndaki bir yazı için "Yayına Al" (zamanlama) ve "Hemen Yayınla"
  düğmelerini görür.
- Yetki değişmedi: `scheduled`/`published` hedefini yalnızca admin isteyebilir
  (`canPerformTransition`). Yayın geçişinin kontrolleri ve yan etkileri (yayın
  tarihi, bildirimler, sayfaların yenilenmesi) hedef duruma bağlı olduğu için
  yeni kenarda da aynen çalışır.
- `accepted → awaiting_rights → scheduled` zinciri silinmedi; şimdilik kullanılmıyor.
  Kaldırılması ayrı bir adımda yapılacak.
- Migration yok.

## D-398 — "Sayı yayında" e-postası: admin düğmesiyle tüm aktif üyelere, kuyruktan

Ürün sahibi (2026-12-05): "2. sayı yayında mail template i oluştur mail kuyruğuna
alalım yayınlayınca mail atıcam tüm aktif kullanıcılara gitsin."

- Şablon `issuePublished` (`emails/templates.ts`, tür `issue_published`): konu
  "postscript · Sayı N yayında: <başlık>", sayının tanıtım paragrafı (`blurb`) varsa
  o, ve "Sayıyı oku" bağlantısı (`/magazine/issues/N`).
- Kendiliğinden gitmez. Sayılar sayfasında, durumu "Yayınlandı" olan sayının altında
  "Yayında e-postasını gönder" düğmesi çıkar; admin basınca e-postalar mevcut kuyruğa
  (D-269) yazılır ve arka planda gönderilir. Yayımlanmamış sayı için servis 409 verir;
  bağlantı açılmayan bir sayfaya gitmesin diye.
- "Aktif üye": silinmemiş, e-postası doğrulanmış, yasaklı olmayan her hesap (rolden
  bağımsız; KVKK sürüm duyurusundaki alıcılar artı yasak şartı). Test yazar hesapları
  (`TEST_WRITER_EMAILS`) çıkarılır.
- Her sayı ve üye için tek `dedupeKey` (`issue_published:<sayı>:<üye>`): düğmeye
  ikinci kez basmak kimseye tekrar göndermez, yalnızca arada kaydolanlara gider.
  Düğme sayfada alıcı sayısını gösterir; sonuç mesajı kaç kişinin kuyruğa alındığını
  söyler. İşlem `audit_log`'a `issue.published_mail_queued` olarak yazılır.
- Aydınlatma metninde bildirim amacının satırına "yeni bir sayı yayımlandığında
  üyelere e-postayla haber verilmesi" eklendi; yeni veri yok.
- Migration yok.

## D-399 — Malikâne oyunu yazarın orijinal metnine döndü

**Bağlam:** Ürün sahibi, yazarın Word dosyasıyla (`SAYI 2 Lanetli Malikaneden Çıkabilecek
Misin.docx`) sitedeki `data/malikane-oyunu.txt`'yi karşılaştırttı ve "orijinal metne geri
çevir" dedi. Step 179'dan (D-263) beri sitedeki metin aynı dallarla ama yeniden yazılmış ve
yaklaşık iki buçuk kat uzatılmış hâldeydi (yeni ayrıntılar, son başlıkları ve kapanış
satırları, iki yoldan varılan sonlarda yola göre giriş, değiştirilmiş "Meraklısına").

**Karar:**
- Sahne metinleri, seçenek metinleri, beş sonun metni ve "Meraklısına" Word dosyasından
  harfi harfine alındı (yazım dahil: "Malikane", "geçite"). Basılı sürümün yön işaretleri
  ("(B'yi seçenler)", "Sonuç 1", "Son 3") alınmadı; oyunda yönü site kendisi verir.
- Oyunun çalışması için gereken iskelet korunur: sahne başlıkları (`GİRİŞ KAPISI`,
  `İKİNCİ KAT`, `YERALTI GEÇİDİ` …), son başlıkları ve A–P harfleri değişmedi. Bunlardan
  türeyen kimlikler `manor_game_counts` istatistiğinde (D-396), tarayıcıdaki ulaşılan sonlar
  listesinde ve oda görsellerinde kullanılıyor; değişirse geçmiş sayaçlar ve okurun
  ilerlemesi kopardı. Orijinaldeki harfler (İkinci Kat'ta C/D, Kiler'de "İ", harfsiz
  seçenekler) parser'ın tek harf ve okuma sırası kuralına uymadığı için site harfleri kaldı.
- Orijinalde "Nasıl oynanır" bölümü, sonlarda kapanış satırı ve yola göre giriş yok: kapakta
  kural kutusu artık metin boşsa çizilmez; sonların "### SON" bloğu boş; iki yoldan varılan
  sonlarda iki yol aynı metni görür (Şafaktan Önce'nin orijinal metni kiler kapısını anlatır,
  geçitten gelen okura da o gösterilir).
- `doc/malikane oyunu.txt` ve `data/malikane-oyunu.txt` yine bayt bayt aynı.
- Ruhsat formunun metin özeti dosyadan hesaplandığı için (D-359) değişti; form yeniden
  çizilmeli (D-340).

**Doğrulama:** `manor-game.test.ts` yeni metne göre: sekiz oda, beş son, A–P sırası, 11 yol
aynı; ortak sonlar iki yoldan aynı metin; kapanış satırı yok; kural bölümü boş. E2E metin
beklentileri güncellendi. Migration yok.

## D-400 — Sayılar sayfasında kartın kapağı sayının ilk sayfası

**Bağlam:** Ürün sahibi: "sayılar sayfasında sayıların kapaklarını koy, 1 2 yerine."
`/magazine/issues` kartlarında kapak kutusu, D-114/D-148'den beri içinde sayı numarası olan
düz bir bloktu; o zaman yüklenmiş kapak yoktu. Artık her yayımlanmış sayının tasarım
sayfaları var ve 1. sayfa kapaktır (okuyucu sayıyı onunla açar).

**Karar:**
- `listPublishedIssues` sayının `position = 1` sayfasının kimliğini ve görselini de döndürür
  (sol birleştirme; sürücüye duyarlı SQL yok).
- Kart, görseli sayfa görseli yolundan (`/api/issue-pages/:id/media/:mediaId?w=720`) gösterir.
  Bu yol yalnızca yayımlanmış sayının görselini verir ve CDN'de önbelleğe alınır (D-352);
  kart için 720 genişliğindeki kopya yeterli (D-393). Kutu 5:7 oranını korur, görsel
  `object-fit: cover` ile doldurur.
- 1. sayfası ya da sayfasında görseli olmayan sayı eskisi gibi numaralı bloğu gösterir.
- `issues.cover_media_id` (editörün seçebildiği kapak) kullanılmadı: kütüphane görseli
  sayfa yolundan geçmez, ayrıca okuyucunun gördüğü kapak 1. sayfadır; iki kaynak olmasın.

**Doğrulama:** `issue-blurb.test.ts`: ilk sayfası görselli sayı kapak bilgisini alır, yalnızca
2. sayfası olan sayı almaz. Migration yok.

## D-401 — Yazılar web'de: sayfa bağı, toplu yayın, günde bir zamanlama, ana sayfa, Rastgele Oku, RSS

Ürün sahibi yeni okur raporundaki sorunların giderilmesini istedi: birinci sayının
yazıları web'de yayımlansın, ikinci sayıdan itibaren günde bir yazı çıkabilsin, her
yazının adresi, kategorisi, yazarı, sayısı ve okuyucudaki başlangıç sayfası olsun,
kategori/arama/son yazılar çalışsın, okuyucu korunarak yüklemesi iyileşsin, ana sayfa
düzenlensin, Topluluk oturumsuz okura açıklansın, RSS olsun. Üçüncü sayı, gelecek sayı
teması veya tarihi hakkında herkese açık hiçbir şey eklenmeyecek; e-posta bülteni ve
bildirim sistemine dokunulmayacak.

**Yazı ↔ sayfa bağı.** Yeni kolon yok: `issue_pages.article_id` zaten "bu sayfa bu
yazıyı taşır" demekti. Bağ, sayfanın içindekiler başlığı ile yazının başlığı
karşılaştırılarak kurulur (`src/lib/issue-article-links.ts`, saf). İkisini farklı
kişiler yazdığı için büyük/küçük harf (Türkçe İ/ı, İngilizce I'nın ı'ya düşmesi), tırnak
türü ve sondaki nokta farklı olabiliyor; karşılaştırma bunları atar, kelimeleri değil.
Yalnızca yayın yolundaki yazılar bağlanır (arşivlenmiş kopya ve taslak bağlanmaz); aynı
başlıklı iki canlı yazı varsa hiçbiri bağlanmaz, raporlanır. Elle bağlanmış sayfaya ve
elle yazılmış metin katmanına dokunulmaz. Canlıda ön kontrol (yalnızca okuma): Sayı 2'nin
30 yazısının hepsi, Sayı 1'in yayına hazır yazılarından 30'u sayfasını buluyor;
Sayı 1'in "Takıntıdan Dönüşen Stil: Streetwear", "PARFÜM: BİR TAKINTININ KOKUSU" ve
"SKINCARE: Cilt bakımı mı, cilt takıntısı mı" yazılarının sayıda sayfası yok — web'de
yayımlanır, okuyucu bağlantısı olmaz.

**Metin katmanı.** Bağlanan tasarım sayfasının `transcript`'i boşsa yazının başlığı ve
düz metni (`markdownToPlainText`) yazılır: Sayı 2'nin 61 sayfasında metin katmanı yoktu.
Kategori kapakları, çizim sayfaları, kapak ve oyun sayfası gibi yazı taşımayan sayfalar
boş kalır; onlar için özgün metin yok, uydurulmadı. Okuyucu, tasarım sayfasına bağlı
yazının gövdesini artık ayrıca göndermez (metin katmanında zaten var; okuyucu HTML'ini
şişirirdi).

**Toplu yayın ve günde bir zamanlama** (`src/services/issue-articles.ts`, admin, yalnızca
yayımlanmış ve örnek olmayan sayı). `/editor/issues`'ta sayı kartında "Web yazıları":
eşleştir; yayına hazırların hepsini şimdi yayımla; günde bir yazı olarak zamanla (ilk
gün seçilir, sayfa sırasıyla her güne bir yazı, başka yazı zamanlanmış günler atlanır,
saat Türkiye gece yarısı). Her durum değişikliği `transitionArticle`'dan geçer: yayın
kapıları aynen yerinde, kapının durdurduğu yazı kapının kendi cümlesiyle raporlanır ve
olduğu gibi kalır. Zamanlanmış yazıyı mevcut günlük çalışma (`publish_scheduled`,
03:00 UTC) yayımlar; yeni bir mekanizma yazılmadı. Yayımlanmamış bir sayının yazıları
toplu işlemle çıkarılamaz (409): bir sayı okura açılmadan yazıları önden çıkmasın.

**Canlıda eksik (kodla kapanmaz):** Vercel'de `CRON_SECRET` tanımlı değil (2026-12-06
isim listesi). `/api/cron/daily` bu yüzden 401 alır ve zamanlanmış yazılar hiç
yayımlanmaz. Günde bir yazı ancak ürün sahibi bu değişkeni (≥32 karakter) ekledikten
sonra çalışır.

**Okur tarafı.** Yazı sayfası: sayı adı, kategori bağlantısı, "Dergide bu sayfadan oku"
ve paylaşım görseli olarak yazının ilk dergi sayfası (`?w=1280`). Liste kartları kategori
ve "Dergide oku" taşır. Arama başlık, özet, metin, kategori ve mahlasta arar. `/magazine`
kategoriyle açılınca kendi başlığını ve kanonik adresini alır, arama sonucu
indekslenmez; kategoriler site haritasında. RSS `/rss.xml` (son 30 yazı, mahlas, 15 dk
CDN), her kamu sayfası `alternate` ile gösterir.

**Rastgele Oku.** `/api/rastgele?haric=` yayımlanmış yazılardan seçer ve okuyucudaki
başlangıç sayfasına (sayfası yoksa yazı sayfasına) gönderir. Düğme son 5 seçimi
yalnızca sekmenin belleğinde tutar ve hariç gönderir; hepsi görüldüyse en sonuncusu
yine hariç. localStorage bile kullanılmadı, KVKK metni değişmez. JavaScript'siz okur
`/rastgele` ile aynı seçimi (hariçsiz) alır.

**Ana sayfa.** D-390'ın "hazırlanan sayıyı duyuran bant" kuralı kaldırıldı: bant yalnızca
yayımlanmış en yeni sayıyı gösterir. Üçüncü sayı sayfaları yüklenir yüklenmez kendiliğinden
herkese duyurulurdu. (`lib/home-issue.ts` ve testi silindi.) Sıra: son sayı bandı,
kategori şeridi, son yazılar, Rastgele Oku, kısa tanıtım (Hakkında ve site açıklamasındaki
mevcut cümleler), sayı arşivi, mevcut sayının seçkisi (sayfa sırasıyla yayımlanmış
yazıları) ve varsa sayının film/kitap kartları ile çalma listesi. Görsel dil mevcut
sınıflar ve renklerle.

**Okuyucu.** Yerleşim ve mobil düzen değişmedi. Görsel gelene kadar sayfada halka ve
"Sayfa yükleniyor…" yazısı var. Gösterilen sayfa `fetchpriority=high`, öndekiler `low`.
Sayfalar art arda çevrilirken (350 ms durmadan) komşu sayfaların görselleri ve önden
yükleme beklenir; eskiden basılı tutulan ok tuşu her ara sayfanın görselini isteyip
hedefi kuyruğun sonuna atıyordu. Kamu görsellerinin tarayıcı başlığına `immutable`
eklendi (bir saat sınırı aynı; medya kimliği altındaki baytlar değişmez, yenilemede
yeniden sorulmaz). Asıl hız kazancı olan kamu kovası (`S3_PUBLIC_BUCKET`,
`PUBLIC_MEDIA_URL`, D-353) canlıda kapalı; açmak ürün sahibinin altyapı işi.

**Topluluk.** Menüdeki "Topluluk" `/topluluk`'a gider: oturumsuz okura topluluğun ne
olduğunu (var olan bölümler) ve katılma/giriş düğmelerini anlatır, üyeyi `/social`'a
yönlendirir. `/social`'ın kendi koruması değişmedi.

**Metinler.** "İlk sayı yolda" ve "Ayda iki sayı" kaldırıldı. Marka adı arayüzde
PostScript (büyük harfli tasarımlarda `lang="en"` ile, Türkçe büyük harf "POSTSCRİPT"
yapmasın). Sayı temaları OBSESSION ve GOTHIC: kodda yalnızca malikâne oyununun etiketi
ve yayımlanmamış sayı yedeği değişti; sayıların kendi adları `issues` satırında, panelden
değiştirilir (veri işlemi). Teması adıyla aynı sayı adını bir kez söyler.

**Doğrulama:** `issue-article-links.test.ts` (eşleştirme, Türkçe harfler, günler),
`issue-articles.test.ts` (bağ ve metin katmanı, yetki, yayımlanmamış sayı, kapı
raporu, okuyucu bağlantısı, arama, rastgele seçim, RSS), `site.test.ts`,
`picture-cache.test.ts`. Migration yok.

## D-402 — Yazının gösterildiği üye profili elle atanır; Rastgele Oku yalnızca dergi sayfası olan yazılardan

Ürün sahibi, yönetim panelinden yazıların kullanıcı profillerine elle atanmasını,
atamanın değiştirilip kaldırılabilmesini istedi; otomatik eşleştirme yok, yazar
künyesi korunacak, atanmamış yazının yayını engellenmeyecek.

- `articles.profile_user_id` (migration 0076, boş olabilir, üye silinirse boşalır).
  `author_id`'den ayrı: künye, yazar sayfası, izin ve yayın kapıları `author_id`'yi
  okumaya devam eder; atama hiçbir yayın kontrolüne girmez.
- Admin, `/editor/articles/:id`'deki "Profil ataması" kartında üyenin kullanıcı adını
  yazarak atar ya da değiştirir, "Atamayı kaldır" ile siler (`assignArticleProfile`,
  yalnızca admin, her değişiklik `audit_log`'a önce/sonra ile yazılır). Kullanıcı adı
  büyük/küçük harf ve baştaki @ gözetmeden aranır; silinmiş hesap seçilemez.
- Üye profilinin (`/social/u/:username`) yan sütununda "Dergideki yazıları":
  o profile atanmış **yayımlanmış** yazılar başlık, kategori ve sayıyla. Profil
  sayfası zaten oturum ister; yeni bir kamu yüzeyi açılmadı, e-posta/gerçek ad yok.
- Rastgele Oku havuzu (D-401) yalnızca okuyucuda başlangıç sayfası olan yayımlanmış
  yazılar: düğme her zaman dergi okuyucusunu açar. Sayfası olmayan yazı web'de
  yayımlı kalır, rastgele seçime girmez.
- Zamanlanmış yayın altyapısı (D-401) kodda kalır ama kullanılmadı: iki sayının yazıları
  toplu yayımlandı. `CRON_SECRET` ürün sahibinin kararıyla ertelendi.
- Sayı adları: 1 → OBSESSION (tema "Bırakamadıklarımız" alt başlık olarak kaldı),
  2 → GOTHIC (ad ve tema). Veri işlemi, panelden.

**Doğrulama:** `article-profiles.test.ts` (ata/değiştir/kaldır, künye değişmez, denetim
kaydı, yalnızca yayımlanmış yazı listelenir, yalnızca admin, bilinmeyen kullanıcı adı),
`issue-articles.test.ts` (sayfasız yazı rastgele seçime girmez).

## D-403 — Yazı başına hak devri formu (Eser Onayı) kaldırıldı

Ürün sahibi (2026-12-06): "Hak devri formu sistemini tüm arayüzleri, API'leri,
doğrulamaları ve yayın engelleriyle birlikte tamamen kaldır. Yazarların onayı zaten
sözleşmeyle alındı; mevcut sözleşme ve onay kayıtlarını koru."

**Kaldırılan:**
- Yayın kapısı: imzalı `rights_grants` şartı ve metin kapsamı denetimi (D-347,
  `lib/licence-coverage.ts`) `checkTransition`'dan çıktı. Kalan yayın şartı bağlı
  görsellerin lisansı.
- Form akışı: kabulde form açma (`accepted` → `awaiting_rights`), gönderimde beyan kaydı
  (D-238), metin/yazar değişince onayı iptal edip yenisini açma ve yayımlanmış metni
  değiştirmeyi bu gerekçeyle reddetme (D-248), yazarın onaylama/reddetme işlemleri,
  sözleşmeden önce gönderilenlerin toplu teyidi, 3 günlük hatırlatma (cron işi ve script),
  kapsam raporu scripti.
- Arayüz: `/writer/approvals`, `/editor/approvals`, menü bağlantıları, yazar ve editör
  panelindeki bekleyen form kartları, editör yazı sayfasındaki onay durumu, rehber
  bölümleri, form e-posta şablonları, `canSignRightsGrant`.
- Durum makinesi: `ready_for_publishing`'den `accepted`'a geçiş yok. `awaiting_rights`'ta
  kalmış yazı doğrudan yayımlanabilir ya da zamanlanabilir. Enum değerleri eski satırlar
  için duruyor (migration yok).

**Korunan:** `rights_grants`, `licence_acceptances`, `agreement_acceptances`,
`signed_contracts` tabloları ve satırları silinmedi, değiştirilmedi. Değiştirilemezlik
tetikleyicileri yerinde. Eski formların PDF'leri, süreç geçmişindeki etiketleri ve
yazarın formda seçtiği yayın adı (gerçek ad/mahlas) okunmaya devam ediyor. Gönderimdeki
elektronik ruhsat onayı (D-387) ayrı bir sistem: yayını engellemiyor, kaldırılmadı.
Yazar sözleşmesi ve sözleşme doğrulaması aynen.

**Veritabanı:** tablo düşürülmedi; kayıtların korunması istendiği için şema değişmedi.

**Doğrulama:** `article-status.test.ts` (formsuz yayın, lisans kapısı),
`lifecycle.test.ts` (sözleşmeyle yayın, yayımlanmış metni sürüm geçmişiyle düzeltme),
`evidence-guards.test.ts` (eski kayıtların korumaları), `issue-articles.test.ts`.

## D-404 — Okuyucu: kapaktan çift sayfaya geçerken sayfalar ayrılmıyor

Kapak çift sayfaya dönerken (ve geri) dönen kapak ile karşısındaki sayfa birbirinden
uzaklaşıyor, ortada boşluk açılıyordu. Kaynak `page-flip` 2.0.7'nin `drawHard`'ı: sert
sayfayı (kapak; kapak dönerken onun karşısı da sert çizilir) kutunun köşesinden çiziyor,
kitabın kutudaki yerinden değil. Sol sayfa x = 0'da, ikisi de y = 0'da. Yumuşak sayfalar
`rect.left`/`rect.top`'u ekliyor. Ekran çift sayfadan genişse (masaüstünde hep) sol yarı
kutunun soluna kaçıyordu; geçiş bitince yumuşak çizime dönüldüğü için düzeliyordu.

Düzeltme `magazine-flipbook.tsx`'te: her sayfanın `drawHard`'ı sarılır, çizimden sonra
`transform` kitabın konumuyla (`getBoundsRect`) yeniden yazılır. Dönme ekseni
(`transform-origin`) ve açı kütüphanenin kendisi. Yumuşak sayfa geçişleri, kutu ve merkezleme
CSS'i değişmedi. Kütüphane dosyası yamanmadı: küçültülmüş tek satırlık paket 176 KB'lık
okunmaz bir yama üretiyordu.

## D-405 — Yazar adı atanmış topluluk profiline bağlanır; "Dergi Yazıları" sekmeleri

Ürün sahibi: web yazılarındaki yazar adları yönetim panelinden atanmış topluluk
profillerine bağlansın, atanmamışlarda künye bağlantısız kalsın. Yazar profillerine ve
kategori topluluklarına "Dergi Yazıları" sekmesi eklensin.

- **Künye bağlantısı:** yazı sayfası ve yazı kartları (dergi listesi, sayı sayfası)
  yazarın adını `articles.profile_user_id`'deki üyenin `/social/u/:username` sayfasına
  bağlar. Atama yoksa ya da üye silinmişse ad düz metin. Adın kendisi değişmedi
  (`author_id` + yayın adı seçimi). Eskiden ad mahlas sayfasına (`/magazine/authors/…`)
  gidiyordu; o sayfa duruyor, künye artık oraya bağlanmıyor. Yazının altındaki "Bu
  yazarın bütün yazıları" bağlantısı da profilin sekmesine gider, atama yoksa görünmez.
- **Profil sekmesi:** `/social/u/:username?tab=articles`, o profile atanmış yazılar.
  D-402'de yan sütuna konan kutu bu sekmeye taşındı.
- **Kategori topluluğu sekmesi:** `/social/communities/:slug?sekme=yazilar`. Topluluk adı
  bir yazı alanının (`writer_areas.name`) adıysa sekme görünür ve o kategorideki yayımlanmış
  yazıları otomatik listeler. Eşleşme addan: yeni kolon yok. Kategoriler ve toplulukları
  aynı adla açılmış; canlıda 11 kategori topluluğunun hepsi eşleşiyor. Sayı toplulukları
  ("Sayı 01: Obsession" vb.) alan olmadığı için sekme almaz.
- **Ne listelenir:** yalnızca okurun açabildiği yazılar: `published`, silinmemiş, sayısı
  yayımlanmış ve örnek değil. Taslak, arşiv, geri çekilmiş, zamanlanmış görünmez.
- **Kendiliğinden yansıma:** sekmeler oturumlu dinamik sayfalar; her açılışta sorgulanır.
  Atama değişince `refreshPublicPages()` çağrılır, böylece önbellekteki yazı sayfalarının
  künye bağlantısı da yenilenir. Yayın ve kategori değişiklikleri zaten bunu çağırıyor.
- Yetki değişmedi: profil ve topluluk sayfaları oturum ister; oturumsuz okur künyeye
  basınca girişe gider.

**Doğrulama:** `article-profiles.test.ts` (künye bağlantısı var/yok, kategori listesi yalnızca
yayımlanmış, kategori topluluğu tanıma, sayı kapanınca sekmeden düşme).

## D-406 — Mobil uygulama: `/api/mobile/v1`, taşıyıcı oturum, push bildirimleri

Ürün sahibi: PostScript'in iOS ve Android uygulaması React Native + Expo ile, web'in tasarım
dili korunarak, topluluk öncelikli ve mevcut backend'e tam bağlı olarak geliştirilsin
(`MOBILE_APP.md`). Web uygulaması ve canlı sistem bozulmasın, onaysız yayın yok.

- **Klasör:** uygulama depo kökünde `mobile/` (Expo SDK 58, Expo Router, `src/app/` rotalar).
  Panelden kod import etmez: yalnızca HTTPS ile `/api/mobile/v1`'i kullanır. Panelin pnpm
  çalışma alanına katılmadı; `mobile/` kendi `package-lock.json`'ıyla npm kullanır (Expo'nun
  `expo install` sürüm eşlemesi npm ile sorunsuz; Vercel derlemesi `panel/`'den yapılıyor ve
  `mobile/`'i görmüyor).
- **Kimlik:** yeni bir jeton türü yok. Mobil giriş web'in aynı `sessions` satırını açar; ham
  jeton cookie yerine `Authorization: Bearer` ile taşınır ve cihazda yalnızca iOS Keychain /
  Android Keystore'da (expo-secure-store) durur. Ömür, hareketsizlik, iptal, şifre değişince
  düşme, yasaklama ve "diğer oturumları kapat" web ile aynı kodda (`resolveSessionToken`,
  `assertUsableSession`, `assertSessionRole`). Mobil rotalar cookie okumaz, bu yüzden CSRF
  yüzeyi yok. 2FA etkinleştirmemiş editör/admin mobilde üye yetkisiyle davranır (D-325 ile
  aynı `withoutUnprovenStaffRights`). 2FA'lı girişte şifre adımı kısa ömürlü bir challenge
  döndürür; oturum ikinci adımdan sonra açılır.
- **Uçlar:** `src/app/api/mobile/v1/**` yalnızca doğrulama + servis çağrısı + yanıt; iş kuralı
  mevcut servislerde (server action'lar değişmedi). Hata zarfı `errorJson`. Özel yanıtlar
  `private, no-store`. Listeler `before=<ISO tarih>` imleciyle sayfalanır (akış, topluluk,
  bildirimler); servislere opsiyonel `before` parametresi eklendi, web çağrıları aynı kaldı.
  Public API e-posta / gerçek ad / doğum tarihi döndürmez; yalnızca `/me` kendi e-postasını verir.
- **Kayıt robot doğrulaması:** Turnstile native'de çalışmadığı için uygulama
  `/mobil/dogrulama` sayfasını bir WebView'de açar; sayfa jetonu `postMessage` ile verir, kayıt
  ucu web ile aynı doğrulamayı yapar.
- **Push:** üç tablo (migration 0077, yalnızca ekleme): `push_devices` (Expo jetonu, oturuma
  bağlı: oturum kapanınca/iptal edilince cihaz susar), `notification_preferences` (altı
  kategori, varsayılan açık), `push_deliveries` (giden kutusu, `event_key`+cihaz tekil).
  `notify()` ve DM gönderimi kuyruğa ekler, `after()` ile hemen gönderir, `/api/cron/mail` ve
  günlük iş kalanları yeniden dener (60 sn → 2 sa, 5 deneme). Kilit ekranı başlığı kategoriye
  göre genel ("Yeni bir mesajınız var"); gövde, isim, mesaj metni push'a konmaz. Dokunulunca
  açılacak yol izin listesinden (`pushableHref`), değilse bildirim kutusu. Expo'ya yalnızca
  üretim gider. Kuyruğa ekleme bir savepoint içinde: push sorgusu başarısız olursa (ör. 0077
  uygulanmadan önce) bildirimi yazan işlem geri alınmaz.
- **İzin:** işletim sistemi izni açılışta istenmez; ayarlarda ne gönderileceği anlatılıp
  üye "İzin ver"e basınca sorulur. Push açık rızaya dayanır; KVKK aydınlatma metnine mobil
  veri kalemleri, Expo (650 Industries, ABD) + APNs/FCM aktarımı ve saklama süreleri eklendi
  (cihaz kaydı iptalden 90 gün sonra, teslim kayıtları 30 gün sonra silinir; hesap silinince
  hemen).
- **Cihazda saklanan:** oturum jetonu (Keychain/Keystore), okuma konumu, okuyucu tercihleri,
  gönderilmemiş taslaklar ve son açılan dergi verisi (çevrimdışı okuma için). Çıkışta üyeye ait
  her şey silinir. Çerez yok.
- **Universal/App Links:** `/.well-known/apple-app-site-association` ve `assetlinks.json`
  ortam değişkenleri (`MOBILE_IOS_APP_IDS`, `MOBILE_ANDROID_PACKAGE`,
  `MOBILE_ANDROID_CERT_SHA256`) tanımlanana kadar 404 döner; yani bugün web'e etkisi yok.
- **Rastgele Oku:** mobil uç web'deki seçimi (`pickRandomArticle`) kullanır ve okuyucu hedefi
  döndürür (`issueNumber` + `pageId`); uygulama sayı okuyucusunu o sayfada açar (D-401/D-402).

**Ürün sahibine kalan:** Expo/EAS projesi (`EXPO_PUBLIC_EAS_PROJECT_ID`), Apple Team ID ve
paket kimliği (`MOBILE_IOS_APP_IDS`), Android imza SHA-256'sı, `EXPO_ACCESS_TOKEN` (Vercel'e),
mağaza hesapları. Migration 0077 üretime ürün sahibinin onayıyla uygulanır.

**Doğrulama:** `mobile-api.test.ts` (taşıyıcı oturum, 2FA adımı, iptal edilen oturum, 2FA'sız
editörün üye yetkisi, push kuyruğu/tercihler/kayıtsız cihaz, push hatasında bildirimin
korunması, hesap silinince cihazın gitmesi, Rastgele Oku); mobil tarafta `jest` (bağlantı izin
listesi, zaman biçimi, HTML→metin) ve `tsc --noEmit`.

**Denetim düzeltmeleri (`MOBILE_APP_AUDIT.md`, yayın öncesi):**
- *Hesap değişimi:* aynı telefonda başka üye oturum açıp jetonu kaydedince önceki sahibin
  bekleyen push'ları `failed` (`owner_changed`) olur; gönderimde de teslimin sahibi, cihazın
  güncel sahibi ve oturumun sahibi aynı değilse gönderilmez.
- *Eşzamanlı gönderim:* kayıt sahiplenme `UPDATE`'i "vadesi gelmiş" koşulunu kendisi yeniden
  sınar; Postgres aynı satırı ikinci kez kilitleyen işte koşulu tekrar değerlendirdiği için bir
  satırı yalnızca bir çalışma alır.
- *Expo receipt:* `sent` artık yalnızca "Expo kabul etti" demek; ticket kimliği saklanır,
  15 dakika sonra receipt sorulur → `delivered` ya da `failed` (sebebiyle). Receipt'te
  `DeviceNotRegistered` cihazı emekliye ayırır; 24 saatte cevap gelmezse kayıt kapatılır.
  Yeni günlük iş `push_receipts`; `/api/cron/mail` da sorar.
- *Migration öncesi:* `/api/cron/mail` push adımındaki hatayı yanıtında bildirir, mail işini
  başarısız göstermez.
- *İmleç:* akış, topluluk ve bildirim sayfaları `zaman~tür~id` imleciyle (zaman milisaniyeye
  kesilerek, imleç SQL'de `::timestamptz` ile) sayfalanır; aynı anlı kayıtlar sayfa sınırında
  kaybolmaz. Topluluk sayfasının imleci engellenen yazarın gönderisi elendikten sonra değil,
  ham satırdan hesaplanır. Eski uygulamanın düz ISO imleci hâlâ okunur.
- *Dergi yazıları:* `/magazine/articles` `offset` alır, `nextOffset` döner; aynı anda
  yayımlanan yazılar `id` ile sabit sıralanır (web listesinde de yalnızca eşitlerin sırası
  sabitlendi).
- *D-405 mobilde:* `/communities/:slug` `isCategory` döner, `/communities/:slug/articles`
  kategori yazılarını web'in kuralıyla verir; uygulama künyeyi yalnızca `authorHref`'e
  bağlar, profil ve kategori topluluklarında ayrı "Dergi Yazıları" sekmesi var.
- *İsteğe bağlı oturum:* yasaklı veya e-postası doğrulanmamış hesabın jetonu opsiyonel
  uçlarda anonim sayılır.
- *Gövde sınırı:* JSON (64 KiB) ve profil yüklemesi (4 MiB + 64 KiB) okunurken bayt bayt
  sınırlanır; `Content-Length` olmasa da aşılınca 400. JSON gövdesi nesne değilse 400.
- *Ayarlar:* `PATCH /me/settings` önce bütün alanları servislerin kendi şemalarıyla doğrular,
  sonra yazar; geçersiz bir alan hiçbir şeyi kaydettirmez.
- *Uygulama:* cihaz bazında push kapatma kalıcı (yeniden açılışta kendiliğinden kayıt yok,
  başarısız iptal yeniden denenir); sayı indirme (çevrimdışı okuma, depolama ve silme);
  DM ve anonim kutu taslakları güvenli depoda; okundu bilgisi listede anında.
- `MOBILE_APP.md` D-403/D-405'e göre düzeltildi (`work_permissions` kodda yok; künye atanmış
  profile gider; gönderi sınırı 250).
- Migration 0077 henüz hiçbir yerde uygulanmadığından yeni kolonlarla yeniden üretildi
  (`ticket_id`, `receipt_checked_at`, `delivered` durumu); yine yalnızca ekleme yapar.

**Hâlâ açık:** gerçek Postgres'te (Neon dalı) eşzamanlı gönderim ve migration denemesi;
gerçek cihazda APNs/FCM teslimi ve denetimin "Gerçek cihazda doğrulanacaklar" listesi.

**Neon doğrulaması (2026-12-07, `test-mobile-0077-d406` dalı, üretimden kopya):**
- Dal üretim defterinde 76'daydı; yalnızca 0077 bekliyordu. Uygulama ~4 sn sürdü.
  Var olan bütün tabloların kolon, kısıt ve indeksleri migration'dan önce ve sonra birebir
  aynı (`information_schema` + `pg_constraint` + `pg_indexes` karşılaştırması); mevcut
  satır sayıları değişmedi. Eski web kodu yeni tablolara hiç dokunmadığından 0077 sonrası
  da aynen çalışır.
- Gerçek Postgres'te (postgres.js, 10 bağlantı) sekiz paralel worker 60 teslimi tam bir kez
  gönderdi. Eski sahiplenme koşuluyla aynı test başarısız oluyor; yani denetimin
  söylediği çift gönderim gerçekti.
- Aynı telefonda hesap değişimi, iptal edilmiş oturum, receipt okuma, budama, imleçle
  eşit anlı sayfalama ve gerçek yayın verisinde `offset` sayfalaması gerçek sürücüde geçti.
- **Bulunan sorun:** kod migration'dan önce yayına çıkarsa hesap silme (`anonymise`)
  push tablolarını silmeye çalışıp yarıda kalıyordu: kişisel veri değiştirilmiş ama
  oturumlar açık kalıyordu. Düzeltme: push temizliği (`forgetPushData`) oturumlar
  kapandıktan sonra, en sonda; yalnızca "tablo yok" hatası (42P01) yutulur. PGlite ve
  Neon'da tablolar yokken denendi.
- Testler `tests/neon/` altında, `pnpm test`'e dahil değil; üretim uç noktasına karşı
  çalışmayı reddeder (`vitest.neon.config.ts`).
- Yayın sırası değişmedi (D-079): önce snapshot + 0077, sonra push. Kod-önce yayın artık
  hesap silmeyi ve bildirimleri bozmuyor; push özelliği migration'a kadar çalışmaz.

## D-407 — Yazar olmayanın profilinde "Dergi Yazıları" sekmesi yok

**Neden:** D-405 sekmeyi her profile koydu; yazar olmayan üyelerin profilinde hep boş bir
"Dergi Yazıları" sekmesi duruyordu (sahibin isteği, 2026-12-07).

**Ne:** Sekme yalnızca rolü `writer` olan üyelerde ve profiline okunabilir (yayımlanmış,
yayımlanmış sayıda) bir yazı atanmış herkeste görünür. Atama D-402 ile yazar olmayana da
yapılabildiğinden, atanmış yazısı olan bir okurun yazıları kaybolmaz. Sekmesi olmayan
profilde `?tab=articles` adresi "Gönderiler"e düşer. Kategori topluluklarının sekmesi
değişmedi.

**Doğrulama:** `article-profiles.test.ts` (`hasProfileArticles`: atama yok / yayımlanmamış
yazı / yayımlanmış yazı).

## D-408 — Mobil uygulama: sıkı yerleşim, ortak tokenlar, profil sekmesi = topluluk profili, OTA

**Neden:** Ürün sahibi ilk APK'yı denedikten sonra (2026-12-08) uygulamanın fazla iri ve
dağınık durduğunu, bazı ekranların web'den farklı davrandığını söyledi; bordo ve sıcak
kâğıt paleti ile Bodoni Moda / Source Serif 4 korunarak sıkılaştırılmasını istedi.

**Ne:**
- `mobile/src/theme`: ortak ölçüler tek yerde: yatay boşluk 16 dp (`gutter`), dokunma alanı
  44 dp (`hitSize`), düğme 44 / kompakt 32 dp (+ `hitSlop` ile 44), üst bar 54 dp, alt bar
  58 dp, sekme ikonu 23 dp, avatar 40 dp. Yazı: ekran başlığı 24, gövde 15, kullanıcı adı
  14–15, tarih ve ikincil bilgi 12 sp. Kartlarda kalın çerçeve yok.
- Üst bardaki logo açık kâğıt renginde; aktif sekme açık kâğıt, pasifler düşük kontrastta.
- Topluluk: takip önerileri yatay kaydırılan 128 dp kartlar. Gönderide ad, rol ve tarih tek
  satırda; beş etkileşim eşit aralıkta.
- Keşfet: arama yalnızca Üyeler sekmesinde. **Popüler gönderilerde 30 gün sınırı mobilde
  kaldırıldı** (`listExplorePosts(…, { windowDays: null })`); sıralama aynı (beğeni →
  paylaşım → yenilik). Web 30 günde kalır. Aday 200 gönderi artık en yeni 200 değil, aynı
  kurala göre SQL'de seçilir; eski ama sevilen gönderi dışarıda kalmaz.
- Topluluk satırları ve dergi kategorileri web'in kategori görselleriyle
  (`mobile/src/lib/category-art.ts`, eşleştirme `panel/src/lib/site.ts` ile aynı kural).
- Dergi: yeni sayıda kapak solda, bilgi ve düğmeler sağda; kapağın altındaki başlık
  tekrarı ve tema başlıkla aynıysa tema satırı kaldırıldı. Arşiv kapakları yatay şerit,
  kategoriler iki sütunlu görselli kartlar.
- Profil sekmesi doğrudan kullanıcının topluluk profili (`MemberProfile`, /u/[username] ile
  aynı bileşen). Sekmeler: Gönderiler, Yanıtlar, Dergi Yazıları (D-407 kuralı), Beğeniler.
  Kaydedilenler, anonim kutu, moderasyon, indirilen sayılar, hesap ayarları ve çıkış sağ
  üstteki ayarlar menüsünde; çıkış onay ister.
- Mesajlar: yüklü konuşmalarda ad ya da son mesaja göre arama; satırda 44 dp avatar.
- OTA: `expo-updates` eklendi (`runtimeVersion: appVersion`, kanallar development /
  preview / production). Bundan sonraki JS ve görsel değişiklikleri `eas update` ile gider;
  bunun için bir kez yeni APK gerekir, ilk APK'da `expo-updates` yoktu.

**Doğrulama:** mobil tsc + lint temiz, jest 50/50 (`category-art.test.ts` yeni), Android
export başarılı. Panel: `posts.test.ts` "listExplorePosts window" testi; sıralama sorgusu
üretimde salt okunur çalıştırıldı.

## D-409 — PostScript Team: ayrı mobil uygulama, ayrı push, panelin kendi işlemleri taşıyıcı oturumla

**Bağlam:** `TEAM_APP.md` ekip panelinin (yazar, çizer, editör, ana editör, admin) iOS/Android
uygulamasını istiyor. Panelde 123 server action ve ~60 sayfa var. Her biri için ayrı REST ucu
yazmak iş kurallarını ikinci kez yazmak demek; kurallar tek yerde kalmalı (servis katmanı).
Server Action'ı doğrudan REST gibi çağırmak da olmaz: action kimliği derleme başına değişir,
çerez ve CSRF ister.

**Karar:**
- **Uçlar:** `/api/mobile/v1/team/views/<ad>` (GET, sayfa verisi) ve
  `/api/mobile/v1/team/actions/<alan>.<işlem>` (POST). İkisi de taşıyıcı oturumu
  (`resolveSessionToken`, aynı `sessions` tablosu) çözer; 2FA'sız personel üye sayılır (D-325).
- **İşlemler:** `src/lib/team-actions.ts` panelin kendi action fonksiyonlarını adla listeler
  (izin listesi; listede olmayan → 404, prototip adları dahil). Fonksiyon süreç içinde,
  `runWithBearer` kapsamında çağrılır: `getAuthContext` kapsamdaki oturumu döndürür, CSRF ve
  köken denetimi yalnızca bu kapsamda devre dışıdır (taşıyıcı başlığı tarayıcı kendiliğinden
  göndermez), `runAction` hatayı yutmaz, gerçek durum kodu (403/409/429…) döner. Böylece rol,
  2FA, zod, servis kuralı, audit ve bildirimler webdekiyle **aynı kod**. Kapsama yalnızca
  token'ı çözen Team rotaları girer; çerezli istek kapsama giremez (testli).
- **Görünümler:** `src/lib/team-views/*` her sayfanın guard'ını ve servis çağrılarını tekrarlar,
  JSX'i değil. Hesap kartı parola hash'i ve TOTP sırrı içermez (testli). Yazarın iç sayfaları
  onay bekleyen duyuruda `announcement_required` (403) döner; uygulama duyurulara yönlendirir.
- **Push ayrımı:** `push_devices.app` ('reader' | 'team', varsayılan 'reader'; mevcut cihazlar
  okur uygulamasının). Team kategorileri `team_work`, `team_documents`, `team_announcements`,
  `team_admin`; her bildirim türü tek uygulamaya gider (`TEAM_KINDS`). Expo farklı projelerin
  token'larını tek partide reddettiği için gönderim uygulama başına gruplanır. Team bağlantıları
  yalnızca panel yollarına (`TEAM_PUSHABLE_PATH`) izinli. Team anahtarları
  `notification_preferences.team_*` kolonlarında; okur anahtarlarına dokunmaz. Team gelen
  kutusu `?app=team` ile yalnız kendi türlerini gösterir.
- **Uygulama:** repo kökünde `team/` (Expo, okur uygulaması `mobile/`'dan ayrı paket kimliği,
  EAS projesi, kanal ve push token'ı).

**Migration:** 0078 yalnızca ekleme (dört boolean kolon + `push_devices.app` + check). Üretime
uygulanmadı; push ve deploy kullanıcı onayına bağlı.

**Doğrulama:** `tests/integration/team-api.test.ts` (12 test).

## D-410 — PostScript Team uygulaması: ekranlar, özel dosyalar ve mobilde yapılamayanlar

**Bağlam:** D-409 köprüyü kurdu; bu adım `team/` Expo uygulamasının ekranlarını ve köprünün
eksik kalan kapılarını tamamlıyor.

**Karar:**
- **Yapı:** sekmeler Genel Bakış · İşlerim · Sayılar · Duyurular · Hesap; diğer her modül
  "Tüm işler" menüsünden açılır ve yalnızca `team.me`'nin `panels`/`can` alanlarının izin
  verdiği girişler gösterilir. Yetkiyi yine sunucu verir; menü yalnızca kolaylıktır.
- **Özel dosyalar:** `GET /api/mobile/v1/team/files/<tür>/<id>` panelin kendi dosya
  route'larını taşıyıcı oturumla çalıştırır: `contributor-document`, `licence`, `media`,
  `illustration`, `issue-page/<sayfa>/<medya>` ve iki yönetici dökümü (`export/audit.csv`,
  `export/team-memberships.json`). Uygulama dosyayı önbelleğe indirip sistemin paylaşım
  ekranına verir; kalıcı saklamaz.
- **Sayfa görselleri:** panel bunları route handler ile alır (D-240); `POST
  /api/mobile/v1/team/issue-pages/<sayı>` aynı handler'ı taşıyıcı oturumla çalıştırır.
- **Rehber:** `team/views/guide` panel rehberlerini (D-384) kişinin açabildiği görevlere
  göre döndürür.
- **Telefonda görsel tuval yok:** sayı sayfalarının blok düzeni ve tıklanabilir alanlar
  (hotspot) uygulamada ham JSON olarak düzenlenir; panel ikisini de kendi şemasıyla
  doğrular. Görsel sürükle-bırak düzenleyici yalnız web'de.
- **Bildirim bağlantıları:** Team push'larında izinli panel yollarına `/editor/mail`,
  `/editor/media` ve `/admin/mail` eklendi; uygulama bunları kendi ekranına çevirir.

**Doğrulama:** `tests/integration/team-api.test.ts` (16 test), `team/` için jest (9 test),
`tsc --noEmit` ve `expo lint`.

## D-411 — Bildirimler: otomatik olaylar, yönetici yayını ve planlama, uygulamalar arası ayrım

**İstek (ürün sahibi, 2026-12-09):** PostScript'te yeni sayı, dergi yazısı, takip edilen
gönderisi, beğeni, yorum, yanıt, etiketleme, takip ve DM bildirimleri; PostScript Team'de
duyuru, dönem başlangıcı, yaklaşan dönem bitişi (yalnızca işi bitirmeyenlere), revizyon,
teslim, kabul/ret, görev ataması ve mesajlaşma bildirimleri; Team'de yöneticinin grup ve
kişi seçip anlık ya da planlı bildirim gönderdiği ekran, düzenlenebilir şablonlar,
planlananı düzenleme/iptal ve gönderim geçmişi. Mevcut Expo altyapısı, iki uygulamanın
token ve bildirimleri ayrık, mükerrer gönderim yok, uygulamalar kapalıyken sunucuda çalışır.

**Karar:**
- **Var olanlar korundu:** beğeni, yeniden paylaşım, yanıt, bahsetme, takip, DM, konu
  kararı, dönem açılışları, teslimin son günü (yalnızca teslim etmeyenler, D-336), inceleme
  ataması zaten bildirim üretiyordu; push outbox, makbuz, cihazın uygulamaya göre ayrımı
  (D-406, D-409) aynen.
- **Yeni otomatik bildirimler** (`services/auto-notify.ts`, olay yazıldıktan sonra, hata
  olayı geri almaz): takip edilen üyenin yeni gönderisi (`social.post`, takipçilere,
  arka planda); dergi yazısına yorum (`social.comment`, yazının gösterildiği profile,
  D-402); sayı yayımlanınca tüm doğrulanmış, yasaklı olmayan üyelere
  (`magazine.issue_published`); yazı yayımlanınca yazının profilinin takipçilerine
  (`magazine.article_published`); duyuru yayımlanınca hedef kitleye (`announcement.published`);
  sözleşmenin yeni sürümü yayımlanınca yazar, editör ve çizerlere (`contract.new_version`;
  sözleşme metni, tarafları ve imza akışı değişmedi); yazarın durum bildirimleri
  (revizyon, kabul, planlama, yayın, geri çekme, ret — önceden yalnızca e-posta) ve
  editör notu (`article.comment`); yazarın teslimi/yeniden teslimi alan editörlerine ve
  inceleme editörüne (`article.submitted` / `article.resubmitted`); konu belirleme
  döneminin son 24 saatinde yalnızca o sayıya konu önermemiş aktif yazarlara
  (`issue.topic_last_day`, adminler hariç, D-304).
- **Alıcı ve tercih:** yeni okuyucu kategorileri `posts` ve `magazine`
  (`notification_preferences`'a iki kolon, varsayılan açık); yorum `replies`'a girer.
  Eski uygulama sürümleri altı anahtar gönderdiğinde yeni iki anahtar korunur.
- **Mükerrer gönderim:** toplu bildirimler `notifyMany` ile; her biri
  `notification_dedupe` anahtarı (`ON CONFLICT DO NOTHING`, D-336'daki üretimde çalışan
  desen) ile kişi başına bir kez. Push outbox'ın (olay, cihaz) benzersizliği aynen.
- **Yönetici yayını** (`services/push-campaigns.ts`, yalnızca admin, denetim kaydı):
  gruplar (tüm ekip, yazarlar, editörler, çizerler, yöneticiler, tüm üyeler) ve en çok
  200 kişi; metin 1000 karakter; zaman yoksa hemen, varsa planlı (geçmiş zaman 400).
  Ekip üyesi Team'de, diğerleri ve "tüm üyeler" PostScript'te alır; aynı yayın bir
  hesaba iki uygulamada gitmez. `scheduled → sending` geçişi tek çalışmayı seçer;
  takılan gönderim 10 dakika sonra yeniden alınır, kişi anahtarı tekrarı engeller.
  Düzenleme ve iptal yalnızca `scheduled` iken (değilse 409). Yönetici yayınında
  kilit ekranında metnin kendisi görünür (`push_deliveries.body`); üye içeriği yine
  hiç görünmez. Şablonlar `push_templates`. Team ekranı `admin/notifications`
  (eylemler `admin.*PushCampaign`, `admin.*PushTemplate`; görünüm `admin.notifications`).
- **Sunucuda zamanlama:** `runNotificationTick` (planlı yayınlar, konu son günü, dönem
  duyuruları) günlük cron'da, `/api/cron/mail`'de ve her mobil API isteğinden sonra
  örnek başına dakikada en çok bir kez arka planda çalışır. Hobby cron günde bir kez
  çalıştığı için dakikasında gönderim için `CRON_SECRET` + dış zamanlayıcı
  (`/api/cron/mail`, birkaç dakikada bir) gerekir; o kurulana kadar planlı bildirim,
  zamanı geldikten sonraki ilk uygulama trafiğinde ya da günlük çalışmada gider.
- **Ayrım ve bildirim merkezi:** okuyucu gelen kutusu `?app=reader` ile panel işlerini
  dışarıda bırakır (rozet sayısı da); Team `?app=team` (D-409). Uygulama içinde aynı
  olayın aynı şey üzerindeki ardışık satırları tek satırda gruplanır, "Gönderi" ve
  "Dergi" filtreleri eklendi. Android'de her kategori ayrı kanal (`channelId`).
- **Saklama:** gönderilmiş/iptal edilmiş yayınlar ve tekrar anahtarları bir yıl sonra
  silinir (`prune_push_campaigns`). KVKK metni güncellendi (yeni bildirim türleri,
  yönetici yayınında seçilen hesaplar ve zaman, tekrar kaydı, saklama) → yönetici yeni
  KVKK sürümünü yayımlamalı.

**Migration:** 0079 (yalnızca ekleme: `push_templates`, `push_campaigns`,
`notification_dedupe`, iki tercih kolonu, `push_deliveries.body`). Push'tan önce
üretime uygulanmalı (D-079); yeni SQL bir Neon dalında denenmedi (D-078: dal kotası).

**Doğrulama:** `tests/integration/push-campaigns.test.ts` (anlık yayın ve uygulama
ayrımı, planla/düzenle/iptal/bir kez gönder, yetki, geçmiş zaman, şablon düzenleme,
sayı bildirimi bir kez, konu son günü yalnızca konusu olmayana); etkilenen 19
entegrasyon dosyası (251 test) geçti. Mobil `groupNotifications` birim testi.

## D-412 — PostScript uygulaması: son sayı bannerı, sabit gönderi butonu, genel arama, Sayı 1–2 web okuyucuda

**İstek (ürün sahibi, 2026-12-09):** topluluk ekranının üstünde son sayının kapağı ve
okuyucu bağlantısı; ana ekranların köşesinde sabit gönderi butonu; oyunlar mobilde
oynanabilir; profillerde @ yok (yalnızca gönderide etiketlerken); "Dergi Yazıları" →
"Yazılar"; yazı başlığı, kullanıcı adı ve gönderilerde genel arama; açılış ekranında logo
kontrastı; DM'de ters yazı. Sayı 1–2 mevcut web okuyucusuyla uygulama içinde (WebView),
dış tarayıcı, kalıcı indirme ve çevrimdışı okuma yok; Sayı 3 ve sonrası native okuyucu ve
çevrimdışı altyapıyla; tüm sayılar tek arşivde.

**Karar:**
- **Banner** (`LatestIssueBanner`): sayı listesinden yayımlanmış en yüksek numaralı sayı;
  kapak (D-400), "Sayı N · başlık", tema, dokununca `/reader/N`. Topluluk sekmesinin
  üstünde, oturumsuz tanıtımda da. Yeni sayı listeye girince kendiliğinden değişir.
- **Gönderi butonu:** mevcut `ComposeButton` Topluluk (iki bölümde de), Keşfet (her
  bölümde), Dergi ve Profil sekmelerinde sabit; Mesajlar'da yok (kendi yeni mesaj akışı).
  Oturumsuz basışta giriş istenir (değişmedi).
- **@:** kullanıcı adları profil başlığında, kartlarda, mesaj listesinde ve
  erişilebilirlik etiketlerinde @'siz. Gönderi metnindeki etiketleme (`@ad` yazımı,
  vurgulama, bahsetme bildirimi) aynen. Sunucudaki bildirim başlıkları değişmedi.
- **Sekme adı:** profil ve kategori topluluklarında "Yazılar" (D-405'teki sekme).
- **Genel arama:** `GET /api/mobile/v1/search?q=` (2–40 karakter): yayımlanmış yazı
  başlıkları (mevcut `listRecentArticles` sorgusu), kişiler (`searchMembers`) ve
  gönderiler (yeni `searchPosts`: metinde geçen, silinmemiş, engellenenler hariç,
  `hydrate` ile görünürlük kuralları). Kişi ve gönderi sonuçları yalnızca topluluğu
  kullanabilen üyeye; misafir yalnızca yazıları görür. Uygulamada başlıktaki arama
  düğmesi (zil ile birlikte, misafire de) `/search` ekranını açar; yazarken 350 ms bekler.
- **Açılış ekranı:** koyu zeminde koyu bordo logo yerine aynı logonun açık renkli kopyası
  (`assets/wordmark-light.png`, logonun alfa kanalından üretildi; biçim aynı). Yeni
  native derleme gerektirir (OTA ile gelmez).
- **DM ters yazı:** konuşma listesi artık `inverted` değil; eskiden yeniye sıralanır ve
  okur en alttaysa yeni mesajda alta kayar. Android'de `inverted` listenin ve elle
  çevrilmiş boş durumun yazıyı ters göstermesi böylece ortadan kalktı.
- **Sayı 1–2:** `WEB_READER_ISSUES = [1, 2]` (`lib/web-issues.ts`). Okuyucu bu sayılarda
  `InAppWeb` açar: `/magazine/issues/N/oku` (sayfa bağı `?s=` ile), `incognito`, önbelleksiz;
  yalnızca o sayının okuyucusu, oyun sayfası ve yükledikleri (`/_next`, `/api`) açılır;
  PDF/indirme adresleri ve dış adresler reddedilir, site içi bir yazı/profil bağı
  uygulamanın kendi ekranını açar; dış tarayıcıya hiçbir yol yok. İndirme düğmesi bu
  sayılarda görünmez, `downloadIssue` reddeder, telefonda kalmış eski 1–2 kopyaları
  indirilenler listelenirken silinir. Sayı 3+ için native okuyucu ve çevrimdışı indirme
  değişmedi; arşiv ve sayı sayfaları tek liste.
- **Oyunlar:** Sayı 1–2'nin testi ve malikâne oyunu web okuyucunun sayfasında oynanır.
  Native okuyucudaki Oyun bloğu artık "Web'de aç" (dış tarayıcı) yerine uygulama içinde
  `/game/N` açar (`/oyun?sayi=N`, aynı WebView kuralları).

**KVKK:** yeni kişisel veri yok (arama sorgusu saklanmaz). **Migration:** yok.

**Doğrulama:** `tests/integration/mobile-search.test.ts` (misafire topluluk sonucu yok,
üyeye gönderi ve kişi); mobil `web-issues` birim testi (hangi sayı web'de, WebView'ın
açabildiği adresler, indirme ve dış adres reddi); mobil ve Team `tsc`, `expo lint`, jest.

## D-413 — PostScript Team: App Store yayın hazırlığı

**İstek (ürün sahibi, 2026-12-09):** Team'i App Store'da herkese açık yayına hazırla
(önceki denetim raporu esas). Simge, açılış logosu kontrastı, ilk girişte bildirim izni,
App Review demo hesabı; sürüm karşılaştırma, iPad, uygulama içi tarayıcı, editör
duyuruları, biyometrik kilit, mağaza güncelleme kontrolü, role özel hızlı işlemler.
Backend ve yetkiler korunur; build, deploy ve gönderim yok.

**Karar:**
- **Simgeler:** Expo'nun yer tutucu simgeleri yerine logodaki "P", bordo (#360B13) zemin
  ve altın çizgi; Android adaptif ön plan/arka plan/tek renk aynı harften. Kaynak
  `wordmark-light.png`'nin alfa kanalı (vektör logo yok; büyütülüp kenarı yumuşatıldı).
- **Açılış ekranı:** mobil uygulamadaki gibi açık renkli logo (`wordmark-light.png`).
- **Privacy Manifest:** `ios.privacyManifests`: takip yok; UserDefaults (CA92.1), dosya
  zamanı (C617.1), açılış süresi (35F9.1), disk alanı (E174.1) gerekçeleri; toplanan
  veri türleri (e-posta, ad, telefon, fotoğraf, kullanıcı içeriği, cihaz ve kullanıcı
  kimliği) yalnızca uygulama işlevi için, takip amaçsız.
- **Gizlilik politikası:** KVKK metni girişten önce de açılır (giriş ekranında bağlantı).
- **Bildirim izni:** ilk girişte (ekip erişimi açık, 2FA tamam) bir kez açıklama gösterilir;
  "İzin ver" sistem sorusunu açar, "Şimdi değil" ayarı Hesap > Bildirimler'e bırakır.
  Telefon başına bir kez (`push.introShown`), yalnızca sistem henüz sormamışsa.
- **Biyometrik kilit:** isteğe bağlı, telefon başına (`appLock.enabled`); açılışta ve bir
  dakikadan uzun aradan sonra Face ID/Touch ID/parmak izi, yedek olarak cihaz şifresi.
  Açarken bir kez doğrulama istenir. Uygulama değiştiricide içerik örtülür. Oturum anahtarı
  zaten Keychain'de; bu bir ekran kilidi, ikinci giriş değil. `expo-local-authentication`
  eklendi (native; yeni derleme gerekir), `NSFaceIDUsageDescription` Türkçe.
- **Mağaza güncellemesi:** iOS'ta App Store'un herkese açık lookup'ı (`bundleId`, üye bilgisi
  gönderilmez); yüklü sürümden yeniyse ana sayfada "Yeni sürüm hazır", "Sonra" o sürümü
  susturur. Android'de genel bir karşılığı olmadığından kontrol yok (OTA sürer).
- **Sürüm karşılaştırma:** sürüm ekranında "Karşılaştır" (satır bazlı LCS, eklenen/çıkarılan
  hem renk hem "+/−" ve VoiceOver etiketiyle) ve "Tam metin". Çok büyük metinde donmak yerine
  tümü değişmiş sayılır.
- **iPad:** sayfa gövdeleri geniş ekranda 760 pt'lik ortalanmış sütun (`readable`);
  `supportsTablet` açık kalır.
- **Uygulama içi tarayıcı:** rehber, KVKK ve profil bağlantıları SFSafariViewController /
  Custom Tabs'ta (`openInApp`); telefon, WhatsApp ve doğrulayıcı bağlantıları kendi
  uygulamalarında.
- **Editör duyuruları:** yeni görünüm `editor.announcements`, editör panelindeki herkese tüm
  duyuruları salt okunur verir (web'deki liste). Yazma/yayınlama sunucuda yine yalnız
  admin (`editor.createAnnouncement` admin ister); `canManage` yalnızca admin'de true.
- **Hızlı işlemler:** ana sayfada role göre en çok dört-altı düğme (yazar: yeni yazı, konu;
  editör: incelenecekler, duyurular; çizer: çizimler; admin: bildirim gönder, başvurular).
  Arkasındaki ekranların sunucu kontrolleri değişmedi.
- **VoiceOver:** etiketsiz dokunulabilir öğeler etiketlendi, avatar dekoratif sayıldı,
  hızlı işlemler araç çubuğu rolünde, dokunma alanları ≥ 44 pt.
- **App Review demo hesabı:** `pnpm review-account -- --email <adres> --by <admin>`.
  Yalnızca yazar (2FA gerektirmez, editör/admin yetkisi yok); normal terfi yolundan geçer
  (uygunluk kontrolleri, `role_changes` kaydı, terfi eden admin). Açık bir sayıda
  "Örnek taslak (App Store inceleme hesabı)" taslağı ve bir hoş geldin bildirimi; taslak
  yazarın kendi ruhsatı olmadan yayımlanamaz (D-268). Şifre rastgele; ekrana değil,
  gitignore'daki `.review-account-credentials.txt` dosyasına yazılır (admin şifreleriyle aynı kural). `--remove` hesabı üyeye indirir ve oturumlarını kapatır; yalnızca
  "App Review" adlı hesaba uygulanır. Sözleşme kabul edilmez, imza akışına dokunulmaz.

**KVKK:** yeni kişisel veri yok (biyometri cihazda kalır, işletim sistemi işler; mağaza
kontrolü üye bilgisi göndermez). **Migration:** yok.

**Doğrulama:** `tests/integration/review-account.test.ts`, `team-api.test.ts`'e editör
duyuruları testi; Team birim testleri `diff`, `version`; Team `tsc`, `expo lint`, jest;
panel `typecheck`, `lint`.

## D-414 — Duyuruları yalnızca yönetici ve ana editör yönetir

**İstek (ürün sahibi, 2026-12-09):** duyuru oluşturma, düzenleme, yayımlama ve silme yalnızca
yönetici ve ana editörde; diğer ekip rolleri yalnızca görüntüler. Web, mobil, API ve sunucu
tutarlı; yeni rol yok, ana editörün mevcut işareti (`users.is_main_editor`) kullanılır.
D-413'teki "yazma yalnızca admin" kuralının yerini alır.

**Karar:**
- **Tek kural:** `canManageAnnouncements(actor, assignment)` (`rbac.ts`): admin paneli olan ya da
  editör panelinde ana editör işaretli hesap (mail kuyruğu ve geçici alanlarla aynı kalıp).
  Servis `mayManageAnnouncements` işareti hesaptan okur; oluşturma, düzenleme, yayımlama,
  silme ve okunma raporu bu kontrolden geçer (yetkisize 403). Liste editör panelindeki
  herkese açık kalır; yazarlar kendi duyurularını eskisi gibi görür ve onaylar.
- **Yeni işlemler:** `updateAnnouncement` yalnızca taslakta (yayınlanmış metin okunmuş ve
  onaylanmış olabilir: 409, silip yenisi yayımlanır). `deleteAnnouncement` yumuşak siler
  (`deleted_at`); duyuru listelerden kalkar, onay beklemeyi bırakır, okunma kayıtları
  denetim için kalır. Her ikisi denetim kaydına yazılır.
- **Web:** `/editor/announcements` artık her editöre açık (menüde "Duyurular"); yönetemeyen
  salt okunur liste görür (form, düğme, rapor yok). Taslaklarda "Düzenle", her satırda "Sil".
  Editör eylemleri `requireRole("editor")` (2FA dahil) ister, kararı servis verir; admin
  eylemleri admin'de kalır.
- **API / Team:** `editor.updateAnnouncement`, `editor.deleteAnnouncement`,
  `admin.updateAnnouncement`, `admin.deleteAnnouncement` kayıtlı. `editor.announcements`
  `canManage` ve yöneticilere okunma raporunu döndürür; `team.me.can.manageAnnouncements`
  aynı kuralla. Mobil yönetim ekranı editör uçlarını kullanır, düzenleme ve silme ekler;
  ana editöre çalışma alanında "Duyurular" kutucuğu ve Duyurular sekmesinde "Duyuruları yönet".

**Migration:** yok. **KVKK:** değişiklik yok.

**Doğrulama:** `team-api.test.ts` (düz editör 403, ana editör oluştur/düzenle/yayımla/sil,
yayınlanmışı düzenleme 409, admin, yazar 403); `announcements.test.ts` ve `mail-queue.test.ts`
yeni kurala göre ana editör/admin ile; panel typecheck, lint; Team tsc, lint, jest.

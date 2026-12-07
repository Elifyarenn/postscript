# PostScript — mobil uygulama

iOS ve Android uygulaması: Expo SDK 58, Expo Router, TypeScript strict. Ürün tanımı
`../MOBILE_APP.md`, mimari kararı `../panel/DECISIONS.md` D-406.

## Mimari

- `src/app/`: rotalar (Expo Router). `(tabs)/` beş sekme: Topluluk, Keşfet, Dergi, Mesajlar,
  Profil. İç ekranlar kök yığına itilir (`post/[id]`, `u/[username]`, `reader/[number]` …).
- `src/api/`: tek HTTP istemcisi (`client.ts`) ve yanıt tipleri. Panelden kod import edilmez;
  tek sözleşme `/api/mobile/v1` (`panel/src/app/api/mobile/v1/**`).
- `src/lib/`: oturum (`session.tsx`), cihaz deposu (`storage.ts`), push (`push.ts`), derin
  bağlantı izin listesi (`links.ts`), zaman biçimi.
- `src/components/`, `src/hooks/`, `src/theme/`: web'in `.ps-site` paleti ve fontları
  (Source Serif 4, Bodoni Moda, Cormorant Garamond).

## Güvenlik

- Oturum jetonu yalnızca Keychain/Keystore'da (expo-secure-store) ve yalnızca
  `Authorization` başlığında. URL'ye, loga, AsyncStorage'a yazılmaz.
- `EXPO_PUBLIC_*` değişkenleri pakete gömülür: gizli değer koyma.
- Bildirimden, paylaşılan bağlantıdan veya sunucudan gelen her yol `appRouteFor` izin
  listesinden geçer; dış adresler yalnızca onayla sistem tarayıcısında açılır.
- 401 → uygulama oturumu kapatır, yerel üye verisini siler.

## Komutlar

```
npm install
npm run typecheck      # tsc --noEmit
npm test               # jest
npx expo export --platform android --platform ios --output-dir .expo-export-check
npx expo run:android   # geliştirme derlemesi (yerel)
npx eas-cli@latest build --profile development
```

`EXPO_PUBLIC_SITE_ORIGIN` varsayılan olarak `https://www.postscriptmag.com`'dur; yerel bir
panel için `http://10.0.2.2:3000` (Android emülatör) gibi bir adres verilebilir.

## Yayın öncesi (ürün sahibi)

1. `npx eas-cli@latest init` → `EXPO_PUBLIC_EAS_PROJECT_ID` (push jetonu için).
2. Apple Team ID + `com.postscriptmag.app` → panelde `MOBILE_IOS_APP_IDS`
   (`TEAMID.com.postscriptmag.app`).
3. Android imza sertifikasının SHA-256'sı → `MOBILE_ANDROID_PACKAGE`,
   `MOBILE_ANDROID_CERT_SHA256`.
4. Expo erişim anahtarı → Vercel'de `EXPO_ACCESS_TOKEN`.
5. Migration 0077 üretime (önce snapshot, sonra `pnpm db:migrate`, D-079).

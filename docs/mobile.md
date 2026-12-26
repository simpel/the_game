# iOS and Android apps

The apps are the website's screens and game as files (`pnpm build:app` → `dist-app/client`) inside Capacitor 9's native projects, `ios/` and `android/`. App ID `se.joelsanden.road` (permanent once published; `capacitor.config.ts`, `src/platform/links.ts` and both projects).

## Run one
Needs Node 24, and Xcode 27 or Android Studio 2026.1.4 or newer.
1. `pnpm build:app`
2. `pnpm cap sync`
3. `pnpm cap open ios` or `pnpm cap open android`, then Run. For an iPhone, pick your team under Signing & Capabilities.

Pull requests that touch the native projects compile both in `.github/workflows/apps.yml`; the Android run has a debug APK to install (Artifacts, 7 days).

## What differs from the website
- `src/platform/device.ts` is what the game calls; `native.ts` replaces it in the apps.
- `html[data-platform]` styles (end of `src/style.css`): letters, switches, the pause dialog. The map, HUD, ring menus and timings are the same.
- Back (`src/ui/back.ts`): dialog or menu → edit → pause dialog → the screen before → leave the app. Android's system back; on iOS a swipe from the left edge, on screens only (over the map it pans).
- Going to the background pauses the run.
- Sound mixes with the player's own music. iOS: quiet with the silent switch.
- Phones are upright only; tablets turn.

## Links that open the app
`/r/*`, `/c/*` and `/season` on road.joelsanden.se. The website vouches for the apps once these are set in Coolify (until then its two `/.well-known` files answer 404 and links open in the browser):
- `APPLE_TEAM_ID`: the ten characters under Membership in the Apple Developer account.
- `ANDROID_CERT_SHA256`: the app signing key's SHA-256 fingerprint (Play Console → App integrity); several, comma separated.

## Icons
The icon is `public/favicon.svg`. iOS: `AppIcon-512@2x.png` (1024 px, square, no transparency) and the `Splash` images. Android: vector drawables `ic_launcher_foreground.xml` and `ic_launcher_monochrome.xml`.

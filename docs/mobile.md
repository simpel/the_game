# iPhone and iPad app

The app is the website's screens and game as files (`pnpm build:app` → `dist-app/client`) inside Capacitor 9's native project, `ios/`. App ID `se.joelsanden.road` (permanent once published; `capacitor.config.ts`, `src/platform/links.ts` and the project). There is no Android app: on Android, Road is the website.

## Run it
Needs Node 24 and Xcode 27.
1. `pnpm build:app`
2. `pnpm cap sync`
3. `pnpm cap open ios`, pick your team under Signing & Capabilities, then Run.

Pull requests that touch the native project build it as for a release, without the real keys, in `.github/workflows/app.yml`.

## What differs from the website
- `src/platform/device.ts` is what the game calls; `native.ts` replaces it in the app.
- `html[data-platform]` styles (end of `src/style.css`): switches, the pause dialog. The map, HUD, ring menus and timings are the same.
- Back (`src/ui/back.ts`): dialog or menu → edit → pause dialog → the screen before. A swipe from the left edge, on screens only (over the map it pans).
- Going to the background pauses the run.
- Sound mixes with the player's own music, and is quiet with the silent switch.
- iPhones are upright only; iPads turn.

## Links that open the app
`/r/*`, `/c/*` and `/weekly` (and `/season`, its old address) on road.joelsanden.se. The website vouches for the app once `APPLE_TEAM_ID` (the ten characters under Membership in the Apple Developer account) is set in Coolify; until then `/.well-known/apple-app-site-association` answers 404 and links open in the browser.

## Changes reach the app through the App Store
The app never downloads code: App Review refused an app that could (guideline 2.5.2, December 2026). Don't add an over-the-air updater (Capawesome Live Update, Capgo Updater, Appflow…), not even switched off.
- The balance numbers are data, and the app fetches them (`docs/balance.md`).
- Everything else, a rules change too, needs a release. When the website's rules change, runs from apps with the old rules stay off the board, and the weekly map asks for an update, until the player has the new version. So send the app to review with every release that changes the rules.

## Notifications
What is sent, and the setup at Apple: `docs/push.md`.

## Game Center
The leaderboard, the achievements and how to set them up: `docs/games.md`.

## TestFlight
Actions → *TestFlight* → Run workflow → Tags → the latest `vX.Y.Z`. It builds, signs and uploads the app, and is done when Apple has looked it through. Run it as often as you like: every run gets its own build number.

- It has to be the tag the website runs, so the app has the verifier's rules.
- Testers need a new build for every change to the game. A build lasts 90 days.
- **You and your team** (up to 100, with a role in App Store Connect): TestFlight → Internal Testing → a group with *automatic distribution*. They get every build at once, without a review.
- **Others** (up to 10,000, by email or a public link): TestFlight → External Testing → a group. Needs a description, a feedback email and Apple's beta review, for the first build of each version.

## Releases to the App Store
1. Merge the release PR, so there is a `vX.Y.Z` tag and the website runs it.
2. Send it to TestFlight (above) and try it on a phone.
3. In App Store Connect, type the release's number (`X.Y.Z`) as the version, pick that build and send it to review. The version there is typed by hand and is what players see in the App Store; nothing in CI sets it, so one made for an earlier release keeps its old number.

### Set up, once
In GitHub → Settings → Environments → new environment `app-store`:

| Name | Kind | What |
|---|---|---|
| `APPLE_TEAM_ID` | variable | The same as in Coolify |
| `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY` | secrets | App Store Connect → Users and Access → Integrations → a **team** key with the role *Admin* (it makes the certificate and profile). `ASC_KEY` is the text of the `.p8` file, which downloads once |

Before the first build: App Store Connect: make the app with the ID `se.joelsanden.road`. Turn on Push Notifications, Sign in with Apple, Game Center and Associated Domains for that ID.

Notifications (`docs/push.md`) and Game Center (`docs/games.md`) can be set up after it.

## Store page
Account deletion, reported names and the answers for the privacy form: `docs/store.md`.

## Icons
The icon is a picture of the game itself, taken in the image studio: `/studio` → *App icon* (under Layouts) → *All icon sizes*. `AppIcon-512@2x.png` (1024 px, square, no transparency) goes in `AppIcon.appiconset`, the rest in `public/`. The `Splash` images are its Dot without the road.

## App Store pictures
`/studio` (devs, on the website; anyone in dev) puts a scene together from the game's own pieces: road, home base, towers, enemies and their upgrades, seen from any side. It saves PNGs at Apple's sizes, without transparency: iPhone, iPhone Duo (outer and inner display) and iPad screenshots, with the game's own buttons on them (coins, wave, health), the product page header (its safe area framed), the promo image, search result and event images. *Layouts* are ready-made scenes (`STARTERS` in `src/studio/doc.ts`) with a camera for each picture. A picked tower can show its upgrade menu (*Menu open*). *Title* puts words on it ("The Road"), set like the game's title; drag them into place. Hold Space and drag to move the camera, whatever the tool. Each picture keeps its own camera and title place. *Save all formats* takes the scene at every size into one zip (`road-pictures.zip`). The scene stays in the browser; *Copy the scene* takes it to another one. Sizes: `src/studio/formats.ts`.

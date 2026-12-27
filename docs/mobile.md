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

## Over-the-air updates
Every deploy serves its own app bundle to the installed apps, so their rules match the verifier's without a store release.
- The image build (`Dockerfile`) builds the bundle, zips and signs it (`tools/appUpdate.ts`) and serves it at `/app/update.json` and `/app/<bundle>.zip`. A bundle is named after its contents: a deploy that changes nothing in the apps gives them nothing to fetch.
- The apps look at start, on coming back to the front (at most every ten minutes) and when a challenge has newer rules (`src/platform/update.ts`). A new bundle takes over at the next start, or on the menu after three seconds without a touch. Never during a run.
- The native side refuses a bundle without our signature. If a new bundle hasn't drawn a frame within 20 seconds, the app goes back to the one from the store and doesn't try that bundle again.
- `MIN_NATIVE` (`src/platform/minNative.ts`) is the oldest store build a bundle runs on. Older apps keep the bundle they have; the build stops when the plugins change without a look at it.
- Rolling the website back rolls the apps back too.

### Set up, once, before the first store release
1. `pnpm app:key` makes the key pair. Commit `src/platform/updateKey.ts`.
2. `gh secret set APP_SIGNING_KEY < app-signing.local` (a repository secret), then keep a copy in a password manager and delete the file.

Until then no update is served and the apps don't look for one. An app only trusts the key it was built with: lose the private half and installed apps can only be updated through the App Store.

## Notifications
What is sent, and the setup at Apple: `docs/push.md`.

## Game Center
The leaderboard, the achievements and how to set them up: `docs/games.md`.

## Releases to the App Store
Needed only when native code changed (a plugin, `ios/`). Everything else reaches the app over the air.
1. In the pull request with the native change, raise `STORE_BUILD` (`src/platform/minNative.ts`), and `MIN_NATIVE` to the same if the new bundle doesn't run on older apps. A build number can be used once.
2. Merge the release PR, so there is a `vX.Y.Z` tag and the website runs it.
3. Actions → *App release* → Run workflow → Tags → that tag. It builds and signs the app and hands it to TestFlight.
4. Try it on a phone, then send it to review in App Store Connect. That is always done by hand.

If `MIN_NATIVE` went up, older apps say that they need an update from the store as soon as the website is deployed: have the new app approved first, or raise it in a later release.

### Set up, once
In GitHub → Settings → Environments → new environment `app-store`:

| Name | Kind | What |
|---|---|---|
| `APPLE_TEAM_ID` | variable | The same as in Coolify |
| `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY` | secrets | App Store Connect → Users and Access → Integrations → a **team** key with the role *Admin* (it makes the certificate and profile). `ASC_KEY` is the text of the `.p8` file, which downloads once |

Before the first release:
1. The update key (above). The workflow stops without it: such an app could never update over the air.
2. App Store Connect: make the app with the ID `se.joelsanden.road`. Turn on Push Notifications, Sign in with Apple, Game Center and Associated Domains for that ID.
3. `docs/sign-in.md`, `docs/push.md` and `docs/games.md`. The workflow warns when Google sign-in is missing.

## Store page
Account deletion, reported names and the answers for the privacy form: `docs/store.md`.

## Icons
The icon is `public/favicon.svg`. The app's: `AppIcon-512@2x.png` (1024 px, square, no transparency) and the `Splash` images.

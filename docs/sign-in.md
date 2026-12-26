# Signing in with Apple and Google

Next to the email way (link or code). An account is found by its email, so Apple, Google and email with the same address are the same player. A guest's name and runs join the account, as with email. Each provider is off until its keys are set; the buttons then show by themselves.

| | Website | iPhone | Android |
|---|---|---|---|
| Apple | yes | yes | no: Apple has no sign-in for Android |
| Google | yes | yes | yes |

- Code: `src/auth/socialProviders.server.ts` (server), `src/online/SignInWith.tsx` (buttons), `src/platform/native.ts` (the phones' sheets).
- Only the email and the provider's ID for the player are kept: no name or picture, and no tokens but Apple's refresh token, which ends the sign-in at Apple when the account is deleted (Apple requires it; `src/auth/deleteAccount.server.ts`).
- The App Store requires Apple (or something like it) next to Google, so set up Apple first.
- Someone who hides their email from Apple gets an address of Apple's own, and so an account of its own. On Android they sign in with that address by email. For our email to reach it, register the sending domain with Apple (below).

## Apple
In the [developer account](https://developer.apple.com/account/resources):
1. Identifiers → App ID `se.joelsanden.road` → turn on *Sign in with Apple*.
2. Identifiers → new Services ID `se.joelsanden.road.web` → *Sign in with Apple* → Configure: primary app `se.joelsanden.road`, domain `road.joelsanden.se`, return URL `https://road.joelsanden.se/api/auth/callback/apple`.
3. Keys → new key with *Sign in with Apple*. Download the `.p8` file (once only).
4. Services → Sign in with Apple for Email Communication → add the domain the sign-in emails come from.
5. In Coolify: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_SIGN_IN_KEY` = the text of the `.p8` file (line breaks may be left out).

## Google
In the [Google Cloud console](https://console.cloud.google.com/auth/clients), all in one project:
1. Branding and audience: external, published, scopes `openid` and `email`.
2. A **Web** client: return URL `https://road.joelsanden.se/api/auth/callback/google`. Its ID goes into `GOOGLE_WEB` in `src/auth/signInIds.ts`, its secret into Coolify as `GOOGLE_CLIENT_SECRET`.
3. An **iOS** client for `se.joelsanden.road`. Its ID goes into `GOOGLE_IOS`, and the same ID backwards (`com.googleusercontent.apps.…`) into `ios/App/App/Info.plist`:
   ```xml
   <key>CFBundleURLTypes</key>
   <array><dict><key>CFBundleURLSchemes</key><array><string>com.googleusercontent.apps.…</string></array></dict></array>
   ```
   `pnpm build:app` stops if it is missing, since the app would crash.
4. An **Android** client for `se.joelsanden.road` for each signing certificate (SHA-1): Play's app signing key, the upload key and your debug key. Its ID isn't used anywhere.

Set the client IDs before the first store build. If `GOOGLE_IOS` changes later, raise `MIN_NATIVE` (`src/platform/minNative.ts`): older iPhone apps don't have the new address.

## Both
The variables also need their names in `simpel/infra` (`coolify/apps/the_game.mjs`), as `docs/deploy.md` says.

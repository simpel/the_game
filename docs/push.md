# Notifications (iOS and Android apps)

Two, each with a switch on the profile, both off until the player asks:
- **Road beaten**: someone's verified run went past theirs in a challenge that is still open. Once per challenge until they play it again. Offered on a challenge they have played and after sending one.
- **Weekly challenge**: a new one has started; between 9 and 20 where the phone is, in its first two days.

The phone's own question comes only after a tap on one of these. While the app is open no notification shows.

- Phone: `src/online/push.ts`, `src/ui/Notify.tsx`, `src/platform/native.ts`. Server functions: `src/online/devices.ts` (table `devices`).
- Sending: the verifier service (`src/server/notify.ts` decides, `push.ts` sends straight to Apple and Google). Each message is tried once. Tokens Apple or Google no longer know are deleted; so are a player's when they sign out or delete the account.
- Each platform is off until its keys are set.

## Apple
In the [developer account](https://developer.apple.com/account/resources):
1. Identifiers → App ID `se.joelsanden.road` → turn on *Push Notifications*.
2. Keys → new key with *Apple Push Notifications service (APNs)*, for both sandbox and production. Download the `.p8` file (once only).
3. In Coolify: `APNS_KEY_ID`, `APNS_KEY` = the text of the `.p8` file (line breaks may be left out), and `APPLE_TEAM_ID` if it isn't there yet.

## Google
1. [Firebase console](https://console.firebase.google.com) → add Firebase to the Google Cloud project used for sign-in, without Analytics → add an Android app `se.joelsanden.road` → download `google-services.json`.
2. Put it in `android/app/` and commit it (it holds no secrets), and set `ANDROID_PUSH` to `true` in `src/platform/pushSetup.ts`. `pnpm build:app` stops when the two disagree: without the file, asking for a token crashes the app.
3. Google Cloud console → IAM → new service account with the role *Firebase Cloud Messaging API Admin* → Keys → new JSON key.
4. In Coolify, from that JSON: `FCM_PROJECT_ID` = `project_id`, `FCM_CLIENT_EMAIL` = `client_email`, `FCM_PRIVATE_KEY` = `private_key`. Then delete the file.

Do both before the first store build. Adding Android's file later needs a new store build: raise `MIN_NATIVE` (`src/platform/minNative.ts`) with it.

The variables also need their names in `simpel/infra` (`coolify/apps/the_game.mjs`), as `docs/deploy.md` says.

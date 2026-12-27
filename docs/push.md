# Notifications (iPhone and iPad app)

Two, each with a switch on the profile, both off until the player asks:
- **Road beaten**: someone's verified run went past theirs in a challenge that is still open. Once per challenge until they play it again. Offered on a challenge they have played and after sending one.
- **Weekly challenge**: a new one has started; between 9 and 20 where the phone is, in its first two days.

The phone's own question comes only after a tap on one of these. While the app is open no notification shows.

- Phone: `src/online/push.ts`, `src/ui/Notify.tsx`, `src/platform/native.ts`. Server functions: `src/online/devices.ts` (table `devices`).
- Sending: the verifier service (`src/server/notify.ts` decides, `push.ts` sends straight to Apple). Each message is tried once. Tokens Apple no longer knows are deleted; so are a player's when they sign out or delete the account.
- Off until the keys below are set.

## Apple
In the [developer account](https://developer.apple.com/account/resources):
1. Identifiers → App ID `se.joelsanden.road` → turn on *Push Notifications*.
2. Keys → new key with *Apple Push Notifications service (APNs)*, for both sandbox and production. Download the `.p8` file (once only).
3. In Coolify: `APNS_KEY_ID`, `APNS_KEY` = the text of the `.p8` file (line breaks may be left out), and `APPLE_TEAM_ID` if it isn't there yet.

The variables also need their names in `simpel/infra` (`coolify/apps/the_game.mjs`), as `docs/deploy.md` says.

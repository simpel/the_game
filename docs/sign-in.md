# Signing in with Apple

Next to the email way (link or code). There is no Google sign-in, by choice. An account is found by its email, so Apple and email with the same address are the same player. A guest's name and runs join the account, as with email. Apple is off until its keys are set; the button then shows by itself, on the website and in the app.

- Code: `src/auth/socialProviders.server.ts` (server), `src/online/SignInWith.tsx` (buttons), `src/platform/native.ts` (the phone's sheet).
- Only the email and the provider's ID for the player are kept: no name or picture, and no tokens but its refresh token, which ends the sign-in at Apple when the account is deleted (Apple requires it; `src/auth/deleteAccount.server.ts`).
- Someone who hides their email from Apple gets an address of Apple's own, and so an account of its own. For our email to reach it, register the sending domain with Apple (below).

## Apple
In the [developer account](https://developer.apple.com/account/resources):
1. Identifiers → App ID `se.joelsanden.road` → turn on *Sign in with Apple*.
2. Identifiers → new Services ID `se.joelsanden.road.web` → *Sign in with Apple* → Configure: primary app `se.joelsanden.road`, domain `road.joelsanden.se`, return URL `https://road.joelsanden.se/api/auth/callback/apple`.
3. Keys → new key with *Sign in with Apple*. Download the `.p8` file (once only).
4. Services → Sign in with Apple for Email Communication → add the domain the sign-in emails come from.
5. In Coolify: `APPLE_TEAM_ID`, `APPLE_KEY_ID`, and `APPLE_SIGN_IN_KEY` = the text of the `.p8` file (line breaks may be left out).

## Coolify
The variables also need their names in `simpel/infra` (`coolify/apps/the_game.mjs`), as `docs/deploy.md` says.

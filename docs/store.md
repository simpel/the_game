# What the stores ask for

## Deleting an account
Both stores require it, in the app and on a public page: Profile → Delete account, which is `https://road.joelsanden.se/delete-account` (the address for Play's form). It deletes the account, sign-ins, profile, runs and shared pictures at once, and ends the sign-in at Apple.

## Names players write
Names are the only thing players write that others see. Apple (guideline 1.2) and Google ask for a filter, a way to report, a way to hide someone, and someone who acts on it, for Apple within 24 hours.
- **Filter** (`src/online/names.server.ts`): swearing and slurs are refused. Add words to `MORE`.
- **Report and hide**: tap a name on the leaderboard or a challenge. It is hidden on that device at once.
- **Acting on it**: `REPORTS_EMAIL` gets one email per reported name. Signed in with a `dev` profile, the names wait at the bottom of the leaderboard: *Keep* (later reports of that name are ignored) or *Reset* (a starter name; nobody can take the old one again).
- Make a dev: `update profiles set role = 'dev' where id = '…';`

## Privacy forms
The same answers as `/privacy` and `ios/App/App/PrivacyInfo.xcprivacy`. Change all three together.

Privacy policy: `https://road.joelsanden.se/privacy`. Tracking across other companies' apps or websites: **no**. Data sold or shared: **no**. Encrypted in transit: **yes**. Players can ask for deletion: **yes**.

| What | App Store Connect | Play data safety | Why | Required |
|---|---|---|---|---|
| Email, if signed in | Contact info → Email address | Personal info → Email address | App functionality; account management | optional |
| Player ID | Identifiers → User ID | Personal info → User IDs | App functionality, analytics | yes |
| Runs, best road | User content → Gameplay content | App activity → Other actions | App functionality | yes |
| Name on the board | User content → Other user content | App activity → Other user-generated content | App functionality | yes |
| Screens and games counted | Usage data → Product interaction | App activity → App interactions | Analytics | yes |
| Place worked out from the IP address | Location → Coarse location | Location → Approximate location | Analytics | yes |
| Phone's address for notifications, time zone, if switched on | Identifiers → Device ID | Device or other IDs | App functionality | optional |
| IP address and device type, per sign-in | Other data | Device or other IDs | App functionality, analytics | yes |

All of it counts as linked to the player.

## Other answers
- Sign-in for the reviewer: not needed, everyone plays as a guest. Say so, and that names are reported by tapping them.
- Age rating: no chat; names are the only user content; mild cartoon violence. No ads, purchases or gambling.
- Encryption: HTTPS and signature checks only, which Apple exempts.

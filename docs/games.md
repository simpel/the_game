# Game Center and Play Games (iOS and Android apps)

One leaderboard and eight achievements, beside Road's own leaderboard, which stays the real one. Only verified runs count: the server works out what is earned (`src/online/feats.ts`), the app passes it on at start and after a run (`src/online/games.ts`).

- Nobody is asked to sign in at launch. Players already signed in on their phone just are; the others are asked when they tap *Game Center* / *Play Games* (Leaderboard → All time) or *Achievements* (Stats).
- Native side: `ios/App/App/GamesPlugin.swift` and `android/…/GamesPlugin.java`, part of the app projects. A change to what they offer needs a store build: raise `MIN_NATIVE` (`src/platform/minNative.ts`).

## The list
Leaderboard **Longest road**: whole number, high to low, best score, never resets.

| Key | Name | How | Points (Apple) |
|---|---|---|---|
| `first` | On the map | Finish a run | 25 |
| `wave10` | Holding the line | Reach wave 10 | 50 |
| `road100` | Long way home | Build a road of 100 | 100 |
| `weekly` | Weekly driver | Finish a run in the weekly challenge | 50 |
| `clean10` | Spotless | Clear 10 waves in one run with nothing reaching the house | 100 |
| `kills1000` | Roadblock | Stop 1,000 enemies in all your runs | 100 |
| `wave25` | Rush hour | Reach wave 25 | 100 |
| `road200` | Endless road | Build a road of 200 | 100 |

Each achievement needs a picture: 1024 × 1024 at Apple, 512 × 512 at Google.

## Apple
In App Store Connect, on the app:
1. Developer account → Identifiers → `se.joelsanden.road` → turn on *Game Center*.
2. Game Center → a classic leaderboard with the ID `se.joelsanden.road.longest_road`.
3. An achievement per row, with the ID `se.joelsanden.road.<key>`. Not hidden, not repeatable.
4. Add both to the version you submit.

IDs can't be changed or used again later. They are in `src/platform/gamesSetup.ts`.

## Google
In Play Console → Grow → Play Games Services → Setup:
1. Create the project in the Google Cloud project used for sign-in, and add an Android credential for `se.joelsanden.road` with the app signing key's SHA-1 (Play Console → App integrity), and one for the upload key to test with.
2. Make the leaderboard and the achievements. Google gives each an ID (`Cgk…`).
3. Put the project's number in `android/app/src/main/res/values/games.xml` and the IDs in `ANDROID_GAMES` (`src/platform/gamesSetup.ts`). None are secret. `pnpm build:app` stops while only some are filled in.
4. Publish the Play Games project; before that only its testers can sign in.

Until this is done, nothing about Play Games shows on Android.

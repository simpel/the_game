# Changing the numbers

What towers, enemies and upgrades cost and do can change every Monday without a release, on the website and in the app.

1. Sign in as a dev and open https://road.joelsanden.se/numbers.
2. Type the new numbers and press *Save for next week*. You can change them again, or drop them, until Monday 00:00 UTC.
3. The next week starts with them. `/engine` lists what changed under that week.

- The running week never changes: everyone on its board plays the same game, and the verifier replays with the same numbers.
- The numbers stay from week to week until you change them again. The tuner still moves its own four (coins, enemy health, house hits, missiles) on top.
- A run takes the week's numbers when it starts. Offline, the app plays with the last ones it fetched.
- Each number has bounds (a quarter to four times the default, narrower for a few). The page, the server and the app all check them.

## In the code
- `src/config/numbers.ts`: the numbers and their defaults. Changing a default is a new rules version, so it needs a release; a week's change isn't.
- `src/core/balance.ts`: the bounds and the check (`toBalance`). A set with a number it doesn't know, or one out of bounds, is refused whole.
- To make another number changeable, add it to `numbers.ts`, a label to `src/balance/Numbers.tsx`, and read it through `src/core/numbers.ts`.
- Before you remove or rename a number, or narrow its bounds, make a migration that takes it out of `tunes.balance` and `balance_next`. Otherwise the live set is refused and no new week starts.
- New towers, enemies or behaviour are code: they need a release (`docs/mobile.md`).

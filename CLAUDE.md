# Road — minimal tower defense

Browser game (canvas + a little DOM), mobile first. Score = road length.

## Commands

- `pnpm install` — pnpm is the package manager (`pnpm-lock.yaml`).
- `pnpm dev` — Vite on http://localhost:3000 (strict port; only one dev server per project).
- `pnpm typecheck` — `tsc -p .` (TypeScript 7, no emit).
- `pnpm build` — typecheck, then `vite build` → `dist/`, then the run verifier → `dist-verifier/` (`vite.verifier.config.ts`).
- `pnpm verify-run <run.json>` — replay one run with the built verifier (after `pnpm build`).

## Stack

- Vite, TypeScript, `@supabase/supabase-js` (sign-in, leaderboard), GSAP for DOM/UI motion only, `number-flow` (web component) for every count in the DOM.
- The canvas never uses GSAP: it animates on the game clock (`S.time`), so pause and overlays freeze it.
- No CDN, no framework. `index.html` holds the DOM; `src/style.css` the styles.

## Code map

- `src/main.ts` — entry: CSS + `app/game.ts` `start()`.
- `src/` folders by concern; one folder per tower type (`towers/<type>/`) and per enemy type (`enemies/<type>/`).
- `src/ui/motion.ts` — GSAP helpers for overlays, cards, popovers.
- `supabase/migrations/` — schema and roles for the online board; CI applies them on `main` before the deploy.
- `src/server/` — the run verifier (Node): replays posted runs; only verified runs reach the board.

See `src/CLAUDE.md` for how the game code works.

## Working on it

- Verify gameplay changes in the browser, not just with `tsc`. In dev, `window.game` exposes `S`, `cam`, `spawn`, `place`, `act` (logged actions), `update`, `simStep`, `planDig`, … for scripted checks (e.g. run `game.update(0.02)` in a loop).
- Any change under `core`, `config`, `geometry`, `world`, `towers`, `enemies` or `sim` is a new rules version: runs from clients still on the old version stay off the board. Keep sim code deterministic (see `src/CLAUDE.md`, Simulation); a scripted run whose saved history entry replays to `ok` with `pnpm verify-run` is the check.
- The browser pane may be hidden, which throttles `requestAnimationFrame`; drive `game.update` directly when timing matters.
- Runs that used the dev menu are not posted to the leaderboard (`S.devUsed`).
- Commit only when asked.

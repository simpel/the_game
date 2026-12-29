# Road — minimal tower defense

Browser game (canvas + a little DOM), mobile first. Score = road length.

## Commands

- `pnpm install` — pnpm is the package manager (`pnpm-lock.yaml`); its postinstall runs `prisma generate` (client in `src/generated/`, gitignored).
- `pnpm dev` — TanStack Start (Vite) on http://localhost:3000 (strict port; only one dev server per project).
- `pnpm typecheck` — `tsc -p .` (TypeScript 7, no emit).
- `pnpm build` — `prisma generate`, typecheck, `vite build` → `.output/` (Node server, Nitro), then the run verifier → `dist-verifier/` (`vite.verifier.config.ts`). `pnpm start` runs `.output/` (needs the env below).
- `pnpm build:app` — the bundle for the iPhone and iPad app (Capacitor) → `dist-app/client/`: the same routes as static files (`vite.app.config.ts`), calling the live server. `APP_API_ORIGIN=http://localhost:3001` points it at another one; that server then needs `APP_TEST_ORIGIN` set to the address the bundle is opened at.
- `pnpm verify-run <run.json>` — replay one run with the built verifier (after `pnpm build`).
- `pnpm db:start` — local Postgres in Docker (`docker-compose.dev.yml`, port 55432), migrations, then `prisma/seed.sql` (24 players, six tuning sets, ~350 verified runs). `pnpm db:stop` stops it; `pnpm db:reset` drops, re-migrates and re-seeds; `pnpm db:migrate` makes a new migration from `prisma/schema.prisma` and regenerates the client (Prisma 7's `migrate dev` doesn't; restart `pnpm dev` after, it keeps the old client in memory).
- `pnpm verifier:local` — the verifier (and tuner) against the local database (after `pnpm build`).
- Env: `.env.local` (gitignored, loaded before `.env`; see `.env.example`): `DATABASE_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, optional `RESEND_API_KEY` and `EMAIL_FROM`, and the Sign in with Apple keys (`docs/sign-in.md`; without them that button doesn't show). Without a Resend key, sign-in emails (link + code) print to the dev server's console.

## Stack

- TanStack Start (React 19, file routes in `src/routes/`, server-rendered), Vite 8, TypeScript, Nitro for the Node server.
- Postgres via Prisma 7 (`prisma/schema.prisma`, `prisma/migrations/`; game rules in SQL in `…_game_rules`), Better Auth (email link + 6-digit code, Apple, cookie sessions; no Google, by choice; `src/auth/`), Resend for email.
- GSAP for DOM/UI motion only, `number-flow` (web component) for every count in the DOM (`ui/Count.tsx`).
- three.js for the map (`src/render/scene.ts`, `ground.ts`); a flat 2D drawing of it (`flat.ts`) for the shared picture and browsers without WebGL.
- The canvas never uses GSAP: it animates on the game clock (`S.time`), so pause and overlays freeze it.
- No CDN. Styles in `src/style.css` (game) and `src/balance/balance.css` (/engine).

## Code map

- `src/routes/` — `__root.tsx` (document, head tags, the session from the cookie), `_game.tsx` (canvas, user menu, the game chunk) with one route per screen (`/`, `/play`, `/leaderboard`, `/about`, `/privacy`, `/stats`, `/profile`, `/sign-in`, `/delete-account`, `/r/<id>` a shared run, `/weekly` (the weekly challenge; `/season` leads there) and `/c/<id>` challenges), `tuning.tsx`, `api/auth/$.ts` (Better Auth), `api/share/$id.ts` (a shared run's preview picture), `api/challenge/$id.ts` (a challenge's live board, pushed), `health.ts`.
- `src/game/` — the in-game React UI (`Stage.tsx`: HUD, tower and build menus, dev floater, pause and game-over), loaded in the browser only.
- `src/online/` — server functions (`api.ts`, `session.ts`, `board.ts`) and the browser's account store (`client.ts`).
- `src/` folders by concern; one folder per tower type (`towers/<type>/`) and per enemy type (`enemies/<type>/`).
- `src/studio/` — the image studio (`/studio`, `routes/studio.tsx`; devs only, not in the apps): scenes as data (`doc.ts`) put on `S` and drawn by `render/scene.ts` from any side (`Shot`), saved as the App Store's pictures and the icon (`docs/mobile.md`).
- `src/platform/` — what differs between the website and the apps: `isApp`, `apiUrl()` (`env.ts`), the apps' origins, session token and lasting storage, and what the phone does for the game (`device.ts`: vibration, sharing, copying, back; `native.ts` is the apps' side), notifications (`docs/push.md`), and Game Center (`docs/games.md`). The only place that imports Capacitor.
- `ios/`, `capacitor.config.ts` — the native project (iOS only; there is no Android app). `pnpm cap sync` (Node 24) copies the bundle and the plugins in; `.github/workflows/app.yml` builds it in pull requests; `testflight.yml` sends it to TestFlight, by hand, on a release tag. See `docs/mobile.md`.
- `src/start.ts` — every request's first stop: the same-origin check, and CORS for the apps (token only, never cookies).
- `src/ui/motion.ts` — GSAP helpers for overlays, cards, popovers.
- `src/server/` — the run verifier (Node, plain `pg`): replays posted runs; only verified runs reach the board. It also starts seasons and sends the apps' notifications.
- Files named `*.server.ts` never reach the browser (TanStack Start refuses the build); server functions (`createServerFn`) live in plain files and may import them inside handlers.
- `/numbers` (`routes/numbers.tsx`, devs only, not in the apps) — next week's tower, enemy and upgrade numbers (`docs/balance.md`). The apps fetch numbers, never code (`docs/mobile.md`).

See `src/CLAUDE.md` for how the game code works.

## Working on it

- Verify gameplay changes in the browser, not just with `tsc`. In dev, `window.game` (on any screen once the game has loaded) exposes `S`, `cam`, `spawn`, `place`, `act` (logged actions), `update`, `simStep`, `planDig`, … for scripted checks (e.g. run `game.update(0.02)` in a loop).
- Any change under `core`, `config`, `geometry`, `world`, `towers`, `enemies` or `sim` is a new rules version: runs from clients still on the old version stay off the board. Keep sim code deterministic (see `src/CLAUDE.md`, Simulation); a scripted run whose saved history entry replays to `ok` with `pnpm verify-run` is the check.
- The browser pane may be hidden, which throttles `requestAnimationFrame`; drive `game.update` directly when timing matters.
- Runs that used the dev menu are not posted to the leaderboard (`S.devUsed`).
- Commit only when asked.

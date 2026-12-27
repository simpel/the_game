[![TestFlight](https://github.com/simpel/the_game/actions/workflows/testflight.yml/badge.svg)](https://github.com/simpel/the_game/actions/workflows/testflight.yml)

# Road

Minimal tower defense.

```sh
pnpm install
cp .env.example .env.local   # then set BETTER_AUTH_SECRET (openssl rand -base64 32)
pnpm db:start                # Postgres in Docker on :55432, migrated and seeded
pnpm dev                     # http://localhost:3000
pnpm build                   # -> .output/ (Node server) and dist-verifier/
```

- Stack: TanStack Start (React, server-rendered routes), Vite, TypeScript, Postgres + Prisma, Better Auth, Resend, GSAP (UI motion only, `src/ui/motion.ts`; canvas animates on the game clock). No CDN.
- Code: `src/` by concern: `routes` (one per screen), `game` (in-game React UI), `core` (state, types, events), `world` (road, terrain), `towers/<type>/`, `enemies/<type>/`, `sim`, `render`, `ui`, `input`, `online`, `auth`, `app`. See `CLAUDE.md` and `src/CLAUDE.md`.
- Deploy: `docs/deploy.md` (GitHub Actions → GHCR → Coolify).

## The game

- Drag towers from the tray onto the map; once placed, a tower stays put. Coins are the only currency, paid as each wave's health comes off.
- You start with the Dot. Frost, Long, Pulse and Healer are power-ups: unlock each once per run with coins, from the build menu, in any order.
- Tap a tower or the house for its menu: upgrades (no ceiling, the price climbs), heal or repair, sell (half back). The house adds more health, walls, its gun, a slow zone and a sonic bomb.
- The time button shows the break as a clock and the wave's progress; tap it for pause, play, fast and next wave (sending early pays extra if you hold).
- Diggers tunnel round your towers toward the house; block tunnels with gates. Gunners jam towers; the healer mends them.
- Lakes and mountains: the road goes round both, diggers tunnel through mountains, nothing crosses a lake.
- Drag to pan, pinch / wheel to zoom. Keys: P / Esc pause, F fast, N next wave, M mute.
- Score = road length. Runs are seeded and replayed on the server; only verified runs reach the leaderboard.

## Online

- Postgres (Road's own, beside the app on Coolify), through Prisma: `prisma/schema.prisma`, migrations in `prisma/migrations/` (additive only: the running version must keep working while the new one rolls out). The `migrate` container applies them on every deploy; new ones: `pnpm db:migrate`.
- Local: `pnpm db:start` (Postgres in Docker on :55432, migrated and seeded), settings in `.env.local` (see `.env.example`).
- Verified board: clients post each run with its seed and action log; the verifier container (`src/server/worker.ts`) replays it with the game's own simulation and only runs that replay to the claimed road reach the board. Unverified runs stay in the player's history.
- Dev menu (spawn any enemy, coins, goal, lives, clear): shown on localhost and for profiles with `role = 'dev'` — `update profiles set role = 'dev' where id = '<user id>';`. Runs that used it are not posted.
- Auth: Better Auth. One email (Resend) with a sign-in link and a 6-digit code; sessions in cookies, so pages render signed in.
- The game works offline; runs wait on the device until you're signed in and online.

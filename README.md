# Road

Minimal tower defense.

```sh
pnpm install
pnpm dev         # Vite, http://localhost:3000
pnpm build     # -> dist/
```

- Stack: Vite, TypeScript, `@supabase/supabase-js`, GSAP (UI motion only, `src/ui/motion.ts`; canvas animates on the game clock). No CDN.
- Code: `src/` by concern: `core` (state, types, events), `world` (road, terrain), `towers/<type>/`, `enemies/<type>/`, `sim`, `render`, `ui`, `input`, `online`, `app`. See `src/CLAUDE.md`.

Sign-in links only work from an allowed origin (currently localhost:3000 / 127.0.0.1:3000).

- The coin button (top right) opens a full-screen menu (game pauses): buy towers, and — when it pulses green — pick an upgrade: reach, tempo or coins. A gold + on it means you can afford a tower
- Coins buy towers (coin button, or tap an empty tray tower) and tower/depot upgrades (one coin each)
- Drag towers from the tray onto the map; drag a placed tower to move it; tap it to upgrade (reach, power or velocity) or remove
- Tap the depot to upgrade it: walls (+4 lives), guard gun, slow field
- The map starts zoomed out; tap near the road to zoom in and edit, tap empty ground to zoom back out. A toggle slides in on the right: build (+) or delete (bin: tap a tower to remove it). The corner button zooms back out
- Drag to pan, pinch / wheel to zoom, ‖ or P to pause, speaker button or M to mute
- Enemies stream in continuously; filling the kill goal gives a power-up and grows the road
- Diggers tunnel a new shortcut whenever none is being dug, steering around tower coverage toward the depot
- Quake towers cave in tunnels within range and hit diggers hard
- Lakes and mountains: the road goes round both, diggers tunnel through mountains, nothing crosses a lake
- Gunners shoot nearby towers and jam them for a moment
- Upgrades take a few seconds (ring around the tower); the tower holds fire meanwhile
- Score = road length

## Online (Supabase)

- Project `frlbhtyapcqzmfqdrumu`. Client config: `SB_URL` / `SB_KEY` in `src/config/supabase.ts` (publishable key; RLS enforces access).
- Schema: `supabase/migrations/` (`profiles` incl. `role`, `runs`, triggers). Idempotent and additive only (the old client must keep working while the new one rolls out). CI applies them on main before the deploy (`migrate` job); new ones: `supabase migration new <name>`.
- Verified board: clients post each run with its seed and action log; the verifier container (`src/server/worker.ts`) replays it with the game's own simulation and only runs that replay to the claimed road reach the board. Unverified runs stay in the player's history.
- Dev menu (spawn any enemy, coins, goal, lives, clear): shown on localhost and for profiles with `role = 'dev'` — `update public.profiles set role = 'dev' where id = '<user id>';`. Runs that used it are not posted.
- Auth: email magic link. Add the hosted URL to Auth → URL Configuration → Redirect URLs.
- Sign-in codes: set `OTP_CODE=true` once the Magic Link template includes `{{ .Token }}` (free tier needs custom SMTP to edit templates).
- Game works offline / without key; the account button only appears when the client initialises.

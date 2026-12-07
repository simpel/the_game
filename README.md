# Road

Minimal tower defense. Open `index.html`.

- Tap near the road to build, ▶ to send a wave
- Drag to pan, pinch / wheel to zoom
- Each cleared wave: pick a power-up, and the road grows
- Score = road length

## Online (Supabase)

- Project `frlbhtyapcqzmfqdrumu`. Client config: `SB_URL` / `SB_KEY` in `index.html` (publishable key; RLS enforces access).
- Schema: `supabase/migrations/20261207000000_road.sql` (`profiles`, `runs`, triggers). Idempotent.
- Auth: email magic link or 6-digit code. Add the site URL to Auth → URL Configuration → Redirect URLs.
- Game works offline / without key; the account button only appears when the client initialises.

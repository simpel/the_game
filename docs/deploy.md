# Deploy

Road runs at https://road.joelsanden.se on the same Hetzner server and Coolify as bibi (bibi: `docs/runbooks/deploy.md`, ADR 0013). Same model: GitHub Actions builds the image, the server only pulls it.

## Flow
1. Every PR and push runs `check` in `.github/workflows/ci.yml` (`pnpm build`: typecheck + Vite build).
2. On `main`, `publish-image` builds `Dockerfile` (Vite build served by nginx on port 80) and pushes `ghcr.io/simpel/the_game:<full sha>`.
3. `deploy` (`.github/workflows/deploy.yml`) opens an SSH tunnel to Coolify as bibi's tunnel-only `deploy` user, sets `IMAGE_TAG` on the Coolify Docker Compose resource (`docker-compose.prod.yml`), triggers a deploy, waits for Coolify's status `finished`, then polls `${WEB_ORIGIN}/health`.
4. Rollback: Actions → Rollback → Run workflow with an earlier full SHA.

Until `DEPLOY_HOST` is set in the `production` environment, the deploy job skips with a warning; CI and the image push still run.

## Local
- `pnpm docker:build` then `pnpm docker:run` → http://localhost:8080 (same image as production).
- `pnpm coolify` opens the tunnel to the Coolify UI at http://localhost:8000. Needs `COOLIFY_HOST` in `.env` (copy `.exampleenv`; same value as bibi's `.env`).

## First-time setup
1. **GHCR**: the repo is private, so the first pushed image is private. Set the `the_game` package to public (GitHub → Packages → the_game → Package settings), or the server cannot pull it. The game is public anyway.
2. **DNS** (Cloudflare, zone `joelsanden.se`): A record `road` → the server's IPv4 (`COOLIFY_HOST` in `.env`), proxy status **DNS only** (grey cloud), so Coolify's proxy can get the Let's Encrypt certificate.
3. **Coolify** (`pnpm coolify`): in a project (e.g. `road`) → New resource → Docker Compose (the compose file in git, as bibi) from the GitHub repo `simpel/the_game` (private: use the Coolify GitHub App or a deploy key), branch `main`, compose file `/docker-compose.prod.yml`.
   - Domain on `web`: `https://road.joelsanden.se:80`.
   - Environment: `IMAGE_TAG` = the SHA of the first green `publish-image` run.
   - Deploy once from the UI; check `https://road.joelsanden.se/health` and that the game loads.
   - Copy the resource UUID from its URL. API token: reuse bibi's only if Road is in the same Coolify team; otherwise create one in Road's team with *deploy* and *write*.
4. **GitHub** (`simpel/the_game` → Settings → Environments → `production`):
   - Secrets: `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_SSH_KNOWN_HOSTS` (same values as bibi's), `COOLIFY_TOKEN`, `COOLIFY_APP_UUID` (Road's resource).
   - Variable: `WEB_ORIGIN` = `https://road.joelsanden.se` (no trailing slash).
5. **Supabase**: Authentication → URL Configuration → add `https://road.joelsanden.se/` (and `https://road.joelsanden.se/**`) to Redirect URLs. Magic links use `location.origin + location.pathname`; without it sign-in links fail.
   - Migrations: secret `SUPABASE_ACCESS_TOKEN` (Supabase → Account → Access Tokens) on `production`; `SUPABASE_DB_PASSWORD` only if the CLI asks for it. Without the token the `migrate` job skips with a warning. The project ref is in `ci.yml` and `supabase/config.toml`.
   - Verifier: in Coolify, set `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API Keys → Secret keys → New secret key, e.g. named `verifier`; it starts with `sb_secret_`) on the Road resource. It only goes to the `verifier` container. Without it the verifier idles, runs stay `pending` and nothing reaches the board; nothing is lost, they are verified once it is set. Check it with the container's log (`verifier up, rules …`, then a line per run).
   - Rollback: both images (`ghcr.io/simpel/the_game` and `…/the_game/verifier`) exist only for SHAs from after the verifier was added; roll back no further than that.
   - First run: the history table is empty, so every migration in `supabase/migrations/` is replayed once; they are idempotent. To avoid that, mark the ones already applied: `supabase migration repair --status applied <timestamp> --linked`.
6. **Verify**: push to `main` and watch CI's `deploy` job go green.

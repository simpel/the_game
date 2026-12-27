# Deploy

Road runs at https://road.joelsanden.se on the same Hetzner server and Coolify as bibi (bibi: `docs/runbooks/deploy.md`, ADR 0013). Same model: GitHub Actions builds the image, the server only pulls it.

The server, its firewall and the Coolify settings live as code in the private repo [`simpel/infra`](https://github.com/simpel/infra). Its `apply` undoes changes made by hand in Coolify to anything in `coolify/apps/the_game.mjs`. Secret values, domains and deploys are not in it. A variable added to `docker-compose.prod.yml` also needs its name in that file.

## Flow
1. Every PR and push runs `check` in `.github/workflows/ci.yml` (`pnpm build`: typecheck + Vite build). It never publishes or deploys. PR titles must be Conventional Commits (`feat: …`, `fix: …`, `chore: …`; `.github/workflows/pr-title.yml`); PRs are squash-merged, so the title becomes the commit on `main`.
2. On every push to `main`, `.github/workflows/release.yml` runs release-please (shared workflow in `simpel/infra`), which opens or updates a release PR that bumps `version` in `package.json` and writes `CHANGELOG.md`. Merging that PR creates the `vX.Y.Z` tag and GitHub release.
3. Only then, `publish-image` builds `Dockerfile` into three images and pushes them: `ghcr.io/simpel/the_game:<full sha>` (the TanStack Start Node server, port 3000), `…/the_game/verifier:<sha>` and `…/the_game/migrate:<sha>`. Running the Release workflow by hand on `main` publishes and deploys `main`'s head without a new release.
4. `deploy` (shared `coolify-deploy.yml` in `simpel/infra`) opens an SSH tunnel to Coolify as bibi's tunnel-only `deploy` user, sets `IMAGE_TAG` on the Coolify Docker Compose resource (`docker-compose.prod.yml`), triggers a deploy, waits for Coolify's status `finished`, then polls `https://road.joelsanden.se/health`. On the server, `migrate` applies `prisma/migrations/` to Road's Postgres (the `db` service) and exits; `web` and `verifier` start only once it succeeded.
5. Rollback: Actions → Rollback → Run workflow with an earlier full SHA.

The web image also carries the iPhone and iPad app's over-the-air update, signed with the repository secret `APP_SIGNING_KEY` (`docs/mobile.md`); without the secret it carries none.

Until `DEPLOY_HOST` is set in the `production` environment, the deploy job skips with a warning; CI and the image push still run.

## Local
- `pnpm docker:build` then `pnpm docker:run` → http://localhost:8080 (same web image as production; uses `.env.local`, so `pnpm db:start` first and point `DATABASE_URL` at `host.docker.internal:55432`).
- `server/coolify-tunnel.sh` in `simpel/infra` opens the tunnel to the Coolify UI at http://localhost:8000.

## First-time setup
1. **GHCR**: the repo is private, so the first pushed image is private. Set the `the_game` package to public (GitHub → Packages → the_game → Package settings), or the server cannot pull it. The game is public anyway.
2. **DNS** (Cloudflare, zone `joelsanden.se`): A record `road` → the server's IPv4, proxy status **DNS only** (grey cloud), so Coolify's proxy can get the Let's Encrypt certificate.
3. **Coolify** (through the tunnel, see Local): in a project (e.g. `road`) → New resource → Docker Compose (the compose file in git, as bibi) from the GitHub repo `simpel/the_game` (private: use the Coolify GitHub App or a deploy key), branch `main`, compose file `/docker-compose.prod.yml`.
   - Domain on `web`: `https://road.joelsanden.se:3000`.
   - Environment: `IMAGE_TAG` = the SHA of the first green `publish-image` run; `POSTGRES_PASSWORD` (long, random); `BETTER_AUTH_SECRET` (`openssl rand -base64 32`); `BETTER_AUTH_URL` = `https://road.joelsanden.se`; `RESEND_API_KEY`; `EMAIL_FROM` (e.g. `Road <road@joelsanden.se>`, on a domain verified in Resend). For Apple and Google sign-in: `docs/sign-in.md`. For notifications: `docs/push.md`. `REPORTS_EMAIL`: who is told when a player reports a name (optional; `docs/store.md`).
   - The database lives in the `road-db` volume. Back it up (Coolify → the `db` service → Backups, or a scheduled `pg_dump`).
   - Deploy once from the UI; check `https://road.joelsanden.se/health` and that the game loads.
   - Copy the resource UUID from its URL. API token: reuse bibi's only if Road is in the same Coolify team; otherwise create one in Road's team with *deploy* and *write*.
4. **GitHub** (`simpel/the_game` → Settings → Environments → `production`):
   - Secrets: `DEPLOY_HOST`, `DEPLOY_SSH_KEY`, `DEPLOY_SSH_KNOWN_HOSTS` (same values as bibi's), `COOLIFY_TOKEN`, `COOLIFY_APP_UUID` (Road's resource).
   - Variable: `WEB_ORIGIN` = `https://road.joelsanden.se` (no trailing slash).
5. **Resend**: add and verify the sending domain (`joelsanden.se`: the DNS records Resend shows, in Cloudflare), create an API key with sending access, put it in Coolify as `RESEND_API_KEY`. Without it sign-in emails are only logged by `web`.
   - Promote yourself to dev after signing in once: `docker exec -it <db container> psql -U road -c "update profiles set role = 'dev' where id = (select id from \"user\" where email = '<you>')"`.
   - Rollback: the `migrate` image exists only for SHAs from after the move to Postgres; roll back no further than that.
6. **Verify**: push to `main` and watch CI's `deploy` job go green.

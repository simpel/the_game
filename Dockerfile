# Road: three images from one build, so they always share a commit.
#   web       the TanStack Start server (.output, Node) on port 3000 (the default target)
#   verifier  replays posted runs and runs the tuner (src/server/worker.ts), a Node service
#   migrate   applies prisma/migrations to the database, then exits (runs before web on every deploy)
# CI builds all three and pushes them to GHCR; Coolify runs them through docker-compose.prod.yml.
FROM node:24-slim AS deps
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml prisma.config.ts ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile

# migrate needs only the Prisma CLI and dotenv (prisma.config.ts), not the app's node_modules (~900 MB).
# Same versions as the lockfile installed above, read back from node_modules.
FROM deps AS migrate-deps
RUN mkdir /deps && cd /deps && echo '{"private":true}' > package.json \
  && npm install --no-audit --no-fund --no-update-notifier \
    "prisma@$(node -p "require('/app/node_modules/prisma/package.json').version")" \
    "dotenv@$(node -p "require('/app/node_modules/dotenv/package.json').version")"

FROM deps AS build
COPY . .
# the apps' bundle goes first: the website serves it to them as an update, signed (tools/appUpdate.ts; no key, no update)
RUN --mount=type=secret,id=app_signing_key pnpm build:app && pnpm app:update && pnpm build

FROM node:24-slim AS migrate
WORKDIR /app
COPY --from=migrate-deps /deps/node_modules ./node_modules
COPY package.json prisma.config.ts ./
COPY prisma ./prisma
USER node
CMD ["node_modules/.bin/prisma", "migrate", "deploy"]

# replays posted runs and writes verdicts; one bundled file, no node_modules
FROM node:24-slim AS verifier
WORKDIR /app
COPY --from=build /app/dist-verifier ./
USER node
CMD ["node", "worker.mjs"]

FROM node:24-slim AS web
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/.output ./.output
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]

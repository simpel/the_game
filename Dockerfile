# Road: static Vite build served by nginx on port 80 (the default target), and the run verifier
# (target `verifier`, a Node service). CI builds both and pushes them to GHCR; Coolify runs them through
# docker-compose.prod.yml.
FROM node:24-slim AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# replays posted runs and writes verdicts (src/server/worker.ts); one bundled file, no node_modules
FROM node:24-slim AS verifier
WORKDIR /app
COPY --from=build /app/dist-verifier ./
USER node
CMD ["node", "worker.mjs"]

FROM nginx:1.29-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80

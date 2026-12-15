# Runs behind a platform's own TLS-terminating edge (Fly.io, Render, Railway,
# a reverse proxy) — see TRUST_PROXY in server.js and README's "Running
# online" section. Not meant for LAN play: for that, run `bun run start` on bare
# metal, since it needs the host's real network interfaces for the LAN IP
# scan and the self-signed cert that a container can't usefully provide.
FROM oven/bun:1-slim AS deps

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

FROM node:22-slim

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules

COPY . .

ENV NODE_ENV=production
ENV TRUST_PROXY=1
ENV PORT=8080
EXPOSE 8080

# Probe GET /health (PR #4). TRUST_PROXY=1 makes the container serve plain
# HTTP on $PORT (8080 via ENV above), so plain http to 127.0.0.1 is the
# container path — not the local HTTPS :8443 dev path. Uses Node 22's global
# fetch so no wget/curl is needed in the slim image.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

CMD ["node", "server.js"]

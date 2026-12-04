# syntax=docker/dockerfile:1

# --- Build: install dependencies and produce the static site in /app/dist ---
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# --ignore-scripts: no install script runs in the image (supply-chain safety, and Husky needs no hooks here).
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# --- Serve: Caddy only, as a non-root user, plain HTTP behind the Coolify proxy ---
FROM caddy:2.10-alpine
# The official image grants Caddy the right to bind port 80 without root (cap_net_bind_service).
RUN addgroup -S zap && adduser -S -G zap -H zap \
 && chown -R zap:zap /data /config
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
USER zap
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q --spider http://127.0.0.1/ || exit 1

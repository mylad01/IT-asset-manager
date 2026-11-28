# ---- Build Stage ----
FROM node:22-bookworm-slim AS builder

# Native compilation toolchain kept strictly in the builder stage so sqlite3
# can compile against Bookworm's GLIBC if its prebuilt binary requires newer GLIBC.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install deterministic dependencies (honoring .npmrc ignore-scripts=true),
# then ensure sqlite3's native addon loads (prebuild first, source build fallback).
COPY package.json package-lock.json .npmrc ./
COPY scripts/lib/sqlite3DriverCheck.js ./scripts/lib/sqlite3DriverCheck.js

RUN npm ci \
  && (node scripts/lib/sqlite3DriverCheck.js || (cd node_modules/sqlite3 && ../../node_modules/.bin/node-gyp rebuild))

# Copy application source, verify retired-key gate + build Vite SPA,
# then strip devDependencies so the runtime image stays minimal.
COPY . .

RUN npm run build \
  && npm prune --omit=dev \
  && node -e "Promise.all([import('sqlite3'), import('better-sqlite3'), import('bcrypt')]).then(() => console.log('Native modules OK'))"

# ---- Runtime Stage ----
FROM node:22-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY --chown=node:node --from=builder /app/package.json /app/package-lock.json ./
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/dist ./dist
COPY --chown=node:node --from=builder /app/server ./server
COPY --chown=node:node --from=builder /app/shared ./shared
COPY --chown=node:node --from=builder /app/scripts ./scripts

# Ensure default app directories and /data mountpoint exist and are writable by `node`.
RUN mkdir -p /app/uploads /app/logs /app/backups /data \
  && chown node:node /app /app/uploads /app/logs /app/backups /data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server/index.js"]

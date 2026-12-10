# ---- Build Stage ----
FROM node:22-alpine AS builder

# Native compilation toolchain kept strictly in the builder stage so sqlite3
# can compile from source on Alpine (musl). The runtime stage gets none of it.
RUN apk add --no-cache python3 make g++

WORKDIR /app

# Compile native addons against the headers already in this image. Without it
# node-gyp downloads nodejs.org headers, so a slow prebuild CDN turns into a
# failed build even though the toolchain is present.
ENV npm_config_nodedir=/usr/local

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
FROM node:22-alpine AS runtime

# Patch OS packages shipped in the base image to close known CVEs.
RUN apk upgrade --no-cache

# Drop the bundled package managers. This stage only runs `node server/index.js`,
# and the npm / corepack / yarn trees are a steady source of base-image CVEs.
RUN rm -rf /usr/local/lib/node_modules/npm \
  /usr/local/lib/node_modules/corepack \
  /usr/local/bin/npm /usr/local/bin/npx \
  /usr/local/bin/corepack \
  /usr/local/bin/yarn /usr/local/bin/yarnpkg \
  /opt/yarn-v*

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Layer order: least to most frequently changed, so a server edit does not
# re-copy dist and a rebuild reuses every layer above it.
COPY --chown=node:node --from=builder /app/package.json ./
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/shared ./shared
COPY --chown=node:node --from=builder /app/scripts ./scripts
COPY --chown=node:node --from=builder /app/server ./server
COPY --chown=node:node --from=builder /app/dist ./dist

# Ensure default app directories and /data mountpoint exist and are writable by `node`.
RUN mkdir -p /app/uploads /app/logs /app/backups /data \
  && chown node:node /app /app/uploads /app/logs /app/backups /data

USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "server/index.js"]

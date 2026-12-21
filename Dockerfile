# syntax=docker/dockerfile:1
FROM node:22-alpine AS base

# Install dependencies (better-sqlite3 compiles a native module)
FROM base AS deps
RUN apk add --no-cache python3 make g++
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci

# Build the standalone Next.js server
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN mkdir -p public && npm run build

# Minimal runtime image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    DATA_DIR=/app/data

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs
# ffmpeg (Alpine's package) turns Marketing's animated promo cards into MP4 (lib/share-render/video.ts).
RUN apk add --no-cache ffmpeg

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
# The native SQLite binding isn't always picked up by output tracing; copy it explicitly.
COPY --from=deps /app/node_modules/better-sqlite3 ./node_modules/better-sqlite3
COPY --from=deps /app/node_modules/bindings ./node_modules/bindings
COPY --from=deps /app/node_modules/file-uri-to-path ./node_modules/file-uri-to-path
# Native PNG renderer for share cards (its platform binary is an optional dependency).
COPY --from=deps /app/node_modules/@resvg ./node_modules/@resvg
# Marketing's card worker is loaded by path; satori, which it imports, is traced (serverExternalPackages).
COPY --from=builder /app/lib/share-render/render-worker.mjs ./lib/share-render/render-worker.mjs

RUN mkdir -p /app/data /keys && chown nextjs:nodejs /app/data

USER nextjs
EXPOSE 3000
VOLUME ["/app/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]

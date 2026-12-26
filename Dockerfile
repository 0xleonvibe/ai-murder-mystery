# For a server of your own: docker compose up -d --build
# Takes node_modules along instead of Next's "standalone" output, so that the native part of better-sqlite3 is there.

FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# What only the next build or a developer would use stays out of the image.
RUN npm run build && rm -rf .next/cache && npm prune --omit=dev

FROM base AS runner
ENV NODE_ENV=production PORT=3000 DATABASE_PATH=/app/data/game.db
# The only folder the game writes to: the database, and the secret that signs the seats. Mount a volume here.
RUN useradd -m -u 1001 nextjs && mkdir data && chown nextjs:nextjs data
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json /app/next.config.ts ./
USER nextjs
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start"]

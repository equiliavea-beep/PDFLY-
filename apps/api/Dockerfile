# syntax=docker/dockerfile:1.7
# PDFly Flow — image API NestJS (+ migrations Prisma au démarrage)
FROM node:22-bookworm-slim AS build
WORKDIR /app

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.base.json ./
COPY prisma ./prisma
COPY packages ./packages
COPY apps/api ./apps/api

# Chaque package interne compile directement dans node_modules/@pdfly/<nom>.
RUN npx prisma generate \
  && npm run build:packages \
  && npm run build:api

# ---------------------------------------------------------------------------
FROM node:22-bookworm-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/dist ./apps/api/dist

# Le répertoire de stockage local (si STORAGE_DRIVER=local) doit être accessible à l'utilisateur non-root.
RUN mkdir -p /app/.storage && chown -R node:node /app/.storage

USER node
EXPOSE 4000

# Applique les migrations Prisma puis démarre l'API.
CMD ["sh", "-c", "npx prisma migrate deploy && node apps/api/dist/main.js"]

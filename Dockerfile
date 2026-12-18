# Image de production de l'API (ticket E8-01).
#
# Construction : docker build -t doztra-forms-api .
# Avant chaque démarrage d'une nouvelle version : node ace migration:run --force (même image).
# Configuration : uniquement par variables d'environnement (voir .env.example). Fichiers envoyés :
# /app/storage, à monter sur un volume. Derrière Docker, l'API voit l'adresse du réseau Docker :
# TRUSTED_PROXIES doit inclure le sous-réseau fixé de ce seul réseau (pas toute la plage Docker)
# pour que X-Forwarded-For (adresse du visiteur) soit cru.
FROM node:24-alpine AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

FROM base AS production-deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM deps AS build
COPY . .
RUN node ace build

FROM base AS production
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3333
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/build ./
RUN mkdir -p tmp storage && chown -R node:node tmp storage
USER node
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null "http://127.0.0.1:${PORT}/api/v1/health" || exit 1
CMD ["node", "bin/server.js"]

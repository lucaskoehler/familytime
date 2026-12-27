FROM node:22-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run check && npm test && npm run build

FROM node:22-alpine
LABEL org.opencontainers.image.source="https://github.com/lucaskoehler/familytime" \
      org.opencontainers.image.title="Familytime" \
      org.opencontainers.image.description="Familien-App: Kalender, Wetter und Ausflugsideen"
ENV NODE_ENV=production TZ=Europe/Berlin FAMILYTIME_DATA=/data PORT=8080
RUN apk add --no-cache tzdata && mkdir -p /data && chown node:node /data
WORKDIR /app
# Server ist komplett gebündelt, node_modules werden zur Laufzeit nicht gebraucht
COPY --from=build /src/dist ./
# Benutzer „node“ hat die UID 1000
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:8080/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.mjs"]

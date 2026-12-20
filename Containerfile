FROM docker.io/library/node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json tsconfig.json ./
RUN npm ci --ignore-scripts
COPY src ./src
COPY public ./public
RUN npm run build && npm prune --omit=dev --ignore-scripts

FROM docker.io/library/node:22-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/public ./public
COPY package.json server.js gateway.js relay.js ./
RUN mkdir /data && chown node:node /data
ENV DATA_DIR=/data TIZNAL_PRIVATE=1
USER node
EXPOSE 4173
CMD ["node", "server.js"]

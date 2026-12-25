FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json tsconfig.base.json ./
COPY shared ./shared
COPY ghost ./ghost
COPY server ./server
COPY client ./client
RUN mkdir -p node_modules/@rpg \
  && ln -s /app/shared node_modules/@rpg/shared \
  && ln -s /app/ghost node_modules/@rpg/ghost \
  && ln -s /app/server node_modules/@rpg/server \
  && ln -s /app/client node_modules/@rpg/client \
  && node shared/scripts/build-ts.mjs shared \
  && node shared/scripts/build-ts.mjs ghost \
  && node shared/scripts/build-ts.mjs server \
  && node shared/scripts/build-ts.mjs client

FROM node:22-alpine AS runtime
WORKDIR /app
COPY --from=builder --chown=node:node /app/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules/@rpg ./node_modules/@rpg
COPY --from=builder --chown=node:node /app/shared/package.json ./shared/package.json
COPY --from=builder --chown=node:node /app/shared/dist ./shared/dist
COPY --from=builder --chown=node:node /app/ghost/package.json ./ghost/package.json
COPY --from=builder --chown=node:node /app/ghost/dist ./ghost/dist
COPY --from=builder --chown=node:node /app/server/package.json ./server/package.json
COPY --from=builder --chown=node:node /app/server/dist ./server/dist
COPY --from=builder --chown=node:node /app/client/dist ./client/dist
ENV PORT=8080 NODE_ENV=production CLIENT_DIST_DIR=/app/client/dist
EXPOSE 8080
USER node
CMD ["node", "server/dist/index.js"]

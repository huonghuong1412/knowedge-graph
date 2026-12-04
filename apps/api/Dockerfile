FROM node:24-bookworm-slim AS build
WORKDIR /work
COPY tsconfig.services.json ./
COPY packages/contracts ./packages/contracts
COPY apps/api/package*.json ./apps/api/
WORKDIR /work/apps/api
RUN npm ci
COPY apps/api/ ./
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /work/apps/api/node_modules ./node_modules
COPY --from=build /work/apps/api/dist ./dist
COPY apps/api/migrations ./migrations
USER node
CMD ["node", "dist/apps/api/src/main.js"]

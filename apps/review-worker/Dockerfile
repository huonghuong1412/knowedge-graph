FROM node:24-bookworm-slim AS build
WORKDIR /work
COPY tsconfig.services.json ./
COPY packages/contracts ./packages/contracts
COPY apps/review-worker/package*.json ./apps/review-worker/
WORKDIR /work/apps/review-worker
RUN npm ci
COPY apps/review-worker/ ./
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /work/apps/review-worker/node_modules ./node_modules
COPY --from=build /work/apps/review-worker/dist ./dist
USER node
CMD ["node", "dist/apps/review-worker/src/main.js"]

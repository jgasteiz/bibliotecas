FROM node:24-bookworm-slim
WORKDIR /app
COPY ops/refresh/package.json ops/refresh/package-lock.json ./
RUN npm ci --omit=dev
COPY lib ./lib
COPY scripts/import-catalogue.js scripts/refresh-production.js scripts/refresh-catalogue-relations.sql ./scripts/
USER node
CMD ["node", "scripts/refresh-production.js"]

FROM node:26-bookworm-slim AS backend

WORKDIR /app/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci

COPY backend/ ./
RUN npm run build
RUN mkdir -p dados && chown -R node:node /app/backend

ENV NODE_ENV=production
ENV PORTA=8000
EXPOSE 8000

USER node

CMD ["npm", "run", "start"]

FROM node:26-bookworm-slim AS frontend

WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

ENV HOST=0.0.0.0
ENV PORT=3001
ENV NITRO_PORT=3001
ENV NITRO_HOST=0.0.0.0
EXPOSE 3001

CMD ["node", ".output/server/index.mjs"]

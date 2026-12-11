FROM node:26-bookworm-slim

WORKDIR /app/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci

COPY --chown=node:node backend/ ./
#RUN mkdir -p dados && chown -R node:node /app/backend

#ENV NODE_ENV=development

USER node

CMD ["npm", "run", "dev"]
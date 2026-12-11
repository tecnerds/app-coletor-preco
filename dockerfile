FROM node:26-bookworm-slim

WORKDIR /app/backend

COPY backend/package.json backend/package-lock.json ./
RUN npm ci

COPY --chown=node:node backend/ ./
# A API cria o banco em dados/; o usuário node precisa poder escrever ali.
RUN mkdir -p dados && chown -R node:node /app/backend

ENV PORTA=3000
EXPOSE 3000

USER node

CMD ["npm", "run", "dev"]

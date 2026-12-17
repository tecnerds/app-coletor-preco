# Gera os arquivos estáticos do frontend. Este estágio não roda em produção.
FROM node:26-bookworm-slim AS frontend

WORKDIR /app/frontend

COPY frontend/package*.json .
RUN npm i

COPY frontend/ .
RUN npm run build

# Servidor único: a API em /api e o frontend na raiz.
FROM node:26-bookworm-slim AS app

# O openssl gera o certificado autoassinado do HTTPS por IP (iniciar-servidor.sh).
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app/backend

COPY backend/package*.json .
RUN npm i

COPY backend/ ./
RUN npm run build
RUN mkdir -p dados certificado && chown -R node:node /app/backend

# O backend procura o frontend gerado em ../frontend/.output/public.
COPY --from=frontend /app/frontend/.output/public /app/frontend/.output/public

ENV NODE_ENV=production
ENV PORTA=8000
EXPOSE 8000

USER node

# Com IP_HTTPS, sobe em HTTPS com certificado autoassinado para o IP; sem ele, em HTTP.
CMD ["sh", "iniciar-servidor.sh"]

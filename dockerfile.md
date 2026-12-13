# Subir o app com Dockerfile

Este projeto não usa Docker Compose. Os containers usam o mesmo `dockerfile`, com targets separados para backend e frontend.

## 1. Acessar a raiz do projeto

```bash
cd /Users/patrick/projeto-programacao/app-coletor-preco/app-coletor-preco
```

## 2. Construir as imagens

Backend:

```bash
docker build --target backend -t coletor-backend:local -f dockerfile .
```

Frontend:

```bash
docker build --target frontend -t coletor-frontend:local -f dockerfile .
```

## 3. Criar a rede Docker

```bash
docker network create coletor-rede
```

Se a rede já existir, o Docker mostrará um aviso. O comando pode ser ignorado nesse caso.

## 4. Subir o backend

O banco SQLite é mantido no diretório local `backend/dados`. As variáveis secretas vêm de `backend/.env`, sem serem copiadas para a imagem.

```bash
docker rm -f coletor-backend 2>/dev/null || true

docker run -d \
  --name coletor-backend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 8000:8000 \
  --env-file backend/.env \
  -v "$(pwd)/backend/dados:/app/backend/dados" \
  coletor-backend:local
```

## 5. Subir o frontend

```bash
docker rm -f coletor-frontend 2>/dev/null || true

docker run -d \
  --name coletor-frontend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 3001:3001 \
  -e NUXT_API_URL=http://coletor-backend:8000 \
  coletor-frontend:local
```

## 6. Confirmar que está funcionando

Backend:

```bash
curl http://127.0.0.1:8000/health
```

Frontend e proxy da API:

```bash
curl http://127.0.0.1:3001/api/health
```

Abrir no navegador:

```text
http://127.0.0.1:3001
```

## 7. Consultar logs

```bash
docker logs --tail 100 coletor-backend
docker logs --tail 100 coletor-frontend
```

## 8. Derrubar os containers

```bash
docker rm -f coletor-frontend coletor-backend
```

Os dados em `backend/dados` permanecem no computador.

## Atualizar o backend ou o frontend

Backend:

```bash
docker build --target backend -t coletor-backend:local -f dockerfile .
docker rm -f coletor-backend

docker run -d \
  --name coletor-backend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 8000:8000 \
  --env-file backend/.env \
  -v "$(pwd)/backend/dados:/app/backend/dados" \
  coletor-backend:local
```

Frontend:

```bash
docker build --target frontend -t coletor-frontend:local -f dockerfile .
docker rm -f coletor-frontend

docker run -d \
  --name coletor-frontend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 3001:3001 \
  -e NUXT_API_URL=http://coletor-backend:8000 \
  coletor-frontend:local
```

## Pasta de dados e permissões (VPS/Linux)

O contêiner do backend roda como o usuário `node` (uid 1000). A pasta `backend/dados` vem do host, então precisa ser gravável por esse uid. Se ela foi criada pelo Docker como `root` ou por outra conta, a API não consegue abrir o banco e reinicia em loop. Nesse caso, o `docker logs` mostra `Não foi possível abrir o banco em <caminho> (usuário do processo: uid 1000; ...)`.

Conferir, sem alterar nada:

```bash
ls -ldn backend/dados
docker run --rm --entrypoint sh -v "$(pwd)/backend/dados:/app/backend/dados" coletor-backend:local -c 'id; touch /app/backend/dados/_teste && echo gravavel && rm /app/backend/dados/_teste'
```

Se o teste der `Permission denied`, faça backup e ajuste o dono:

```bash
cp -a backend/dados backend/dados.bak-$(date +%F)
sudo chown -R 1000:1000 backend/dados
docker restart coletor-backend
sleep 3
docker logs --tail 20 coletor-backend
curl -s http://127.0.0.1:8000/health
```

Ao subir, a API aplica as migrações pendentes no `coletor.db`. Por isso, antes de atualizar para uma versão com migração nova, faça a cópia de `backend/dados` (o comando acima já cria uma).

## Segurança

- Não copie `backend/.env` para o Dockerfile.
- Não coloque tokens ou senhas diretamente no Dockerfile.
- O `.env` é enviado ao container no momento da criação.
- Alterar o `.env` exige recriar o container do backend.
- Faça backup de `backend/dados/coletor.db` antes de migrações ou alterações estruturais.

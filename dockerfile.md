# Subir o app com Dockerfile

Este projeto não usa Docker Compose. Os containers usam o mesmo `dockerfile`, com targets separados para backend e frontend. Sem domínio, o frontend sobe em HTTPS pelo IP com um certificado autoassinado que ele mesmo gera (seção 5).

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

A porta 8000 responde só em `127.0.0.1`. O frontend fala com a API pela rede `coletor-rede`, e a internet não alcança a API direto.

```bash
docker rm -f coletor-backend 2>/dev/null || true

docker run -d \
  --name coletor-backend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 127.0.0.1:8000:8000 \
  --env-file backend/.env \
  -v "$(pwd)/backend/dados:/app/backend/dados" \
  coletor-backend:local
```

## 5. Subir o frontend em HTTPS

A câmera ao vivo e o login exigem HTTPS, mesmo sem domínio. Com `IP_HTTPS`, o frontend sobe em HTTPS e cria sozinho, na primeira vez, um certificado autoassinado para esse IP. Não há nada para gerar nem instalar. O volume `coletor-certificado` guarda o certificado entre atualizações, para o aviso do navegador não voltar a cada deploy. Se o IP mudar, o certificado é refeito quando o contêiner sobe.

Troque `<IP-DO-SERVIDOR>` pelo IP que os aparelhos usam para abrir o app:

```bash
docker rm -f coletor-frontend 2>/dev/null || true

docker run -d \
  --name coletor-frontend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 3001:3001 \
  -e NUXT_API_URL=http://coletor-backend:8000 \
  -e IP_HTTPS=<IP-DO-SERVIDOR> \
  -v coletor-certificado:/app/frontend/certificado \
  coletor-frontend:local
```

Na primeira visita, cada navegador mostra "Sua conexão não é particular", porque o certificado não vem de uma autoridade reconhecida:

- **Chrome:** Avançado › Ir para o site.
- **Safari (iPhone e Mac):** Mostrar Detalhes › visitar este site.

No iPhone, a câmera ao vivo pode exigir certificado confiável. Se ela não abrir, o leitor usa o modo foto, que funciona sem isso. O aviso some quando o domínio for comprado e o certificado for trocado por um de verdade.

Firewall do servidor, se o `ufw` estiver ativo: libere só `3001/tcp`.

## 6. Confirmar que está funcionando

Backend, dentro do servidor:

```bash
curl http://127.0.0.1:8000/health
```

Frontend e proxy da API, dentro do servidor (`-k` aceita o certificado autoassinado):

```bash
curl -k https://127.0.0.1:3001/api/health
```

Abrir no navegador, sempre com `https://`:

```text
https://<IP-DO-SERVIDOR>:3001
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

Os dados em `backend/dados` e o volume `coletor-certificado` permanecem.

## Atualizar o backend ou o frontend

Backend:

```bash
docker build --target backend -t coletor-backend:local -f dockerfile .
docker rm -f coletor-backend

docker run -d \
  --name coletor-backend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 127.0.0.1:8000:8000 \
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
  -e IP_HTTPS=<IP-DO-SERVIDOR> \
  -v coletor-certificado:/app/frontend/certificado \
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
- Só a porta 3001 do frontend fica exposta. O backend responde só em `127.0.0.1` do servidor.
- A chave do certificado fica no volume `coletor-certificado`, nunca no repositório nem na imagem.
- O certificado autoassinado é provisório: com domínio, troque por um certificado de verdade.
- Faça backup de `backend/dados/coletor.db` antes de migrações ou alterações estruturais.

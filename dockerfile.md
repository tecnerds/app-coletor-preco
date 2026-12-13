# Subir o app com Dockerfile

Este projeto não usa Docker Compose. Os containers usam o mesmo `dockerfile`, com targets separados para backend e frontend. Na VPS, o HTTPS fica num proxy Caddy na frente do frontend (seção 6).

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

A porta 8000 responde só em `127.0.0.1`. A internet alcança a API pelo proxy HTTPS (seção 6), e o frontend fala com ela pela rede `coletor-rede`.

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

## 5. Subir o frontend

A porta 3001 também responde só em `127.0.0.1`.

```bash
docker rm -f coletor-frontend 2>/dev/null || true

docker run -d \
  --name coletor-frontend \
  --network coletor-rede \
  --restart unless-stopped \
  -p 127.0.0.1:3001:3001 \
  -e NUXT_API_URL=http://coletor-backend:8000 \
  coletor-frontend:local
```

## 6. Subir o HTTPS pelo IP (proxy Caddy)

A câmera ao vivo e o login exigem HTTPS, mesmo sem domínio. O Caddy fica na frente do frontend, publica as portas 80 e 443 e emite o certificado para o IP da VPS com a CA interna dele. A configuração está em `proxy/Caddyfile`.

Volume dos dados do Caddy. Ele guarda a raiz da CA, então não apague:

```bash
docker volume create coletor-caddy-dados
```

Proxy, trocando `<IP-DA-VPS>` pelo IP público da VPS:

```bash
docker rm -f coletor-proxy 2>/dev/null || true

docker run -d \
  --name coletor-proxy \
  --network coletor-rede \
  --restart unless-stopped \
  -p 80:80 \
  -p 443:443 \
  -e IP_VPS=<IP-DA-VPS> \
  -v "$(pwd)/proxy/Caddyfile:/etc/caddy/Caddyfile:ro" \
  -v coletor-caddy-dados:/data \
  caddy:2
```

Se a porta 80 ou 443 já estiver ocupada, o `docker run` falha. Pare o serviço que a usa antes.

Raiz da CA, uma vez, depois que o proxy subir. O arquivo vai para a pasta do usuário, fora do repositório:

```bash
docker cp coletor-proxy:/data/caddy/pki/authorities/local/root.crt ~/coletor-raiz.crt
```

Se o caminho for outro, ache o arquivo com `docker exec coletor-proxy find /data -name root.crt`.

Instale `coletor-raiz.crt` em cada aparelho que vai usar o app. Sem isso, o navegador mostra aviso de certificado.

- **iPhone:** envie o arquivo (AirDrop ou e-mail) e instale o perfil em Ajustes › Geral › VPN e Gerenciamento de Dispositivo. Depois ative a confiança em Ajustes › Geral › Sobre › Ajustes de Confiança de Certificado.
- **Mac:** abra o arquivo, adicione ao chaveiro Sistema e marque "Confiar sempre" para SSL.
- **Windows:** instale em "Autoridades de Certificação Raiz Confiáveis".

Firewall da VPS, se o `ufw` estiver ativo: libere só `80/tcp` e `443/tcp`. Não precisa liberar 3001 nem 8000, que já ficam em `127.0.0.1`.

Se o IP da VPS mudar, recrie o proxy com o IP novo. O volume mantém a mesma raiz, então os aparelhos não precisam instalar de novo.

## 7. Confirmar que está funcionando

Backend, dentro da VPS:

```bash
curl http://127.0.0.1:8000/health
```

Frontend e proxy da API, dentro da VPS:

```bash
curl http://127.0.0.1:3001/api/health
```

Pelo HTTPS, de um aparelho com a raiz instalada (sem a raiz, use `curl -sk`):

```bash
curl https://<IP-DA-VPS>/api/health
```

Abrir no navegador:

```text
https://<IP-DA-VPS>
```

## 8. Consultar logs

```bash
docker logs --tail 100 coletor-backend
docker logs --tail 100 coletor-frontend
docker logs --tail 100 coletor-proxy
```

## 9. Derrubar os containers

```bash
docker rm -f coletor-proxy coletor-frontend coletor-backend
```

Os dados em `backend/dados` e o volume `coletor-caddy-dados` permanecem no computador.

## Atualizar o backend, o frontend ou o proxy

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
  -p 127.0.0.1:3001:3001 \
  -e NUXT_API_URL=http://coletor-backend:8000 \
  coletor-frontend:local
```

Proxy: depois de mudar `proxy/Caddyfile`, recrie o contêiner com o mesmo comando da seção 6. Não precisa de build.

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
- Só o proxy publica portas para a internet (80 e 443). Backend e frontend respondem só em `127.0.0.1` da VPS.
- Não apague o volume `coletor-caddy-dados`. Sem ele, a CA muda e os aparelhos precisam instalar a raiz de novo.
- Faça backup de `backend/dados/coletor.db` antes de migrações ou alterações estruturais.

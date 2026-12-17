# Subir o app com Dockerfile

Um contêiner só, sem Docker Compose: o backend serve a API em `/api` e o frontend na raiz, na mesma porta. O `dockerfile` gera o frontend num estágio à parte e copia o resultado para a imagem. Sem domínio, o servidor sobe em HTTPS pelo IP, com um certificado autoassinado que ele mesmo gera (seção 3).

Se o servidor ainda roda os contêineres `coletor-backend` e `coletor-frontend`, siga antes "Migrar da versão com dois contêineres".

## 1. Acessar a raiz do projeto

```bash
cd /Users/patrick/projeto-programacao/app-coletor-preco/app-coletor-preco
```

## 2. Construir a imagem

```bash
docker build -t coletor:local -f dockerfile .
```

## 3. Subir em HTTPS

A câmera ao vivo e o login exigem HTTPS, mesmo sem domínio. Com `IP_HTTPS`, o servidor sobe em HTTPS e cria sozinho, na primeira vez, um certificado autoassinado para esse IP. Não há nada para gerar nem instalar.

Troque `<IP-DO-SERVIDOR>` pelo IP que os aparelhos usam para abrir o app:

```bash
docker rm -f coletor 2>/dev/null || true

docker run -d \
  --name coletor \
  --restart unless-stopped \
  -p 3001:8000 \
  --env-file backend/.env \
  -e PORTA=8000 \
  -e IP_HTTPS=<IP-DO-SERVIDOR> \
  -v "$(pwd)/backend/dados:/app/backend/dados" \
  -v coletor-certificado:/app/backend/certificado \
  coletor:local
```

- O banco SQLite fica no diretório local `backend/dados`. As variáveis secretas vêm de `backend/.env`, sem serem copiadas para a imagem.
- O volume `coletor-certificado` guarda o certificado entre atualizações, para o aviso do navegador não voltar a cada deploy. Se o IP mudar, o certificado é refeito quando o contêiner sobe.
- Dentro do contêiner a porta é a 8000; para fora, a 3001.

Na primeira visita, cada navegador mostra "Sua conexão não é particular", porque o certificado não vem de uma autoridade reconhecida:

- **Chrome:** Avançado › Ir para o site.
- **Safari (iPhone e Mac):** Mostrar Detalhes › visitar este site.

No iPhone, a câmera ao vivo pode exigir certificado confiável. Se ela não abrir, o leitor usa o modo foto, que funciona sem isso. O aviso some quando o domínio for comprado e o certificado for trocado por um de verdade.

Firewall do servidor, se o `ufw` estiver ativo: libere só `3001/tcp`.

## 4. Confirmar que está funcionando

Dentro do servidor (`-k` aceita o certificado autoassinado):

```bash
curl -k https://127.0.0.1:3001/api/health
```

A resposta é `{"status":"ok"}`. Use sempre `/api/health`: fora de `/api`, qualquer endereço sem extensão devolve a página do app com status 200, mesmo `/health`.

Abrir no navegador, sempre com `https://`:

```text
https://<IP-DO-SERVIDOR>:3001
```

## 5. Consultar logs

```bash
docker logs --tail 100 coletor
```

## 6. Derrubar o contêiner

```bash
docker rm -f coletor
```

Os dados em `backend/dados` e o volume `coletor-certificado` permanecem.

## Atualizar

Construa a imagem de novo (seção 2) e repita o comando da seção 3. Backend e frontend são atualizados juntos.

## Migrar da versão com dois contêineres

Uma vez só, no servidor. O endereço continua `https://<IP-DO-SERVIDOR>:3001`.

1. Construa a imagem nova (seção 2).
2. Remova os contêineres antigos e a rede, que não é mais usada:

   ```bash
   docker rm -f coletor-frontend coletor-backend
   docker network rm coletor-rede
   ```

3. Passe o certificado para o usuário `node`. O contêiner antigo o gravou como `root`, e o novo não conseguiria ler (`EACCES: permission denied` no log, reiniciando em loop). Assim o certificado é mantido, e o aviso do navegador não volta:

   ```bash
   docker run --rm --user root --entrypoint chown \
     -v coletor-certificado:/app/backend/certificado \
     coletor:local -R node:node /app/backend/certificado
   ```

4. Suba o contêiner novo (seção 3) e confira (seção 4).

## Pasta de dados e permissões (VPS/Linux)

O contêiner roda como o usuário `node` (uid 1000). A pasta `backend/dados` vem do host, então precisa ser gravável por esse uid. Se ela foi criada pelo Docker como `root` ou por outra conta, a API não consegue abrir o banco e reinicia em loop. Nesse caso, o `docker logs` mostra `Não foi possível abrir o banco em <caminho> (usuário do processo: uid 1000; ...)`.

Conferir, sem alterar nada:

```bash
ls -ldn backend/dados
docker run --rm --entrypoint sh -v "$(pwd)/backend/dados:/app/backend/dados" coletor:local -c 'id; touch /app/backend/dados/_teste && echo gravavel && rm /app/backend/dados/_teste'
```

Se o teste der `Permission denied`, faça backup e ajuste o dono:

```bash
cp -a backend/dados backend/dados.bak-$(date +%F)
sudo chown -R 1000:1000 backend/dados
docker restart coletor
sleep 3
docker logs --tail 20 coletor
curl -sk https://127.0.0.1:3001/api/health
```

Ao subir, a API aplica as migrações pendentes no `coletor.db`. Por isso, antes de atualizar para uma versão com migração nova, faça a cópia de `backend/dados` (o comando acima já cria uma).

## Segurança

- Não copie `backend/.env` para o Dockerfile.
- Não coloque tokens ou senhas diretamente no Dockerfile.
- O `.env` é enviado ao container no momento da criação.
- Alterar o `.env` exige recriar o container.
- Só a porta 3001 fica exposta, e ela responde só em HTTPS. Sem `IP_HTTPS`, o servidor sobe em HTTP: não publique a porta na internet assim.
- A chave do certificado fica no volume `coletor-certificado`, nunca no repositório nem na imagem.
- O certificado autoassinado é provisório: com domínio, troque por um certificado de verdade.
- Faça backup de `backend/dados/coletor.db` antes de migrações ou alterações estruturais.

# Subir o app na VPS com Dockerfile

Um contêiner só, sem Docker Compose: o backend serve a API em `/api` e o frontend na raiz, na mesma porta. O `dockerfile` gera o frontend num estágio à parte e copia o resultado para a imagem.

Há dois jeitos de publicar, e o passo 5 tem um comando para cada um:

| | Endereço | HTTPS | Quando usar |
|---|---|---|---|
| **5A** | `https://preco.exemplo.com.br` | Apache e certbot, na porta 443 | Há um domínio. O Apache pode já servir outra aplicação na mesma VPS |
| **5B** | `https://203.0.113.10:3001` | O próprio contêiner, com certificado autoassinado | Não há domínio |

Na primeira vez, siga os passos 1 a 6 em ordem, no terminal da VPS. Depois disso, use só "Atualizar".

Se o servidor ainda roda os contêineres `coletor-backend` e `coletor-frontend`, siga "Migrar da versão com dois contêineres".

## 1. Acessar a raiz do projeto

```bash
cd ~/app-coletor-preco
```

Todos os comandos abaixo partem dessa pasta. Ajuste o caminho se o projeto estiver em outro lugar.

## 2. Preparar o `backend/.env`

O `.env` não vem no git. Crie o arquivo, se ainda não existir, e abra para editar:

```bash
[ -f backend/.env ] || cp backend/.env.example backend/.env
nano backend/.env
```

- `SEGREDO_JWT` é obrigatório: sem ele, o app não sobe. Gere um valor com `openssl rand -hex 32`. Trocar esse valor depois encerra as sessões abertas.
- `ANTHROPIC_API_KEY` é necessária para a IA ler a foto da embalagem.
- `CAMINHO_BANCO` deve ficar de fora ou valer `dados/coletor.db`. Um caminho do seu computador não existe no contêiner.
- `PORTA` e `IP_HTTPS` não devem estar aqui: vão no comando do passo 5. No 5A, um `IP_HTTPS` esquecido neste arquivo causa o erro 502.

Escreva `NOME=valor`, sem aspas e sem comentário na mesma linha. O Docker não remove nenhum dos dois, e eles viram parte do valor. Para conferir, este comando lista só os nomes das variáveis suspeitas, sem mostrar os valores:

```bash
grep -E "^[A-Za-z_]+=.*([\"']| #)" backend/.env | cut -d= -f1
```

Se não aparecer nada, está certo.

## 3. Preparar a pasta de dados

O banco SQLite e as fotos ficam em `backend/dados`, na VPS. O contêiner roda como o usuário `node` (uid 1000), então a pasta precisa ser dele. Se ela não existir, o Docker a cria como `root`, e o app fica reiniciando sem conseguir abrir o banco.

```bash
mkdir -p backend/dados
sudo chown -R 1000:1000 backend/dados
ls -ldn backend/dados
```

A última linha deve mostrar `1000 1000` como dono e grupo.

## 4. Construir a imagem

```bash
docker build -t coletor:local -f dockerfile .
```

## 5. Subir o contêiner

A câmera ao vivo e o login exigem HTTPS nos dois casos. Siga **só um** dos dois, sempre o mesmo a cada atualização.

### 5A. Com domínio, atrás do Apache

O navegador fala HTTPS com o Apache, na 443, e o Apache repassa em HTTP para o contêiner. Por isso o contêiner sobe **sem `IP_HTTPS`** e só aceita conexões da própria VPS (`127.0.0.1`):

```bash
docker rm -f coletor 2>/dev/null || true

docker run -d \
  --name coletor \
  --restart unless-stopped \
  -p 127.0.0.1:3001:8000 \
  --env-file backend/.env \
  -e PORTA=8000 \
  -v "$(pwd)/backend/dados:/app/backend/dados" \
  coletor:local
```

Nas atualizações, é só isso: vá para o passo 6. **Na primeira vez**, configure também o Apache:

**1. DNS.** No painel do domínio, crie um registro `A` do subdomínio apontando para o IP da VPS.

**2. Site no Apache.** Ative os módulos de proxy e crie o site. Troque `preco.exemplo.com.br` pelo seu subdomínio na primeira linha:

```bash
SUBDOMINIO=preco.exemplo.com.br

sudo a2enmod proxy proxy_http
sudo tee /etc/apache2/sites-available/coletor.conf > /dev/null <<EOF
<VirtualHost *:80>
    ServerName $SUBDOMINIO
    ProxyPreserveHost On
    ProxyPass / http://127.0.0.1:3001/
    ProxyPassReverse / http://127.0.0.1:3001/
    ErrorLog \${APACHE_LOG_DIR}/coletor-error.log
    CustomLog \${APACHE_LOG_DIR}/coletor-access.log combined
</VirtualHost>
EOF
sudo a2ensite coletor
sudo apache2ctl configtest && sudo systemctl restart apache2
```

**3. Certificado.** Peça o certificado. O certbot cria o site da 443 e redireciona o HTTP para HTTPS:

```bash
sudo certbot --apache -d $SUBDOMINIO --redirect
sudo certbot renew --dry-run
```

A outra aplicação do Apache não muda: ele escolhe o site pelo `ServerName`. No firewall, só a 80 e a 443 precisam estar abertas; a 3001, não.

### 5B. Sem domínio, pelo IP

Com `IP_HTTPS`, o servidor cria sozinho, na primeira vez, um certificado autoassinado para esse IP.

Antes de rodar, troque `203.0.113.10` pelo IP da VPS, o mesmo que os aparelhos usam para abrir o app. Escreva só os números, sem `<` e `>`:

```bash
docker rm -f coletor 2>/dev/null || true

docker run -d \
  --name coletor \
  --restart unless-stopped \
  -p 3001:8000 \
  --env-file backend/.env \
  -e PORTA=8000 \
  -e IP_HTTPS=203.0.113.10 \
  -v "$(pwd)/backend/dados:/app/backend/dados" \
  -v coletor-certificado:/app/backend/certificado \
  coletor:local
```

- O código longo que aparece no fim só indica que o contêiner foi criado. Quem diz se o app subiu é o passo 6.
- O volume `coletor-certificado` guarda o certificado entre atualizações, para o aviso do navegador não voltar a cada deploy. Se o IP mudar, o certificado é refeito quando o contêiner sobe.
- Dentro do contêiner a porta é a 8000; para fora, a 3001.

Firewall do servidor, se o `ufw` estiver ativo: libere só `3001/tcp`.

## 6. Confirmar que está funcionando

Na VPS:

```bash
sleep 3
docker ps --filter name=coletor
curl http://127.0.0.1:3001/api/health        # 5A
curl -k https://127.0.0.1:3001/api/health    # 5B (-k aceita o certificado autoassinado)
```

O esperado é `Up` na coluna `STATUS` e, no `curl` do seu caso, a resposta `{"status":"ok"}`. Só um dos dois responde: o outro dá erro porque o contêiner fala HTTP ou HTTPS, nunca os dois. Se aparecer `Restarting`, ou o `curl` responder `Connection refused`, vá para o passo 7.

Use sempre `/api/health`: fora de `/api`, qualquer endereço sem extensão devolve a página do app com status 200, mesmo `/health`.

Depois abra no navegador, sempre com `https://`: no 5A, `https://preco.exemplo.com.br`; no 5B, `https://203.0.113.10:3001`.

**Só no 5B**, na primeira visita, cada navegador mostra "Sua conexão não é particular", porque o certificado não vem de uma autoridade reconhecida:

- **Chrome:** Avançado › Ir para o site.
- **Safari (iPhone e Mac):** Mostrar Detalhes › visitar este site.

No iPhone, a câmera ao vivo pode exigir certificado confiável. Se ela não abrir, o leitor usa o modo foto, que funciona sem isso. Com domínio (5A), o aviso não aparece.

## 7. Se algo der errado

### O site abre com erro 502 ou 503 (5A)

O Apache está no ar, mas não conseguiu falar com o contêiner. Veja em que protocolo ele responde:

```bash
curl http://127.0.0.1:3001/api/health
curl -k https://127.0.0.1:3001/api/health
```

- **Só o segundo responde:** o contêiner subiu em HTTPS. Ele foi criado com `IP_HTTPS`, no comando ou no `backend/.env`. Tire a variável e repita o 5A.
- **Nenhum responde:** o contêiner não está no ar. Siga abaixo.
- **O primeiro responde:** o problema está no Apache. Veja `sudo tail /var/log/apache2/coletor-error.log`.

### O contêiner fica reiniciando

`Restarting` quer dizer que o app sai com erro ao subir e o Docker tenta de novo. O motivo está no log:

```bash
docker logs --tail 30 coletor
```

| No log aparece | Causa | Correção |
|---|---|---|
| `Não foi possível abrir o banco em ...` | `backend/dados` não é do uid 1000, ou `CAMINHO_BANCO` aponta para fora de `dados` | A (ou C, se for o caminho) |
| `Permission denied` ou `EACCES` em `certificado/...` | O volume do certificado é do `root`, por causa de um contêiner antigo | B |
| `SEGREDO_JWT é obrigatório em produção` | Falta a variável no `backend/.env` | C |
| `IA_LIMITE_DIARIO inválido` ou `IMAGENS_LIMITE_DIARIO inválido` | Valor com aspas ou com comentário na mesma linha | C |
| `IP_HTTPS precisa ser um endereço IP` | O IP do passo 5B não foi trocado direito | Repita o passo 5B |

#### A. Pasta de dados

```bash
sudo chown -R 1000:1000 backend/dados
docker restart coletor
```

#### B. Volume do certificado (só no 5B)

```bash
docker run --rm --user root --entrypoint chown \
  -v coletor-certificado:/app/backend/certificado \
  coletor:local -R node:node /app/backend/certificado
docker restart coletor
```

#### C. Variáveis do `.env`

Corrija o `backend/.env` (passo 2) e repita o passo 5. O `docker restart` não basta, porque o `.env` só é lido quando o contêiner é criado.

Depois de qualquer correção, confira de novo com o passo 6.

## Atualizar

1. Traga o código novo e construa a imagem. O app continua no ar enquanto isso:

   ```bash
   cd ~/app-coletor-preco
   git pull
   docker build -t coletor:local -f dockerfile .
   ```

2. Pare o app e copie os dados. Ao subir, a API aplica as migrações pendentes no banco, e a cópia é o que permite voltar atrás:

   ```bash
   docker rm -f coletor
   mkdir -p ~/backup-coletor
   sudo cp -a backend/dados ~/backup-coletor/dados-$(date +%F-%H%M)
   ```

   Guarde a cópia fora do projeto. Dentro de `backend/`, ela entraria na imagem no próximo build.

3. Suba de novo com **o mesmo comando do passo 5 que você já usa** (5A ou 5B) e confira (passo 6).

### Uma vez só: versão com administrador

A partir da migração `006`, só o administrador cria contas, e **a conta mais antiga vira a dele**. Confira qual é antes de atualizar, com o app ainda no ar:

```bash
docker exec coletor node -e '
const { DatabaseSync } = require("node:sqlite");
const banco = new DatabaseSync("dados/coletor.db", { readOnly: true });
console.table(banco.prepare("SELECT id, nome, email, criado_em FROM usuarios ORDER BY id").all());
'
```

- **A primeira da lista é a sua:** atualize normalmente.
- **Não é:** atualize e, depois do passo 6, torne a sua conta administradora com o comando abaixo. Em seguida, mude o perfil da outra em Perfil › Usuários.

Depois de atualizar, entre em Perfil › Usuários e desative as contas que você não reconhece. Até esta versão, qualquer pessoa com o endereço podia criar uma.

## Tornar uma conta administradora

Serve também para recuperar o acesso, se o administrador sair ou for desativado. Troque o e-mail na última linha:

```bash
docker exec coletor node -e '
const { DatabaseSync } = require("node:sqlite");
const banco = new DatabaseSync("dados/coletor.db");
const { changes } = banco.prepare("UPDATE usuarios SET perfil = ?, ativo = 1 WHERE email = ?").run("admin", process.argv[1]);
console.log(changes === 1 ? "Conta agora é administradora" : "E-mail não encontrado");
' voce@exemplo.com
```

## Derrubar o contêiner

```bash
docker rm -f coletor
```

Os dados em `backend/dados` e o volume `coletor-certificado` permanecem.

## Migrar da versão com dois contêineres

Uma vez só, na VPS. Com o passo 5B, o endereço do app continua o mesmo.

1. Faça os passos 1 a 4.
2. Remova os contêineres antigos e a rede, que não é mais usada:

   ```bash
   docker rm -f coletor-frontend coletor-backend
   docker network rm coletor-rede
   ```

3. Se for usar o 5B, passe o certificado para o usuário `node`, com o primeiro comando da correção B do passo 7. O contêiner antigo o gravou como `root`, e o novo não conseguiria ler. Assim o certificado é mantido, e o aviso do navegador não volta.
4. Suba o contêiner novo (passo 5) e confira (passo 6).

## Segurança

- Não copie `backend/.env` para o Dockerfile.
- Não coloque tokens ou senhas diretamente no Dockerfile.
- No 5A, a porta 3001 só atende a própria VPS, por causa do `127.0.0.1` em `-p`. Não tire esse endereço: sem ele, o app ficaria aberto na internet em HTTP, com as senhas legíveis no caminho.
- No 5B, só a porta 3001 fica exposta, e ela responde só em HTTPS.
- No 5B, a chave do certificado fica no volume `coletor-certificado`, nunca no repositório nem na imagem.
- O certificado autoassinado é provisório: com domínio, passe para o 5A.
- Faça backup de `backend/dados` antes de atualizar (seção "Atualizar").

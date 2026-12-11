# Coletor de Preço: frontend

Frontend Nuxt 4 + Vuetify 3 do Coletor de Preço, para o Safari do iPhone 17e e para notebook. A API fica em [`../backend`](../backend/README.md).

## Stack

| Item | Versão (`package.json`) | Instalada (`package-lock.json`) |
|---|---|---|
| Nuxt | `^4.7.1` | 4.7.1 |
| Vue | `^3.5.46` | 3.5.47 |
| Vue Router | `^5.6.0` | 5.7.0 |
| Vuetify | `^3.13.8` | 3.13.8 |
| vuetify-nuxt-module | `^1.0.0-rc.7` | 1.0.0-rc.8 |
| @mdi/js | `^7.4.47` | 7.4.47 |
| vue-qrcode-reader | `^5.7.3` | 5.7.3 |
| zxing-wasm | `1.1.3` (fixa) | 1.1.3 |
| TypeScript | `~5.9.3` | 5.9.3 |
| vue-tsc | `^3.3.14` | 3.4.1 |
| Vitest | `^5.1.2` | 5.1.2 |
| @nuxt/test-utils | `^4.4.0` | 4.5.0 |
| @vue/test-utils | `^2.6.0` | 2.6.0 |
| happy-dom | `^21.0.4` | 21.0.4 |

> O TypeScript aqui é a 5.9 porque o `vue-tsc` não funciona com o TypeScript 7, que é o usado no backend.

## Como rodar em desenvolvimento

| Ordem | Onde | Comando | Porta |
|---|---|---|---|
| 1 | `backend/` (API, com `PORTA=3000` no `.env`) | `npm install` e `npm run dev` | 3000 |
| 2 | `frontend/` | `npm install` e `npm run dev` | 3001 |
| 3 | navegador | abrir `http://localhost:3001` | |

- O `npm install` em `frontend/` roda `nuxt prepare` (script `postinstall`).
- A rota `server/api/[...].ts` repassa `/api/**` para a API (`server/utils/proxy-api.ts`). O destino vem de `runtimeConfig.apiUrl`: `API_URL`, ou `http://localhost:3000` por padrão. Como o navegador chama `/api` no mesmo host do Nuxt, não há CORS.
- O proxy remove os cabeçalhos de conexão da API (`Connection`, `Keep-Alive`). Com HTTPS o dev server usa HTTP/2, que recusa esses cabeçalhos.
- Para apontar para outra API: `API_URL=http://outra-maquina:3000 npm run dev`.

## Scripts

| Script | Comando | Função |
|---|---|---|
| `dev` | `nuxt dev` | Sobe o app em `localhost:3001` com recarga automática |
| `dev:rede` | `nuxt dev --host 0.0.0.0` | Igual ao `dev`, mas aceita conexões da rede local (celular no mesmo Wi-Fi) |
| `dev:https` | `nuxt dev --host 0.0.0.0 --https ...` | Igual ao `dev:rede`, em HTTPS com `certs/cert.pem` e `certs/key.pem` (câmera ao vivo no celular) |
| `build` | `nuxt build` | Gera o build de produção (`.output/`) |
| `preview` | `nuxt preview` | Roda o build localmente |
| `postinstall` | `nuxt prepare` | Roda sozinho após `npm install` |
| `test` | `vitest run` | Roda os projetos `unit` e `nuxt` uma vez |
| `test:watch` | `vitest` | Testes em modo watch |
| `typecheck` | `nuxt typecheck` | Checa os tipos com `vue-tsc` |
| `icones` | `node scripts/gerar-icones.mjs` | Gera os PNGs de `public/icones/` |

## Estrutura

O código fica direto em `frontend/`, sem a pasta `app/`. Quando `app/` não existe, o Nuxt 4 usa a raiz como `srcDir`.

```
frontend/
├── app.vue               Raiz: v-app + NuxtLayout + NuxtPage
├── assets/css/global.css Estilos globais
├── layouts/              default.vue (menu) · autenticacao.vue (login e cadastro)
├── pages/                Telas (roteadas pelo nome do arquivo)
├── components/           Apresentação: formulários, cartões, leitor de código
├── composables/          Estado e regras (useColeta, useEstoque, useIdentificacao, useCompletarCadastro...)
├── servicos/             Chamadas HTTP (recebem o $api); estoque.ts, movimentos.ts e importacao.ts no estoque
├── plugins/              01.sessao.ts (cookies ↔ estado) · 02.api.ts ($api)
├── middleware/           autenticacao.global.ts · loja-selecionada.ts
├── utils/                Funções puras (ean, preco, quantidade, erros, camera, navegacao...)
├── types/                api.ts (coleta, produtos, lojas) · estoque.ts (contrato de estoque e importação)
├── server/               Proxy /api → API (api/[...].ts + utils/proxy-api.ts)
├── public/               manifest e ícones do PWA
├── scripts/              gerar-icones.mjs (npm run icones)
└── tests/                unit/ · components/ · nuxt/ (ver "Testes")
```

| Pasta | Responsabilidade |
|---|---|
| `pages/`, `components/` | Só apresentação. Sem regra de negócio e sem `fetch` |
| `composables/` | Lógica e estado da tela (ex.: a máquina de estados de `useColeta`) |
| `servicos/` | Chamadas HTTP, sem estado. Recebem o `$api` como parâmetro |
| `utils/` | Funções puras, sem Vue e sem Nuxt |
| `plugins/` | Inicialização: restaura a sessão e cria o cliente `$api` |
| `middleware/` | Proteção de rotas e redirecionamentos |

### Sessão

- O token (`useTokenAcesso`) e a loja atual (`useLojaAtual`) ficam em `useState`, definidos em `composables/useSessao.ts`. É a fonte síncrona usada no app inteiro.
- O plugin `plugins/01.sessao.ts` cria os cookies `token_acesso` (8 h) e `loja_atual` (30 dias), copia os valores para o `useState` e grava de volta a cada mudança. Os cookies só servem para sobreviver a recargas.
- O motivo: os refs de `useCookie` criados dentro de componentes não são compartilhados de forma síncrona. Por isso o `useCookie` fica só no plugin.
- O plugin `02.api.ts` cria o `$api` com o `Authorization: Bearer` e, em um `401` fora de `/auth/login` e `/auth/cadastro`, limpa a sessão e leva para `/login?expirou=1`.

## Telas

| Rota | Layout | O que faz |
|---|---|---|
| `/login` | autenticacao | Entra com e-mail e senha. Aceita `?redirecionar=` e `?expirou=1` |
| `/cadastro` | autenticacao | Cria conta e entra logo em seguida |
| `/loja` | default | Lista as lojas, filtra e escolhe a loja atual. "Nova loja" cria uma |
| `/coletar` | default | Tela principal da coleta (exige loja escolhida) |
| `/consultar` | default | **Preço** (tela inicial): busca por nome, código da loja ou código de barras e mostra o preço da loja atual em destaque, com as outras lojas abaixo. Não registra coleta e exige loja escolhida |
| `/produtos` | | Redireciona para `/consultar` (a busca de produtos foi unificada com a de preço) |
| `/produtos/[id]` | default | Dados do produto e último preço em cada loja, com o mais barato em destaque (aberto pela coleta e pelo histórico) |
| `/historico` | default | Lista paginada das coletas ("Carregar mais"). Switch "Só a loja atual" |
| `/perfil` | default | Nome, e-mail, loja atual (com "Trocar") e "Sair" |
| `/estoque` | default | Saldos da loja própria atual, com busca e filtros (negativos, zerados). Botões para Entrada, Inventário e Importar vendas. Se a loja não for própria, oferece marcá-la |
| `/estoque/[produtoId]` | default | Extrato do produto: movimentos com saldo acumulado ("Carregar mais") |
| `/estoque/entrada` | default | Registra compra: busca o produto por EAN (bipar, digitar ou leitor USB) ou por nome, depois quantidade, custo e documento |
| `/estoque/inventario` | default | Contagem contínua: bipar, informar a quantidade contada e salvar. Mostra o saldo do sistema e a diferença antes de salvar |
| `/estoque/importar` | default | Importa o JSON de vendas: prévia com totais e conflitos, confirmação só sem conflitos, e histórico de importações |
| `/` | | Redireciona para a página inicial, `/consultar` (`PAGINA_INICIAL` em `utils/navegacao.ts`) |

Estoque e importação só funcionam em **loja própria**. A marcação é feita no cadastro da loja (checkbox "Loja própria") ou pela tela `/estoque`, e aparece como chip "Própria" na lista de `/loja`.

### Fluxo de coleta (`/coletar`)

```
bipar ou digitar o EAN → produto encontrado (mostra o cartão e o preço)
                       → produto não encontrado (cadastro rápido) → preço → salvar
```

- **Celular:** o botão "Escanear código" abre o leitor em tela cheia. "Digitar o código" mostra o campo manual.
- **Notebook:** o campo de EAN já abre em foco. Ele aceita leitor USB/Bluetooth, que funciona como teclado: digita o código e manda Enter. Enter dispara a busca. "Usar webcam" é a opção secundária.
- Depois de salvar, o app mostra "Preço salvo". No notebook o foco volta ao EAN. No celular a câmera só reabre por toque, por causa do iOS.
- A coleta é enviada sem `coletadoEm`: a data é definida pelo servidor.

### Preço (`/consultar`)

Feita para o repositor responder ao cliente quanto custa um produto na loja.

```
digitar nome, código da etiqueta ou EAN → lista com o preço da loja ao lado (GET /lojas/:id/precos)
                                        → tocar num produto → preço da loja grande + outras lojas
escanear, ou digitar o EAN e dar Enter  → direto no produto (GET /produtos/ean/:ean/precos)
                                        → não encontrado → "Busque pelo nome" + "Fotografar a frente" + "Cadastrar na coleta"
"Fotografar produto" (foto da frente)   → a IA lê a embalagem (POST /lojas/:id/identificacoes)
                                        → achou pelo EAN impresso ou pela etiqueta → direto no produto
                                        → achou pelo nome → "É este produto?" (até 5) / "Nenhum destes" (busca já preenchida)
produto com cadastro incompleto         → "Cadastro incompleto · Completar agora" → assistente em 3 passos
```

- **Busca:**
  - Todas as palavras precisam estar no nome; maiúsculas e acentos não importam ("cafe pilao" acha "CAFÉ PILÃO").
  - O código da etiqueta vale com ou sem zeros à esquerda (`2482` acha `002482`).
  - O resultado exato vem primeiro.
  - A busca espera 300 ms depois da digitação.
- **Produto:**
  - O preço da loja aparece grande (`CartaoPrecoLoja`), com os selos Promoção e Menor preço e a data da última coleta.
  - Sem coleta na loja, mostra "Sem preço registrado nesta loja".
  - As outras lojas vêm abaixo (`CartaoUltimoPreco`), e "Atualizar preço" leva a `/coletar?ean=`.
- **Foto do produto** (`ImagemProduto` + `useImagemProduto`, só exibição):
  - Ao abrir o produto, o app pede a foto (`GET /produtos/:id/imagem`). Se ainda não houver, a API tenta o Open Food Facts nessa hora, com limite diário.
  - A foto própria vem do cadastro completado pela câmera (ver abaixo) e já está pronta para e-commerce.
  - Na lista, cada produto com foto mostra a miniatura; sem foto, um ícone de embalagem.
  - As imagens vêm de `/api/imagens/...`, sem token.
- **Fotografar produto** (`BotaoFotografarProduto` + `useIdentificacao`, `ListaCandidatos`):
  - No celular fica logo abaixo de "Escanear código de barras"; no notebook, ao lado de "Usar webcam".
  - O botão abre a câmera nativa (`capture="environment"`). A foto é reduzida para JPEG de até 1600 px (`reduzirFoto` em `utils/imagem.ts`) antes do envio.
  - Sem IA, a API avisa, e o repositor segue pelo código de barras ou pela busca.
  - Digitar uma busca substitui o resultado da foto.
- **Completar o cadastro** (`CartaoCadastroIncompleto` + `AssistenteCadastro` + `useCompletarCadastro`):
  - Ao abrir o produto, o app pede `GET /produtos/:id/cadastro`. Se faltar EAN, marca, categoria, subcategoria ou foto, aparece o cartão "Cadastro incompleto".
  - **Passo 1, foto:** o repositor fotografa a frente da embalagem. Se o produto foi achado pela foto, ela é reaproveitada e a IA não é chamada de novo. O app mostra a foto de e-commerce (1200×1200, fundo branco) e o repositor confirma "é este produto". Sem o recorte configurado, o cadastro segue sem a foto.
  - **Passo 2, código de barras:** o repositor escaneia com o mesmo leitor ao vivo, ou digita. O app mostra o EAN grande e as checagens da API: dígito verificador, ERP, outro produto e o número impresso na foto. Um bloqueio impede a confirmação e diz o motivo.
  - **Passo 3, revisão:** lista o que será preenchido, só nos campos vazios. As sugestões da IA (marca, categoria e subcategoria) podem ser desmarcadas. "Salvar" grava tudo junto.
  - Depois de salvar, o produto aberto já mostra o EAN e a foto novos. "Desfazer" volta o que foi gravado.
- **Leitura:**
  - **Celular:** o botão "Escanear código de barras" fica sempre no topo, e o campo não abre o teclado sozinho.
  - **Notebook:** o campo abre em foco para o leitor USB. Depois do Enter ele é limpo para o próximo código.
- **Respostas atrasadas:** `useConsultaPreco` as descarta, então ao bipar ou digitar em sequência só vale a última.

## Layout responsivo

| Largura | Layout |
|---|---|
| menor que 960px (`mobileBreakpoint: 'md'`) | barra inferior (`v-bottom-navigation`) e diálogos em tela cheia |
| 960px ou mais | menu lateral permanente (`v-navigation-drawer`) e diálogos modais |

- A safe-area do iPhone (notch e indicador de início) é medida por `composables/useAreaSegura.ts`, que lê `env(safe-area-inset-*)` por meio de uma sonda no DOM. O layout `default.vue` usa esses valores na barra superior e na inferior.
- O menu tem 5 itens: Preço, Coletar, Estoque, Histórico e Perfil. Eles ficam em `utils/navegacao.ts` e valem para as duas barras.

## Leitor de código de barras

- Componente `components/LeitorCodigoBarras.vue`, com `vue-qrcode-reader`.
- Formatos: EAN-13, EAN-8, UPC-A e UPC-E. Câmera traseira (`facingMode: 'environment'`).
- O wasm do zxing é servido pelo próprio app (import `?url` com `setZXingModuleOverrides`), não pela CDN da biblioteca.
- O `zxing-wasm` está fixado em `1.1.3`, a mesma versão que o `barcode-detector` 2.2.2 (dependência do `vue-qrcode-reader`) usa. **Atualize os dois juntos.**
- A câmera ao vivo exige contexto seguro (HTTPS ou `localhost`). Erros de permissão, de câmera ausente ou de contexto inseguro viram mensagem em `utils/camera.ts`.
- **Modo foto:** sem contexto seguro (`cameraAoVivoDisponivel()` em `utils/camera.ts`), ou se a câmera ao vivo falhar, o leitor mostra "Fotografar o código". É um `<input type="file" capture="environment">` (`QrcodeCapture`): o iPhone abre a câmera, a foto é lida pelo mesmo zxing-wasm e não precisa de HTTPS. Foto sem código mostra um aviso para tentar de novo.

## Testando no iPhone pela rede local

### Sem HTTPS (modo foto)

```bash
# backend/: API
npm run dev
# frontend/: Nuxt aceitando conexões da rede
npm run dev:rede
```

- No iPhone, no mesmo Wi-Fi, abra `http://<IP-do-Mac>:3001`. O IP sai de `ipconfig getifaddr en0`.
- Só a porta 3001 precisa estar acessível: o Nuxt repassa `/api` para a API no próprio Mac.
- A câmera funciona no **modo foto** ("Fotografar o código"). A câmera ao vivo continua exigindo HTTPS, que é regra do navegador.
- Se o macOS perguntar se o `node` pode receber conexões, permita.

### Com HTTPS (câmera ao vivo)

Para a câmera ao vivo no iPhone é preciso HTTPS com certificado confiável. O script `dev:https` sobe o Nuxt em HTTPS usando os arquivos de `certs/`. A API continua em HTTP no próprio Mac, porque só o Nuxt fala com o celular.

#### 1. Gerar o certificado (no Mac, uma vez)

```bash
brew install mkcert
mkcert -install   # opcional: faz o navegador do Mac confiar no certificado (pede a senha)
cd frontend && mkdir -p certs
mkcert -cert-file certs/cert.pem -key-file certs/key.pem <IP-do-Mac> localhost
```

- A pasta `certs/` já está no `.gitignore`. Se o IP do Mac mudar, gere o certificado de novo.

#### 2. Instalar a CA do mkcert no iPhone (uma vez)

1. Envie o `rootCA.pem` (pasta de `mkcert -CAROOT`) por AirDrop e instale o perfil em **Ajustes › Geral › VPN e Gerenciamento de Dispositivo**.
2. Ative a confiança em **Ajustes › Geral › Sobre › Ajustes de Confiança de Certificado**.

#### 3. Subir e abrir

```bash
# backend/: API
npm run dev
# frontend/: Nuxt em HTTPS, aceitando conexões da rede
npm run dev:https
```

- No Safari, abra `https://<IP-do-Mac>:3001`.

### Checklist no iPhone (Safari iOS)

- [ ] **Câmera:** pede permissão; usa a traseira; lê EAN-13, EAN-8 e UPC; com permissão negada, leva ao campo manual; abrir e fechar o leitor várias vezes funciona.
- [ ] **Teclado:** teclado decimal no preço e numérico no EAN; sem zoom automático; o botão "Salvar" não fica coberto.
- [ ] **Safe-area:** a barra inferior não fica sob o indicador de início, e o topo não fica sob o notch.
- [ ] **Uma mão:** o fluxo de coleta inteiro é alcançável com o polegar.
- [ ] **Sessão expirada:** volta ao login com o aviso e, depois de entrar, retorna à rota original.
- [ ] **PWA:** "Adicionar à Tela de Início" abre em modo standalone; é preciso entrar de novo; a câmera funciona nesse modo.
- [ ] **Fluxo completo:** bipar → produto novo → cadastrar → preço → salvar → próximo item.
- [ ] **Fotografar produto:** a câmera traseira abre; um produto com EAN impresso abre direto; um produto sem EAN mostra "É este produto?".
- [ ] **Completar cadastro:** foto → "Confirmo: é este produto" → escanear → "Confirmo o código de barras" → Salvar → o EAN e a foto aparecem → Desfazer.

### Checklist no notebook (Chrome e Safari do macOS; 1366×768 e 1920×1080)

- [ ] **Layout:** menu lateral visível; conteúdo centralizado; detalhe do produto em duas colunas; diálogos modais.
- [ ] **Teclado:** o campo de EAN abre em foco; digitar e dar Enter busca; Tab segue uma ordem lógica; depois de salvar, o foco volta ao EAN.
- [ ] **Leitor USB** (se houver): ler o código preenche e busca sozinho.
- [ ] **Webcam:** funciona em `http://localhost:3001`.
- [ ] **Largura menor que 960px:** o layout troca para o de celular sem quebrar.

## PWA

- Só `public/manifest.webmanifest`, os ícones de `public/icones/` (192, 512 e `apple-touch-icon` de 180) e as metas `apple-mobile-web-app-*` em `nuxt.config.ts`.
- **Não há service worker e não há modo offline.**
- Os ícones são gerados por `npm run icones`, sem dependências extras.
- Depois de "Adicionar à Tela de Início", é preciso entrar de novo: o armazenamento do app instalado é separado do Safari.

## Testes

```bash
npm test              # roda os projetos unit e nuxt
npm run test:watch    # modo watch
npm run typecheck     # nuxt typecheck (vue-tsc)
```

| Projeto Vitest | Onde ficam | Ambiente |
|---|---|---|
| `unit` | `tests/unit/`: utils, serviços, camera, navegação, PWA | node |
| `nuxt` | `tests/components/` (componentes e páginas) e `tests/nuxt/` (composables, middleware, plugins, fumaça) | Nuxt + happy-dom |

- A configuração está em `vitest.config.ts`. O setup do happy-dom está em `tests/setup/happy-dom.ts`.

## Produção

```bash
npm run build
# PORT do Nitro: o padrão é 3000, o mesmo da API
NUXT_API_URL=http://<host-da-api>:3000 PORT=3001 node .output/server/index.mjs
```

- O destino do proxy é `runtimeConfig.apiUrl`. Ele pode ser trocado na hora de rodar com `NUXT_API_URL`, sem refazer o build (ou fixado no build com `API_URL`). Confirme que `/api/health` responde pelo app.
- Não use `nuxt generate`: ele gera HTML estático e perde o proxy de `/api`.
- O HTTPS fica num proxy reverso na frente do Node (não há HTTPS no próprio servidor).
- Para mudar a porta, use a variável `PORT` do Nitro (padrão `3000`). Se a API estiver na mesma máquina, use outra porta.

## Referências

- API: [`backend/README.md`](../backend/README.md)

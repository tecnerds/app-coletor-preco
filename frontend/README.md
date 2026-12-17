# Coletor de Preço: frontend

Frontend Nuxt 4 + Vuetify 3 do Coletor de Preço, para o Safari do iPhone 17e e para notebook. A API fica em [`../backend`](../backend/README.md), que em produção também entrega este app.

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
| 1 | `backend/` (API, com `PORTA=8000` no `.env`) | `npm install` e `npm run dev` | 8000 |
| 2 | `frontend/` | `npm install` e `npm run dev` | 3001 |
| 3 | navegador | abrir `http://localhost:3001` | |

- O `npm install` em `frontend/` roda `nuxt prepare` (script `postinstall`).
- No `nuxt dev`, a rota `server/api/[...].ts` repassa `/api/**` para a API, com o mesmo caminho (`server/utils/proxy-api.ts`). Em produção ela não existe: o backend responde em `/api` direto. O destino vem de `runtimeConfig.apiUrl`: `API_URL`, ou `http://localhost:8000` por padrão. Como o navegador chama `/api` no mesmo host do Nuxt, não há CORS.
- O proxy remove os cabeçalhos de conexão da API (`Connection`, `Keep-Alive`). Com HTTPS o dev server usa HTTP/2, que recusa esses cabeçalhos.
- O proxy repassa sem alterar os corpos em gzip (o lote de NFC-e, com `Content-Encoding: gzip`) e os binários (o `.xls` da conferência, com `application/vnd.ms-excel`).
- Para apontar para outra API: `API_URL=http://outra-maquina:8000 npm run dev` (sem `/api` no fim).

## Scripts

| Script | Comando | Função |
|---|---|---|
| `dev` | `nuxt dev` | Sobe o app em `localhost:3001` com recarga automática |
| `dev:rede` | `nuxt dev --host 0.0.0.0` | Igual ao `dev`, mas aceita conexões da rede local (celular no mesmo Wi-Fi) |
| `dev:https` | `nuxt dev --host 0.0.0.0 --https ...` | Igual ao `dev:rede`, em HTTPS com `certs/cert.pem` e `certs/key.pem` (câmera ao vivo no celular) |
| `build` | `nuxt generate` | Gera os arquivos estáticos que o backend entrega (`.output/public/`) |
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
├── composables/          Estado e regras (useConsultaPreco, useRegistrarPreco, useListaColeta, useColetaContinua, useIdentificacao, useCompletarCadastro, useEstoque...)
├── servicos/             Chamadas HTTP (recebem o $api); lista-coleta.ts na Coleta; estoque.ts, movimentos.ts e importacao.ts no estoque, nfce.ts e caixa.ts nas NFC-e
├── plugins/              01.sessao.ts (cookies ↔ estado) · 02.api.ts ($api)
├── middleware/           autenticacao.global.ts · loja-selecionada.ts · somente-admin.ts
├── utils/                Funções puras (ean, preco, quantidade, erros, camera, navegacao...)
├── types/                api.ts (coleta, produtos, lojas) · estoque.ts (contrato de estoque e importação)
├── server/               Só no nuxt dev: proxy /api → API (api/[...].ts + utils/proxy-api.ts)
├── public/               manifest e ícones do PWA
├── scripts/              gerar-icones.mjs (npm run icones)
└── tests/                unit/ · components/ · nuxt/ (ver "Testes")
```

| Pasta | Responsabilidade |
|---|---|
| `pages/`, `components/` | Só apresentação. Sem regra de negócio e sem `fetch` |
| `composables/` | Lógica e estado da tela (ex.: as etapas de `useConsultaPreco`) |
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
| `/cadastro` | autenticacao | Cria a primeira conta, a do administrador, e entra em seguida. Sem link no login: com uma conta criada, a API recusa, e as outras são feitas em `/usuarios` |
| `/loja` | default | Lista as lojas, filtra e escolhe a loja atual. "Nova loja" cria uma |
| `/consultar` | default | **Preço** (tela inicial, exige loja escolhida): busca por nome, código da loja ou código de barras, mostra o preço da loja atual em destaque, com as outras lojas abaixo, e registra o preço. Aceita `?produto=ID` e `?ean=` para abrir um produto |
| `/coletar` | default | **Coleta** (exige loja escolhida): o que falta conferir nesta loja, e leitura de um produto atrás do outro (ver "Coleta"). Com `?ean=`, endereço antigo, vai para `/consultar` |
| `/produtos` | | Redireciona para `/consultar` (a busca de produtos foi unificada com a de preço) |
| `/produtos/[id]` | | Redireciona para `/consultar?produto=ID` |
| `/historico` | default | **Minhas coletas**, aberta pelo Perfil: os preços que a pessoa registrou na gôndola, paginados ("Carregar mais"), com o switch "Só a loja atual". O administrador tem também "De toda a equipe". Tocar numa coleta mostra a loja, o preço e a data dela (ver "Minhas coletas") |
| `/perfil` | default | Nome, e-mail, loja atual (com "Trocar" e, se não for própria, "Marcar como loja própria"), "Minhas coletas", "Usuários" (só administrador) e "Sair" |
| `/usuarios` | default | Só administrador: lista as contas, cria novas, ativa, desativa e muda o perfil |
| `/estoque` | default | Saldos da loja própria atual, com busca e filtros (negativos, zerados, não inventariados). Item vendido sem nunca ter sido contado mostra "Não inventariado" no lugar do saldo negativo. Botões para Entrada, Inventário e Importar vendas. Se a loja não for própria, só avisa e leva ao Perfil |
| `/estoque/[produtoId]` | default | Extrato do produto: movimentos com saldo acumulado ("Carregar mais") |
| `/estoque/entrada` | default | Registra compra: busca o produto por EAN (bipar, digitar ou leitor USB) ou por nome, depois quantidade, custo e documento |
| `/estoque/inventario` | default | Contagem contínua: bipar, informar a quantidade contada e salvar. Mostra o saldo do sistema e a diferença antes de salvar; na primeira contagem do item não há diferença a mostrar |
| `/estoque/importar` | default | Importa vendas por duas origens (ver "Importar vendas"): arquivo JSON e pasta de XML da NFC-e. Prévia, confirmação e histórico de importações |
| `/` | | Redireciona para a página inicial, `/consultar` (`PAGINA_INICIAL` em `utils/navegacao.ts`) |

Estoque e importação só funcionam em **loja própria**. A marcação é feita no cadastro da loja (checkbox "Loja própria") ou no Perfil, e aparece como chip "Própria" na lista de `/loja`. O item Estoque só aparece no menu em loja própria.

### Preço (`/consultar`)

A tela única do repositor: responder ao cliente quanto custa um produto na loja e registrar o preço da gôndola.

```
[Loja X · Trocar]
[ Escanear ] [ Fotografar ]             (no notebook: campo em foco + Usar webcam + Fotografar produto)
digitar nome, código da etiqueta ou EAN → lista com o preço da loja ao lado (GET /lojas/:id/precos)
                                        → tocar num produto → foto grande + preço da loja + comparação entre lojas
escanear, ou digitar o EAN e dar Enter  → direto no produto (GET /produtos/ean/:ean/precos)
                                        → não encontrado → "Fotografar a frente" (acha pelo nome) ou "Cadastrar produto"
"Fotografar" (foto da frente)           → a IA lê a embalagem (POST /lojas/:id/identificacoes)
                                        → achou pelo EAN impresso ou pela etiqueta → direto no produto
                                        → achou pelo nome → "É este produto?" (até 5) / "Nenhum destes" (busca já preenchida)
leitor ao vivo                          → "Sem código? Fotografar o produto"
produto aberto                          → foto (toque amplia) · marca e nome · PREÇO · selo de idade · [Registrar preço]
                                          · ficha do cadastro · [Completar cadastro] · comparação entre lojas
```

- **Busca:**
  - Todas as palavras precisam estar no nome; maiúsculas e acentos não importam ("cafe pilao" acha "CAFÉ PILÃO").
  - As abreviações do ERP são entendidas ("biscoito" acha "BISC. VILMA"). O dicionário é da API: ver "Busca por nome" em [`backend/README.md`](../backend/README.md).
  - O código da etiqueta vale com ou sem zeros à esquerda (`2482` acha `002482`).
  - O resultado exato vem primeiro.
  - A busca espera 300 ms depois da digitação.
- **Produto:**
  - **Layout:** no celular, uma coluna (foto, depois o painel). No notebook, duas: a foto fixa à esquerda e o painel à direita, numa página de até 960px.
  - **Painel** (`CartaoPrecoLoja`), de cima para baixo:
    - a marca e o nome;
    - o preço da loja como etiqueta de gôndola: R$ pequeno e centavos no alto, e o leitor de tela lê o valor inteiro;
    - o selo Promoção;
    - o selo de idade da coleta, sempre com ícone e texto: verde até 7 dias, âmbar até 30 e vermelho depois, com "Confira na gôndola e registre o de hoje";
    - o resumo da comparação: "Menor preço entre N lojas" ou "R$ X acima do menor preço (loja)";
    - Registrar preço;
    - no rodapé, a ficha do cadastro (EAN, código da loja, unidade, categoria).
  - Sem coleta na loja, mostra "Sem preço registrado nesta loja".
  - **Comparação entre lojas** (`ComparativoLojas`, com os cálculos em `compararPrecos`, `utils/comparacao-precos.ts`), quando 2 ou mais lojas têm preço:
    - uma faixa do menor ao maior preço, com um marcador por loja e esta loja em destaque. O marcador diz a loja, o preço e quando foi coletado (tooltip e leitor de tela);
    - a lista em ordem de preço, que traz os mesmos valores sem depender da faixa: a diferença para esta loja e os selos "Menor preço" e "Promoção". A linha desta loja fica destacada.
    - As cores da faixa foram validadas para contraste e daltonismo, nos temas claro e escuro.
- **Registrar preço** (`FolhaRegistroPreco` + `FormularioPreco` + `useRegistrarPreco`, a mesma folha da tela Coleta):
  - O botão fica logo abaixo do preço e abre uma folha de baixo no celular (diálogo no notebook) com o preço e "Em promoção".
  - **Mesmo preço:** se já há preço nesta loja, a folha mostra o último, com a idade, e um botão que grava o mesmo valor (e a mesma marca de promoção) com um toque.
  - Vale para qualquer produto, com ou sem EAN: a coleta vai por `produtoId` (`POST /coletas`, sem `coletadoEm`; a data é do servidor).
  - **Centavos automáticos** (`CampoPreco`, `mascararCentavos`): o campo usa só os dígitos, e os dois últimos são os centavos. `1500` vira `15,00`. O custo da entrada de estoque usa o mesmo campo.
  - **Preço suspeito** (`ConfirmacaoPreco`): se a API achar o preço muito diferente do último (409 `preco_suspeito`), a folha mostra os dois valores, com "Corrigir" e "Está certo, salvar". A regra é da API.
  - Ao salvar, o preço da loja, a comparação entre lojas e o item da lista já mostram o valor novo, e o aviso "Preço salvo" oferece **Desfazer**: a coleta é excluída e o preço anterior volta.
- **Cadastrar produto** (`FolhaAcao` + `FormularioProduto` + `useCadastrarProduto`):
  - No código de barras não cadastrado, abre o formulário já com o código. Se outro repositor cadastrou antes (409), usa o produto que já existe.
  - Ao salvar, abre o produto e já pede o preço.
- **Foto do produto** (`ImagemProduto` + `useImagemProduto`, só exibição):
  - Ao abrir o produto, o app pede a foto (`GET /produtos/:id/imagem`). Se ainda não houver, a API tenta o Open Food Facts nessa hora, com limite diário.
  - A foto própria vem do cadastro completado pela câmera (ver abaixo) e já está pronta para e-commerce.
  - A foto fica grande, numa vitrine quadrada branca. Tocar nela amplia (tela cheia no celular).
  - Sem foto, no celular fica só uma linha ("Sem foto"), para o preço subir na tela; no notebook, o quadro vazio. Se a foto estiver pendente no cadastro, "Adicionar foto" abre o assistente.
  - Na lista, cada produto com foto mostra a miniatura inteira, sem cortar, em fundo branco; sem foto, um ícone de embalagem. O nome ocupa até três linhas. A linha do produto é o `ItemProdutoLoja`, o mesmo da tela Coleta.
  - As imagens vêm de `/api/imagens/...`, sem token.
- **Fotografar produto** (`BotaoFotografarProduto` + `useIdentificacao`, `ListaCandidatos`):
  - No celular fica ao lado de "Escanear"; no notebook, ao lado de "Usar webcam". O leitor ao vivo também oferece "Sem código? Fotografar o produto".
  - O botão abre a câmera nativa (`capture="environment"`). A foto é reduzida para JPEG de até 1600 px (`reduzirFoto` em `utils/imagem.ts`) antes do envio.
  - Sem IA, a API avisa, e o repositor segue pelo código de barras ou pela busca.
  - Digitar uma busca substitui o resultado da foto.
- **Completar o cadastro** (`BotaoCompletarCadastro` + `AssistenteCadastro` + `useCompletarCadastro`), com dupla confirmação, foto e código de barras, em 2 passos:
  - Ao abrir o produto, o app pede `GET /produtos/:id/cadastro`. Se faltar EAN, marca, categoria, subcategoria ou foto, aparece "Completar cadastro · Falta ..." **abaixo** do preço e de Registrar preço, sem tirar o destaque do preço.
  - **Passo 1, foto:** o repositor fotografa a frente da embalagem, sobre uma superfície clara. Se o produto foi achado pela foto, ela é reaproveitada e a IA não é chamada de novo. O app mostra a foto de e-commerce (1200×1200, fundo branco, recortada pelo Photoroom ou, se ele faltar ou falhar, pelo contorno que a IA marcou) e o repositor toca em "Sim, é este produto". **Se ele já tinha tocado no produto em "É este produto?", este passo é pulado.**
  - **Passo 2, código de barras e salvar:** o repositor escaneia com o mesmo leitor ao vivo, ou digita. Na mesma tela aparecem:
    - o EAN grande e as checagens da API: dígito verificador, ERP, outro produto e o número impresso na foto;
    - o que será preenchido, só nos campos vazios. A marca, a categoria, a subcategoria e a foto têm caixa para desmarcar.
    "Salvar" confirma o código e grava tudo junto. Um bloqueio desabilita o Salvar e diz o motivo.
  - Depois de salvar, o assistente fecha, o produto aberto já mostra o EAN e a foto novos, e o aviso "Cadastro salvo" oferece **Desfazer**.
- **Leitura:**
  - **Celular:** os botões "Escanear" e "Fotografar" ficam lado a lado no topo, e o campo não abre o teclado sozinho.
    - Com um produto aberto, o campo de busca sai para a foto e o preço caberem na primeira tela. "Voltar" o traz de volta.
    - "Digitar o código", no leitor, também volta para a busca.
  - **Notebook:** o campo abre em foco para o leitor USB. Depois do Enter ele é limpo para o próximo código.
- **Respostas atrasadas:** `useConsultaPreco` as descarta, então ao bipar ou digitar em sequência só vale a última.

### Coleta (`/coletar`)

A visita a uma loja: o que falta conferir, e o registro de um preço atrás do outro.

```
[Loja X · Trocar]
[ Escanear ]
12 de 100 em dia                        [Ajustar lista] (administrador)
Pendentes 88 · Em dia 12 · Não encontrados 0
tocar num item   → registrar preço → salva e volta para a lista
                   [Não achei nesta loja] · [Tirar da lista] (administrador)
Escanear         → lê o código → registrar preço → salva → a câmera volta para o próximo
                   → código não cadastrado → "Continuar escaneando" ou "Cadastrar"
```

- **Lista** (`useListaColeta`): vem pronta da API, com a situação de cada produto (ver "Lista de coleta" em [`backend/README.md`](../backend/README.md)). Depois de cada mudança ela é buscada de novo, porque outra pessoa pode estar coletando na mesma loja.
- **Preço do caixa:** aparece como "no caixa há 3 dias" e não tira o item dos pendentes, porque a visita confere a gôndola.
- **Não achei nesta loja:** o item sai dos pendentes por 7 dias, com Desfazer no aviso.
- **Leitura contínua** (`useColetaContinua`):
  - A câmera volta sozinha quando a folha de preço fecha, com ou sem preço salvo. Só fechar a câmera encerra.
  - O aviso "Preço salvo · Desfazer" aparece por cima da câmera.
  - A câmera volta ainda apontada para o produto que acabou de ser lido. Esse código não abre de novo sozinho: o leitor avisa e oferece "Abrir de novo".
  - Produto da lista abre sem consultar a API. Produto fora da lista também pode ser registrado.
  - Com "Digitar o código" (ou o leitor USB, no notebook), a digitação continua de um produto para o outro.
- **Ajustar lista** (`AjustesLista` + `useAjustesLista`, só administrador): inclui um produto e desfaz os ajustes já feitos. Vale para todas as lojas.

### Minhas coletas (`/historico`)

- Só os preços da gôndola; os do caixa ficam de fora.
- Tocar numa coleta abre uma folha (`DetalheColeta`) com os dados **daquela coleta**:
  - **Ver produto** abre a tela Preço. Se a coleta é de outra loja, o botão avisa antes: "Trocar para SuperBom e ver produto". A loja atual nunca muda sem aviso, para o próximo preço não ir para a loja errada.
  - **Excluir**, com confirmação, aparece para quem registrou e para o administrador (`podeExcluir`, que vem da API).

### Importar vendas (`/estoque/importar`)

A tela tem duas origens, escolhidas no seletor do topo:

- **Arquivo JSON:** prévia com totais e conflitos; só confirma sem conflitos.
- **Pasta de XML da NFC-e (Alterdata)** (`useImportacaoNfce`, `ResumoNfce`):
  - "Escolher pasta" seleciona a pasta inteira, com as subpastas. O app lê os `.xml` e mostra quantos arquivos foram lidos.
  - Mostra a prévia (`POST /lojas/:id/nfce/previa`) com notas novas, já importadas e canceladas, período, valor, produtos, EAN recuperados, divergências, números que faltam e avisos.
  - "Importar" grava (`POST /lojas/:id/nfce`) e mostra o resultado, com atalhos para o estoque e para importar outra pasta.
  - O lote vai em JSON compactado em gzip (`CompressionStream`; sem ele, vai JSON puro).
- **Conferência** (`useConferenciaNfce`, `ConferenciaNfce`), na mesma tela, abaixo da pasta de XML: o repositor envia o `.xls` do "Exportar Excel" do Gerenciador de XML (`POST /lojas/:id/nfce/conferencia`) e vê as notas que faltam importar, as chaves inválidas e os valores diferentes. Dá para copiar as chaves que faltam.

### "No caixa" no preço da loja própria

Na loja própria, o cartão de preço (`CartaoPrecoLoja`, `useCaixaProduto`) mostra a linha "No caixa": o último preço vendido nas NFC-e, quando foi e quantas unidades saíram em 7 dias (`GET /lojas/:id/produtos/:produtoId/caixa`). Quando o caixa e a gôndola divergem, aparece o aviso "Caixa diferente da gôndola", que cita a Lei 10.962/2004, art. 5º (havendo divergência, o cliente paga o menor preço).

## Layout responsivo

| Largura | Layout |
|---|---|
| menor que 960px (`mobileBreakpoint: 'md'`) | barra inferior (`v-bottom-navigation`) e diálogos em tela cheia |
| 960px ou mais | menu lateral permanente (`v-navigation-drawer`) e diálogos modais |

- A safe-area do iPhone (notch e indicador de início) é medida por `composables/useAreaSegura.ts`, que lê `env(safe-area-inset-*)` por meio de uma sonda no DOM. O layout `default.vue` usa esses valores na barra superior e na inferior.
- O menu tem 4 itens: Preço, Coleta, Estoque (só em loja própria) e Perfil. "Minhas coletas" fica no Perfil. Os itens vêm de `itensNavegacao(lojaPropria)` em `utils/navegacao.ts` e valem para as duas barras.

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
- [ ] **Teclado:** teclado numérico no preço e no EAN, e decimal nas quantidades; sem zoom automático; o botão "Salvar" não fica coberto.
- [ ] **Safe-area:** a barra inferior não fica sob o indicador de início, e o topo não fica sob o notch.
- [ ] **Uma mão:** escanear, ver o preço e registrar o preço (folha de baixo) com o polegar.
- [ ] **Sessão expirada:** volta ao login com o aviso e, depois de entrar, retorna à rota original.
- [ ] **PWA:** "Adicionar à Tela de Início" abre em modo standalone; é preciso entrar de novo; a câmera funciona nesse modo.
- [ ] **Fluxo completo:** escanear → produto → Registrar preço → salvar → "Preço salvo" → escanear o próximo. Código não cadastrado → Cadastrar produto → já pede o preço.
- [ ] **Preço:** digitar `1500` mostra `15,00`; um valor muito diferente do último pede confirmação; "Desfazer" no aviso traz o preço anterior de volta.
- [ ] **Coleta:** tocar num item e em "Mesmo preço" grava com um toque; escanear, salvar e já escanear o próximo, por uns 10 produtos. Conferir dois pontos que só o aparelho mostra: se o Safari **pede a permissão da câmera de novo** a cada produto, e se o **teclado abre sozinho** no campo de preço depois de escanear.
- [ ] **Fotografar produto:** a câmera traseira abre; um produto com EAN impresso abre direto; um produto sem EAN mostra "É este produto?".
- [ ] **Completar cadastro:** foto sobre superfície clara → "Sim, é este produto" → escanear → conferir checagens e caixas → Salvar → o EAN e a foto aparecem → "Desfazer" no aviso. Escolhendo o produto em "É este produto?", o assistente abre direto no código de barras.
- [ ] **Foto de e-commerce:** o fundo fica branco e o produto inteiro aparece, sem bordas cortadas; se não ficou boa, desmarque "Foto para e-commerce" antes de salvar.

### Checklist no notebook (Chrome e Safari do macOS; 1366×768 e 1920×1080)

- [ ] **Layout:** menu lateral visível; conteúdo centralizado; Registrar preço e Cadastrar produto em diálogo.
- [ ] **Teclado:** o campo de busca abre em foco; código de barras + Enter abre o produto e limpa o campo; Tab segue uma ordem lógica; no Registrar preço, o campo de preço já abre em foco.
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
npm run build                                  # frontend/: gera .output/public
cd ../backend && npm run build && npm start    # app e API na mesma porta
```

- Não há servidor do Nuxt em produção. O app é uma SPA (`ssr: false`): o `nuxt generate` gera arquivos estáticos, e o backend os entrega na raiz, com a API em `/api`. Ver [`backend/README.md`](../backend/README.md).
- Use `npm run build`, e não `nuxt build`: ele gera um servidor Nitro e não cria o `200.html` que o backend procura.
- Os arquivos de `_nuxt/` têm hash no nome e ficam em cache para sempre. A página do app é sempre revalidada, então uma versão nova aparece na próxima recarga.
- A câmera ao vivo e o cookie de sessão exigem HTTPS (ou `localhost`). Para o HTTPS por IP, com certificado autoassinado, ver [`dockerfile.md`](../dockerfile.md).

## Referências

- API: [`backend/README.md`](../backend/README.md)

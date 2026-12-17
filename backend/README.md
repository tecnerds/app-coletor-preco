# Backend: coletor de preços

API em Node.js com Express 5 e SQLite (`node:sqlite`). Ela registra preços coletados nas lojas e controla o estoque e a importação de vendas das lojas próprias. O mesmo servidor entrega o frontend: a API responde em `/api` e as telas, na raiz.

## Requisitos

- Node.js 26 ou mais recente.

## Como rodar

```bash
cd backend
npm install
cp .env.example .env   # ajuste as variáveis
npm run dev            # http://localhost:<PORTA>
```

Na primeira execução, o banco é criado em `dados/coletor.db`. Ao abrir o banco, as migrações pendentes de `migracoes/` são aplicadas automaticamente.

### Com o frontend

```bash
cd frontend && npm install && npm run build   # gera frontend/.output/public
cd ../backend && npm run dev                  # app e API em http://localhost:<PORTA>
```

- A API fica em `/api` (por exemplo, `/api/health`), porque ela e as telas têm rotas iguais, como `/produtos`.
- O backend entrega o frontend que foi gerado por último. Para mexer nas telas com recarga automática, use o `npm run dev` de `frontend/` (porta 3001), que repassa `/api` para cá.
- Sem o frontend gerado, a API sobe sozinha e avisa no log (`frontend.nao_encontrado`). Com `NODE_ENV=production`, ela não sobe.

## Variáveis de ambiente (`.env`)

| Variável          | Obrigatória       | Padrão                        | Descrição                         |
| ----------------- | ----------------- | ----------------------------- | --------------------------------- |
| `PORTA`           | sim               | —                             | Porta do servidor (API e frontend) |
| `SEGREDO_JWT`     | só em produção    | segredo de desenvolvimento    | Chave usada para assinar os tokens |
| `EXPIRACAO_TOKEN` | não               | `8h`                          | Validade do token de acesso       |
| `CAMINHO_BANCO`   | não               | `dados/coletor.db`            | Arquivo do banco SQLite           |
| `PASTA_IMAGENS`   | não               | `dados/imagens`               | Pasta das fotos dos produtos      |
| `IMAGENS_LIMITE_DIARIO` | não         | `30`                          | Buscas de foto no Open Food Facts a cada 24 h (`0` desliga) |
| `ANTHROPIC_API_KEY` | não (ver abaixo) | —                             | Chave da API da Anthropic, para a IA ler a foto da embalagem |
| `MODELO_IA`       | não               | `claude-opus-5-5`             | Modelo do Claude que lê a foto    |
| `IA_LIMITE_DIARIO` | não              | `300`                         | Identificações pela IA a cada 24 h (`0` desliga a IA) |
| `PASTA_FOTOS_IDENTIFICACAO` | não     | `dados/fotos-identificacao`   | Fotos originais tiradas pelo app (privadas, não são servidas) |
| `PHOTOROOM_API_KEY` | não             | —                             | Chave do Photoroom, que tira o fundo da foto de e-commerce (sem ela, vale o contorno da IA) |
| `PASTA_FRONTEND`  | não               | `../frontend/.output/public`  | Frontend gerado, servido na raiz  |
| `CERTIFICADO_HTTPS` e `CHAVE_HTTPS` | não | —                         | Arquivos PEM do certificado e da chave. Com os dois, o servidor sobe em HTTPS; com um só, não sobe |

O `.env` é opcional: sem ele, a API usa as variáveis do ambiente.

### Credenciais da IA e do recorte de fundo

- **IA (Claude):** no seu computador, o jeito mais simples é entrar com `ant auth login` (abre o navegador; usa uma conta do Claude Console, que é separada do Claude.ai), sem criar chave. Em servidor, ou se preferir, crie uma chave no Console e coloque em `ANTHROPIC_API_KEY`.
  - Se o Claude Code avisar que o `/login` dele está expirando ou expirou, rode `/login` antes. Senão ele pode passar a usar esse login do Console sem perguntar, e o uso vai para a conta do Console.
- **Recorte de fundo (Photoroom):** coloque a chave em `PHOTOROOM_API_KEY`.
  - Uma chave que começa com `sandbox_` é gratuita, mas põe a marca-d'água "Photoroom" em toda foto. Ao subir, a API avisa no log (`config.photoroom_sandbox`). Para tirar a marca, troque por uma chave de produção; o código não muda.
  - Quando o Photoroom falha (fora do ar, chave recusada, créditos esgotados ou produto não achado), a foto sai pelo contorno da IA, e o log `recorte.photoroom_falhou` diz o motivo.
- **Sem a IA, o app continua funcionando:**
  - a identificação fica só pelo código de barras e pela busca;
  - a foto de e-commerce sai pelo Photoroom, se houver chave; senão, usa a foto inteira, centralizada no quadrado branco, sem tirar o fundo.

## Scripts

| Comando             | O que faz                                            |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Sobe a API com recarga automática (tsx)              |
| `npm test`          | Roda os testes (Vitest + Supertest, banco em memória) |
| `npm run typecheck` | Checa os tipos de todo o projeto                     |
| `npm run build`     | Compila para `dist/` e copia as migrações            |
| `npm start`         | Sobe a versão compilada (`dist/server.js`)           |
| `npm run importar:cadastro` | Importa os produtos ativos de um CSV do ERP, ou completa os que já existem (ver abaixo) |
| `npm run importar:nfce` | Importa as NFC-e de uma pasta de XML do Alterdata (ver abaixo) |

### Importar o cadastro de produtos (CSV do ERP)

```bash
npm run importar:cadastro -- dados/cadastroLimpo.csv --loja 1 --usuario 1             # só a prévia
npm run importar:cadastro -- dados/cadastroLimpo.csv --loja 1 --usuario 1 --confirmar # grava
```

- Lê o CSV separado por `;`, em Windows-1252, e usa só as linhas com `ativo` = `S`.
- As colunas usadas são `plu`, `nome`, `unidade`, `codigo_barra` e `ativo`.
- O `plu` vira o código do produto na loja, completado com zeros até 6 dígitos (o Excel tira os zeros à esquerda).
- Código de barras que não é EAN válido (como `7,89124E+12`, que o Excel gera) é descartado e o produto entra sem EAN.
- As regras são as da importação de vendas:
  - código já ligado na loja reaproveita o produto;
  - tudo é gravado numa transação;
  - o mesmo arquivo não é importado duas vezes.
- A loja precisa ser própria. O banco é o mesmo da API (`CAMINHO_BANCO`).

**Completar os produtos já importados** com a categoria, a subcategoria e o código de barras do ERP:

```bash
npm run importar:cadastro -- dados/cadastroLimpo.csv --loja 1 --usuario 1 --completar             # só a prévia
npm run importar:cadastro -- dados/cadastroLimpo.csv --loja 1 --usuario 1 --completar --confirmar # grava
```

- Acha cada produto pelo `plu` na loja e preenche **só os campos vazios**: `categoria`, `subcategoria` e `codigo_barras_erp`.
- `codigo_barras_erp` guarda o texto do CSV como está (por exemplo `7,89608E+12`). Ele não é um EAN, mas os primeiros dígitos servem para conferir o código de barras lido pelo app.

### Importar as NFC-e (XML do Alterdata)

**Extrair os XMLs no Alterdata Shop** (Contador → Gerenciador de XML):

1. Em **Opções**:
   - informe o "Diretório de extração do XML";
   - em "Extrair arquivos", escolha "Somente XML";
   - desmarque "Desconsiderar documentos autorizados caso existam cancelamentos emitidos", para o XML da nota vir junto com o do cancelamento;
   - grave com `F10`.
2. Nos filtros:
   - tipo de data = emissão eletrônica;
   - o período;
   - tipo = Venda;
   - modelo = NFC-e;
   - status = Autorizados, Cancelados e Contingência.
3. Clique em **Filtrar** e depois em **Extrair XML**.

Alternativa: ícone do Concentrador na barra do Windows → Extrator XML.

Coloque a pasta extraída em `backend/dados/nfce/` (o git ignora `dados/`).

```bash
npm run importar:nfce -- dados/nfce --loja 1 --usuario 1             # só a prévia
npm run importar:nfce -- dados/nfce --loja 1 --usuario 1 --confirmar # grava
```

- Sem `--confirmar`, só mostra a prévia.
- Lê as subpastas (Autorizados, Cancelados...).
- Reimportar a mesma pasta é seguro: a nota já importada é pulada.

**O que a importação faz:**
- grava as notas, os itens e os pagamentos;
- lança um movimento de "venda" no estoque por item;
- grava o preço pago de cada produto por dia como coleta de origem `nfce`: desconto marca promoção, e preço igual ao anterior não é gravado;
- devolve o EAN ao produto que estava sem ele e preenche o NCM, registrando de qual nota veio;
- trata os cancelamentos (o estoque volta);
- grava o CNPJ na loja na primeira importação;
- não guarda o CPF nem o nome do consumidor.

**Conferência:** no Gerenciador, use "Exportar Excel" e envie o `.xls` pela tela "Importar vendas" ou com `POST /lojas/:id/nfce/conferencia` (corpo cru, até 10 MB). A resposta lista as notas da planilha que ainda não foram importadas.

As tabelas vêm da migração `005-nfce.sql`: `lojas.cnpj`, `coletas_preco.origem` e as tabelas `nfce`, `itens_nfce` e `pagamentos_nfce`.

## Docker

Uma imagem só, com a API e o frontend. O passo a passo, com HTTPS e permissões, está em [`dockerfile.md`](../dockerfile.md).

O contêiner começa por `iniciar-servidor.sh`. Com `IP_HTTPS`, ele gera um certificado autoassinado para o IP (na pasta `PASTA_CERTIFICADO`, `/app/backend/certificado` por padrão) e define `CERTIFICADO_HTTPS` e `CHAVE_HTTPS`.

## Organização

```
index.ts         criarApp (rotas da API), criarAppWeb (API em /api + frontend) e criarServicos (liga repositórios e serviços)
server.ts        ponto de entrada: lê a configuração, abre o banco e sobe o HTTP ou HTTPS
iniciar-servidor.sh  entrada do contêiner: certificado autoassinado (IP_HTTPS) e servidor
importar-cadastro.ts  linha de comando: importa ou completa o cadastro pelo CSV do ERP (npm run importar:cadastro)
api/             rotas Express (inclui os arquivos do frontend), esquemas Zod, middlewares e OpenAPI
service/         regras de negócio e portas (interfaces dos repositórios)
repository/      implementação SQLite das portas
infraestrutura/  banco, migrações, configuração, log, senha, token, CSV de cadastro, IA (Claude) e foto de e-commerce (sharp)
migracoes/       arquivos NNN-*.sql aplicados em ordem
testes/          testes de API e de infraestrutura
```

## Rotas

**Todas as rotas abaixo têm o prefixo `/api`**: `GET /lojas` é `GET /api/lojas`. A documentação interativa fica em `/api/docs` (Swagger) e o JSON em `/api/openapi.json`. Todas as rotas exigem `Authorization: Bearer <token>`, exceto `/health`, `/auth/cadastro`, `/auth/login` e `/imagens/:arquivo` (a tag `<img>` não envia o token; os nomes dos arquivos são aleatórios).

| Método | Rota                                         | Descrição                               |
| ------ | -------------------------------------------- | --------------------------------------- |
| GET    | `/health`                                    | Status da API                           |
| POST   | `/auth/cadastro`                             | Cria a primeira conta, a do administrador; depois dela responde 403 |
| POST   | `/auth/login`                                | Devolve o `tokenAcesso`                 |
| GET    | `/auth/perfil`                               | Dados do usuário logado                 |
| GET    | `/usuarios`                                  | Lista as contas (só administrador)      |
| POST   | `/usuarios`                                  | Cria uma conta (só administrador)       |
| PATCH  | `/usuarios/:id`                              | Muda o `perfil` ou ativa e desativa a conta (só administrador) |
| POST   | `/lojas`                                     | Cria uma loja                           |
| GET    | `/lojas`                                     | Lista as lojas                          |
| GET    | `/lojas/:id`                                 | Busca uma loja                          |
| PATCH  | `/lojas/:id`                                 | Marca ou desmarca a loja como própria   |
| POST   | `/produtos`                                  | Cria um produto                         |
| GET    | `/produtos?busca=`                           | Pesquisa produtos pelo nome (ver "Busca por nome") ou pelo EAN |
| GET    | `/produtos/ean/:ean`                         | Busca um produto pelo código de barras  |
| GET    | `/produtos/ean/:ean/precos`                  | Produto e último preço em cada loja     |
| GET    | `/produtos/:id`                              | Busca um produto                        |
| GET    | `/produtos/:id/ultimos-precos`               | Último preço do produto em cada loja    |
| GET    | `/produtos/:id/imagem`                       | Foto do produto; se não houver, busca no Open Food Facts (ver abaixo) |
| GET    | `/produtos/:id/cadastro`                     | Categoria, subcategoria, código do ERP e o que falta no cadastro |
| POST   | `/lojas/:id/identificacoes?produtoId=`       | Foto da frente da embalagem (corpo = JPEG, PNG ou WebP, até 4 MB): acha o produto |
| POST   | `/identificacoes/:id/imagem`                 | Prepara a foto de e-commerce (Photoroom ou contorno da IA + 1200×1200, fundo branco) |
| POST   | `/identificacoes/:id/previa`                 | Confere o EAN lido e mostra o que será preenchido |
| POST   | `/identificacoes/:id/confirmar`              | Grava o cadastro (só campos vazios)     |
| POST   | `/identificacoes/:id/desfazer`               | Desfaz o que a confirmação gravou       |
| GET    | `/imagens/:arquivo`                          | Arquivo da foto (público, com cache longo) |
| POST   | `/coletas`                                   | Registra uma coleta de preço; 409 se o preço parecer errado (ver "Preço suspeito") |
| GET    | `/coletas?produtoId=&lojaId=&minhas=&origem=` | Lista as coletas. `minhas=true` traz só as de quem pergunta; `origem` é `manual`, `importacao` ou `nfce` |
| DELETE | `/coletas/:id`                               | Exclui um preço coletado na gôndola (quem registrou ou o administrador) |
| GET    | `/lojas/:id/precos?busca=`                   | Consulta de preço na loja: nome, código da loja ou EAN, com o último preço nela |
| GET    | `/lojas/:id/lista-coleta`                    | O que conferir na visita a esta loja: itens com a situação e o resumo (ver "Lista de coleta") |
| PUT    | `/lojas/:id/lista-coleta/:produtoId/nao-encontrado` | Marca que o produto não foi achado nesta loja |
| DELETE | `/lojas/:id/lista-coleta/:produtoId/nao-encontrado` | Desfaz a marcação                |
| GET    | `/lista-coleta/ajustes`                      | Produtos incluídos e tirados da lista (só administrador) |
| PUT    | `/lista-coleta/ajustes/:produtoId`           | Inclui ou tira um produto: `{ "tipo": "incluir" }` ou `"tirar"` (só administrador) |
| DELETE | `/lista-coleta/ajustes/:produtoId`           | Volta o produto ao automático (só administrador) |
| GET    | `/lojas/:id/estoque?busca=&situacao=`        | Saldos da loja; `situacao` é `negativo`, `zerado`, `positivo` ou `nao_inventariado` |
| POST   | `/lojas/:id/estoque/entradas`                | Entrada de mercadoria                   |
| POST   | `/lojas/:id/estoque/inventario`              | Contagem de inventário                  |
| POST   | `/lojas/:id/estoque/ajustes`                 | Ajuste manual                           |
| GET    | `/lojas/:id/estoque/:produtoId`              | Saldo de um produto                     |
| GET    | `/lojas/:id/estoque/:produtoId/movimentos`   | Extrato do produto                      |
| POST   | `/lojas/:id/importacoes/previa`              | Prévia de um arquivo de vendas          |
| POST   | `/lojas/:id/importacoes`                     | Importa um arquivo de vendas            |
| GET    | `/lojas/:id/importacoes`                     | Lista as importações da loja            |
| POST   | `/lojas/:id/nfce/previa`                     | Prévia da importação de um lote de XML de NFC-e (corpo `{ arquivos: [{ nome, conteudo }] }`, pode vir em gzip, até 100 MB descompactado) |
| POST   | `/lojas/:id/nfce`                            | Importa o lote (201; 200 com `importacaoId` null se nada era novo) |
| GET    | `/lojas/:id/nfce?inicio=&fim=&limite=&deslocamento=` | Lista as NFC-e importadas (`inicio` e `fim` em AAAA-MM-DD; `limite` de 1 a 200, padrão 50) |
| GET    | `/lojas/:id/nfce/:chave`                     | Uma nota com itens e pagamentos         |
| POST   | `/lojas/:id/nfce/conferencia`                | Confere o `.xls` do Gerenciador de XML (corpo cru, `application/vnd.ms-excel`, até 10 MB) com as notas importadas |
| GET    | `/lojas/:id/produtos/:produtoId/caixa`       | Caixa do produto: última venda, vendidos em 7 dias, preço da gôndola e a divergência (`caixa_acima`, `caixa_abaixo` ou null) |

### Contas e perfis

- Há dois perfis: `repositor` e `admin`. O administrador faz tudo o que o repositor faz, cria e desativa contas e exclui coletas de qualquer pessoa. Ajustar a lista de coleta também é só dele.
- **O cadastro é fechado.** `/auth/cadastro` só funciona com o banco sem nenhuma conta, e essa primeira conta é a do administrador. As outras são criadas em `POST /usuarios`.
- Conta desativada perde o acesso na hora, mesmo com o token ainda válido: a API confere a conta no banco a cada requisição.
- O último administrador ativo não pode ser desativado nem virar repositor.
- As colunas `usuarios.perfil` e `usuarios.ativo` vêm da migração `006-admin-e-exclusao.sql`. Nos bancos que já existiam, **a conta mais antiga vira a do administrador**. Para conferir as contas antes ou trocar o administrador pela linha de comando, ver [`dockerfile.md`](../dockerfile.md).

### Preço suspeito

`POST /coletas` compara o preço novo com o que já se sabe do produto (`service/preco-suspeito.ts`):

1. com o último preço **nesta loja**: é suspeito se a diferença passa de 40%;
2. sem preço nesta loja, com o mais próximo entre os das outras lojas, com o mesmo limite;
3. sem nenhum preço para comparar, é suspeito acima de R$ 500,00.

O preço suspeito não é gravado. A resposta é 409, com `codigo: "preco_suspeito"` e, quando houver, a `referencia` (preço, loja e data). Para gravar assim mesmo, repita a chamada com `confirmado: true`.

### Excluir uma coleta

- Só preços da gôndola (`origem` = `manual`) podem ser excluídos. Os do caixa vêm das notas e das importações.
- A coleta não é apagada: fica marcada em `excluida_em` e `excluida_por` e sai de todas as consultas, e o preço anterior volta a valer.
- Não há edição. Para corrigir, exclua e registre de novo.

### Lista de coleta

`GET /lojas/:id/lista-coleta` diz o que conferir na visita a uma loja. A regra fica em `service/lista-coleta.ts`:

- **Produtos:** os 100 com mais vendas nas lojas próprias, nos 90 dias até a última venda importada. Conta quantas vezes o produto passou no caixa, e não a quantidade, para quilo e unidade se compararem. Devolução não conta.
- **Ajustes do administrador**, que valem para todas as lojas: produto tirado dá lugar ao próximo mais vendido; produto incluído soma aos 100. Cada produto tem um ajuste só, e o último vale.
- **Situação**, por loja:

| `situacao` | Quando |
| ---------- | ------ |
| `em_dia` | O preço da gôndola (`origem` = `manual`) foi coletado há até 7 dias |
| `nao_encontrado` | Marcado há até 7 dias, sem coleta depois |
| `pendente` | Os outros |

- **O preço do caixa não deixa o item em dia**, porque a visita confere a gôndola. Ele aparece no item, com a `origem`.
- **Ordem:** pendentes, não encontrados e em dia; em cada grupo, do mais vendido ao menos vendido.

A lista sai das vendas importadas: com poucos dias de vendas, a ordem dos menos vendidos é quase um empate, e melhora a cada importação. As tabelas `lista_coleta_ajustes` e `produtos_nao_encontrados` vêm da migração `007-lista-coleta.sql`.

### Busca por nome

Vale em `/lojas/:id/precos`, `/lojas/:id/estoque` e `/produtos`:

- todas as palavras precisam estar no nome, em qualquer ordem, sem diferenciar maiúsculas nem acentos;
- as abreviações do ERP são entendidas: "macarrao todeschini" acha `M.TODESCHINI PENA 500G`, e "biscoito" acha `BISC. VILMA`. O nome como está no cadastro também vale ("bisc").

O dicionário fica em `service/abreviacoes.ts`. Uma abreviação nova com um sentido só entra em `ABREVIACOES`; se o sentido muda conforme o lugar no nome (`M.` é macarrão no começo e molho em `M. TOMATE`), entra em `REGRAS_DE_CONTEXTO`. Abreviação desconhecida fica como está.

### Saldo não inventariado

Um item vendido pelo caixa sem nunca ter sido contado fica com saldo negativo, que não quer dizer falta de mercadoria. No filtro `situacao`, ele é `nao_inventariado`; `negativo` traz só os itens que já tiveram uma contagem.

### Foto do produto

- **Open Food Facts, aos poucos.** Quando um produto com EAN é consultado e ainda não tem foto, `GET /produtos/:id/imagem` busca a foto da frente no Open Food Facts e guarda uma cópia em `PASTA_IMAGENS`.
  - No máximo `IMAGENS_LIMITE_DIARIO` buscas a cada 24 horas.
  - Não achou: tenta de novo só depois de 30 dias. Base fora do ar ou limite atingido (429): tenta de novo depois de 1 hora.
  - As fotos do Open Food Facts têm licença CC BY-SA, e o app mostra o crédito.
- **Foto própria:** vem só do cadastro completado pela câmera (ver abaixo), já pronta para e-commerce, e substitui a do Open Food Facts. O antigo `PUT /produtos/:id/imagem` foi removido.
- **Tabelas:** `imagens_produto` (arquivo, origem e quem enviou) e `buscas_imagem` (última busca de cada produto), criadas pela migração `003-imagens.sql`. A migração `004-cadastro-ia.sql` acrescenta as colunas `ecommerce` e `arquivo_original`.

### Identificar pela foto e completar o cadastro

**Identificar** (`POST /lojas/:id/identificacoes`):
- O app envia a foto da frente da embalagem.
- A IA lê o que está impresso: nome no padrão do ERP, marca, código de barras, código da etiqueta e categoria.
- A busca no cadastro segue esta ordem:
  1. o EAN impresso na embalagem;
  2. o código da etiqueta da gôndola;
  3. o nome lido (até 5 candidatos).
- A resposta é `encontrado`, `candidatos` ou `nao_encontrado`.
- Na mesma chamada, a IA devolve o **contorno** do produto: um polígono em pixels da foto, usado na foto de e-commerce. A foto vai à IA já girada pela orientação EXIF e no tamanho que o modelo lê sem reduzir; os pontos voltam convertidos para a foto original.
- Com `?produtoId=`, a IA confere se a foto é daquele produto e avisa se não parecer.
- Sem IA (sem credencial, fora do ar ou com `IA_LIMITE_DIARIO` atingido), a resposta traz um `aviso`. Nesse caso o repositor procura pelo código de barras ou pelo nome.

**Completar o cadastro** (dupla confirmação do repositor):
1. **Foto:** `POST /identificacoes/:id/imagem` prepara a foto de e-commerce a partir da foto do celular, uma vez só por identificação:
   - **com `PHOTOROOM_API_KEY`**, o Photoroom tira o fundo, com a borda exata do produto;
   - **se o Photoroom faltar ou falhar**, o próprio servidor (sharp) usa o contorno que a IA já marcou na identificação, sem nova chamada:
     - o contorno vira uma máscara, um pouco expandida e com a borda suavizada, para não cortar o produto;
     - o que fica fora do contorno vira branco, e a foto é recortada em volta do produto;
     - só uma nitidez leve: contraste e cor não são mexidos, para a cor da marca não mudar;
     - sem contorno (IA desligada ou contorno inválido, como menos de 3 pontos ou área muito pequena), vai a foto inteira;
   - nos dois casos, o produto é centralizado num quadrado branco de 1200×1200 (ocupando 85%) e sai em JPEG sRGB, sem metadados.
   O contorno é **experimental**: a borda pode sair aproximada, em geral a 1–3% do tamanho da foto. A IA é orientada a, na dúvida, marcar um pouco para fora: sobra um fio de fundo junto da borda em vez de cortar o produto. Por isso o app pede a foto sobre uma superfície clara, e o repositor pode desmarcar a foto ao salvar. O repositor confirma que é o produto.
2. **Código de barras:** o EAN lido pelo leitor vai para `POST /identificacoes/:id/previa`, que confere:
   - o dígito verificador;
   - se o código bate com o `codigo_barras_erp`;
   - se não está em outro produto;
   - se bate com o EAN que a IA leu na foto.
   Código inválido, diferente do ERP, diferente do EAN já cadastrado ou de outro produto **bloqueia** a gravação.
3. **Gravação:** `POST /identificacoes/:id/confirmar` preenche **só os campos vazios**:
   - o EAN, que vem do leitor, nunca da IA;
   - a marca, a categoria e a subcategoria, sugeridas pela IA no padrão do ERP: maiúsculas, sem acento, até 60 caracteres, categorias só das listas do ERP;
   - a foto de e-commerce.
   O repositor pode recusar a marca, a categoria, a subcategoria e a foto (`recusados`: `marca`, `categoria`, `subcategoria`, `imagem`).
   O nome do produto nunca muda. Tudo é gravado numa transação.

**Desfazer:** cada campo gravado fica em `alteracoes_produto`. `POST /identificacoes/:id/desfazer` volta só os campos que ainda estão com o valor gravado pela confirmação; a foto anterior volta junto.

**Fotos e custo:**
- A foto original fica em `PASTA_FOTOS_IDENTIFICACAO` e não é servida; só a de e-commerce vai para `/imagens`.
- Cada identificação faz uma chamada à IA, com saída estruturada, esforço `medium`, prompt de sistema em cache e fallback do servidor em caso de recusa.
- O contorno da IA custa pouco: vem na mesma chamada da identificação (umas centenas de tokens de saída, menos de 1 centavo de dólar por foto), e o tratamento da imagem é local.
- O Photoroom cobra à parte por foto recortada no plano pago (a chave sandbox é grátis, com marca-d'água). Como a foto original fica guardada, dá para refazer depois as fotos de e-commerce com outra chave.
- O prompt de sistema tem cerca de 25 mil tokens, por causa da lista de categorias do ERP. Ele fica em cache por 5 minutos: a primeira foto depois de 5 minutos sem uso grava o cache (cerca de US$ 0,15 com o Opus 5.5); as seguintes, dentro dos 5 minutos, custam cerca de US$ 0,02 cada. O log `ia.leitura` mostra os tokens de cada chamada.
- As tabelas `identificacoes` e `alteracoes_produto` vêm da migração `004-cadastro-ia.sql`.

# Backend: coletor de preços

API em Node.js com Express 5 e SQLite (`node:sqlite`). Ela registra preços coletados nas lojas e controla o estoque e a importação de vendas das lojas próprias.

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

## Variáveis de ambiente (`.env`)

| Variável          | Obrigatória       | Padrão                        | Descrição                         |
| ----------------- | ----------------- | ----------------------------- | --------------------------------- |
| `PORTA`           | sim               | —                             | Porta HTTP da API                 |
| `SEGREDO_JWT`     | só em produção    | segredo de desenvolvimento    | Chave usada para assinar os tokens |
| `EXPIRACAO_TOKEN` | não               | `8h`                          | Validade do token de acesso       |
| `CAMINHO_BANCO`   | não               | `dados/coletor.db`            | Arquivo do banco SQLite           |

O `.env` é opcional: sem ele, a API usa as variáveis do ambiente.

## Scripts

| Comando             | O que faz                                            |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Sobe a API com recarga automática (tsx)              |
| `npm test`          | Roda os testes (Vitest + Supertest, banco em memória) |
| `npm run typecheck` | Checa os tipos de todo o projeto                     |
| `npm run build`     | Compila para `dist/` e copia as migrações            |
| `npm start`         | Sobe a versão compilada (`dist/server.js`)           |
| `npm run importar:cadastro` | Importa os produtos ativos de um CSV do ERP (ver abaixo) |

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

## Docker

Na raiz do repositório:

```bash
docker build -t coletor-preco .
docker run -p 3000:3000 coletor-preco
```

Para usar outras variáveis, passe `-e SEGREDO_JWT=...` ou `--env-file backend/.env`.

## Organização

```
index.ts         criarApp (rotas e middlewares) e criarServicos (liga repositórios e serviços)
server.ts        ponto de entrada: lê a configuração, abre o banco e sobe o HTTP
importar-cadastro.ts  linha de comando: importa o CSV de cadastro do ERP (npm run importar:cadastro)
api/             rotas Express, esquemas Zod, middlewares e OpenAPI
service/         regras de negócio e portas (interfaces dos repositórios)
repository/      implementação SQLite das portas
infraestrutura/  banco, migrações, configuração, log, senha, token e leitura do CSV de cadastro
migracoes/       arquivos NNN-*.sql aplicados em ordem
testes/          testes de API e de infraestrutura
```

## Rotas

A documentação interativa fica em `/docs` (Swagger) e o JSON em `/openapi.json`. Todas as rotas exigem `Authorization: Bearer <token>`, exceto `/health` e `/auth/cadastro` e `/auth/login`.

| Método | Rota                                         | Descrição                               |
| ------ | -------------------------------------------- | --------------------------------------- |
| GET    | `/health`                                    | Status da API                           |
| POST   | `/auth/cadastro`                             | Cadastra um usuário                     |
| POST   | `/auth/login`                                | Devolve o `tokenAcesso`                 |
| GET    | `/auth/perfil`                               | Dados do usuário logado                 |
| POST   | `/lojas`                                     | Cria uma loja                           |
| GET    | `/lojas`                                     | Lista as lojas                          |
| GET    | `/lojas/:id`                                 | Busca uma loja                          |
| PATCH  | `/lojas/:id`                                 | Marca ou desmarca a loja como própria   |
| POST   | `/produtos`                                  | Cria um produto                         |
| GET    | `/produtos?busca=`                           | Pesquisa produtos pelo nome             |
| GET    | `/produtos/ean/:ean`                         | Busca um produto pelo código de barras  |
| GET    | `/produtos/ean/:ean/precos`                  | Produto e último preço em cada loja     |
| GET    | `/produtos/:id`                              | Busca um produto                        |
| GET    | `/produtos/:id/ultimos-precos`               | Último preço do produto em cada loja    |
| POST   | `/coletas`                                   | Registra uma coleta de preço            |
| GET    | `/coletas`                                   | Lista as coletas (com filtros)          |
| GET    | `/lojas/:id/estoque`                         | Saldos da loja                          |
| POST   | `/lojas/:id/estoque/entradas`                | Entrada de mercadoria                   |
| POST   | `/lojas/:id/estoque/inventario`              | Contagem de inventário                  |
| POST   | `/lojas/:id/estoque/ajustes`                 | Ajuste manual                           |
| GET    | `/lojas/:id/estoque/:produtoId`              | Saldo de um produto                     |
| GET    | `/lojas/:id/estoque/:produtoId/movimentos`   | Extrato do produto                      |
| POST   | `/lojas/:id/importacoes/previa`              | Prévia de um arquivo de vendas          |
| POST   | `/lojas/:id/importacoes`                     | Importa um arquivo de vendas            |
| GET    | `/lojas/:id/importacoes`                     | Lista as importações da loja            |

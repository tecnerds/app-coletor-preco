import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { documentoOpenApi } from './api/documentacao.js';
import { criarMiddlewareAutenticar } from './api/middlewares/autenticar.js';
import { registrarRequisicoes } from './api/middlewares/registrar-requisicoes.js';
import { tratarErros, tratarRotaNaoEncontrada } from './api/middlewares/tratar-erros.js';
import { criarRotasAutenticacao } from './api/rotas/rotas-autenticacao.js';
import { criarRotasColetas } from './api/rotas/rotas-coletas.js';
import { criarRotasEstoque } from './api/rotas/rotas-estoque.js';
import { criarRotasImportacoes } from './api/rotas/rotas-importacoes.js';
import { criarRotasLojas } from './api/rotas/rotas-lojas.js';
import { criarRotasProdutos } from './api/rotas/rotas-produtos.js';
import type { Banco } from './infraestrutura/banco.js';
import { GerenciadorToken } from './infraestrutura/token.js';
import { TransacaoSqlite } from './infraestrutura/transacao-sqlite.js';
import { RepositorioCodigoProdutoLoja } from './repository/repositorio-codigo-produto-loja.js';
import { RepositorioColeta } from './repository/repositorio-coleta.js';
import { RepositorioImportacao } from './repository/repositorio-importacao.js';
import { RepositorioLoja } from './repository/repositorio-loja.js';
import { RepositorioMovimento } from './repository/repositorio-movimento.js';
import { RepositorioProduto } from './repository/repositorio-produto.js';
import { RepositorioUsuario } from './repository/repositorio-usuario.js';
import { ServicoAutenticacao } from './service/servico-autenticacao.js';
import { ServicoColeta } from './service/servico-coleta.js';
import { ServicoEstoque } from './service/servico-estoque.js';
import { ServicoImportacao } from './service/servico-importacao.js';
import { ServicoLoja } from './service/servico-loja.js';
import { ServicoProduto } from './service/servico-produto.js';

export interface Servicos {
  autenticacao: ServicoAutenticacao;
  lojas: ServicoLoja;
  produtos: ServicoProduto;
  coletas: ServicoColeta;
  estoque: ServicoEstoque;
  importacoes: ServicoImportacao;
}

/** Raiz de composição: liga os repositórios SQLite aos serviços. */
export function criarServicos(
  banco: Banco,
  token: { segredoJwt: string; expiracaoToken: string },
): Servicos {
  const repositorioUsuario = new RepositorioUsuario(banco);
  const repositorioLoja = new RepositorioLoja(banco);
  const repositorioProduto = new RepositorioProduto(banco);
  const repositorioColeta = new RepositorioColeta(banco);
  const repositorioMovimento = new RepositorioMovimento(banco);

  return {
    autenticacao: new ServicoAutenticacao(
      repositorioUsuario,
      new GerenciadorToken(token.segredoJwt, token.expiracaoToken),
    ),
    lojas: new ServicoLoja(repositorioLoja),
    produtos: new ServicoProduto(repositorioProduto),
    coletas: new ServicoColeta(repositorioColeta, repositorioProduto, repositorioLoja),
    estoque: new ServicoEstoque(repositorioMovimento, repositorioProduto, repositorioLoja),
    importacoes: new ServicoImportacao(
      repositorioLoja,
      repositorioProduto,
      new RepositorioCodigoProdutoLoja(banco),
      new RepositorioImportacao(banco),
      repositorioMovimento,
      repositorioColeta,
      new TransacaoSqlite(banco),
    ),
  };
}

export function criarApp(servicos: Servicos): Express {
  const app = express();
  app.disable('x-powered-by'); // Não revela que a API usa Express.
  app.use(registrarRequisicoes);
  // Só as rotas de importação aceitam corpo grande; precisa vir antes do parser geral, que ignora corpo já lido.
  app.use('/lojas/:id/importacoes', express.json({ limit: '5mb' }));
  app.use(express.json({ limit: '100kb' }));

  const autenticar = criarMiddlewareAutenticar(servicos.autenticacao);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/openapi.json', (_req, res) => {
    res.json(documentoOpenApi);
  });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(documentoOpenApi));

  app.use('/auth', criarRotasAutenticacao(servicos.autenticacao));
  app.use('/lojas/:id/estoque', autenticar, criarRotasEstoque(servicos.estoque));
  app.use('/lojas/:id/importacoes', autenticar, criarRotasImportacoes(servicos.importacoes));
  app.use('/lojas', autenticar, criarRotasLojas(servicos.lojas));
  app.use('/produtos', autenticar, criarRotasProdutos(servicos.produtos, servicos.coletas));
  app.use('/coletas', autenticar, criarRotasColetas(servicos.coletas));

  app.use(tratarRotaNaoEncontrada);
  app.use(tratarErros);
  return app;
}

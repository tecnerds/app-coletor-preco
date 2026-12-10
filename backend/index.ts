import express, { type Express } from 'express';
//import swaggerUi from 'swagger-ui-express';
//import type { ServicoAutenticacao } from './service/servico-autenticacao.js';
//import type { ServicoColeta } from './service/servico-coleta.js';
//import type { ServicoEstoque } from './service/servico-estoque.js';
//import type { ServicoImportacao } from './service/servico-importacao.js';
//import type { ServicoLoja } from './service/servico-loja.js';
//import type { ServicoProduto } from './service/servico-produto.js';
//import { criarMiddlewareAutenticar } from './api/middlewares/autenticar.js';
//import { registrarRequisicoes } from './api/middlewares/registrar-requisicoes.js';
//import { criarTratadorErros, tratarRotaNaoEncontrada } from './api/middlewares/tratar-erros.js';
//import { documentoOpenApi } from './api/documentacao.js';
//import { criarRotasAutenticacao } from './api/rotas/rotas-autenticacao.js';
//import { criarRotasColetas } from './api/rotas/rotas-coletas.js';
//import { criarRotasEstoque } from './api/rotas/rotas-estoque.js';
//import { criarRotasImportacoes } from './api/rotas/rotas-importacoes.js';
//import { criarRotasLojas } from './api/rotas/rotas-lojas.js';
//import { criarRotasProdutos } from './api/rotas/rotas-produtos.js';

/*
export interface Servicos {
  autenticacao: ServicoAutenticacao;
  lojas: ServicoLoja;
  produtos: ServicoProduto;
  coletas: ServicoColeta;
  estoque: ServicoEstoque;
  importacoes: ServicoImportacao;
}


export interface OpcoesApp {
  alertaWebhookUrl?: string;
}

export function criarApp(servicos: Servicos, opcoes: OpcoesApp = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(registrarRequisicoes);
  // Só as rotas de importação aceitam corpo grande; precisa vir antes do parser geral, que ignora corpo já lido.
  app.use('/lojas/:id/importacoes', express.json({ limit: '5mb' }));
  app.use(express.json({ limit: '100kb' }));

  const autenticar = criarMiddlewareAutenticar(servicos.autenticacao);

  app.get('/saude', (_req, res) => {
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
  app.use(criarTratadorErros(opcoes.alertaWebhookUrl));
  return app;
  
}
*/
export function criarApp(): Express {
  const app = express();
  app.disable('x-powered-by'); // Desabilita o cabeçalho "X-Powered-By" para segurança
  app.get(`/health`, (_req, res) => {
    res.json({ status: 'ok' });
  });
  return app;
}
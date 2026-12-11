import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { criarApp } from './index.js';
//import { abrirBanco, ErroBancoDesatualizado } from './infraestrutura/banco.js';
import { lerConfiguracao } from './infraestrutura/configuracao.js';
//import { enviarAlertaWebhook } from './infraestrutura/alerta-webhook.js';
//import { descreverErro, registrarLog } from './infraestrutura/log.js';
//import { GerenciadorToken } from './infraestrutura/token.js';
//import { TransacaoSqlite } from './infraestrutura/transacao-sqlite.js';
//import { RepositorioCodigoProdutoLoja } from './repository/repositorio-codigo-produto-loja.js';
//import { RepositorioColeta } from './repository/repositorio-coleta.js';
//import { RepositorioImportacao } from './repository/repositorio-importacao.js';
//import { RepositorioLoja } from './repository/repositorio-loja.js';
//import { RepositorioMovimento } from './repository/repositorio-movimento.js';
//import { RepositorioProduto } from './repository/repositorio-produto.js';
//import { RepositorioUsuario } from './repository/repositorio-usuario.js';
//import { ServicoAutenticacao } from './service/servico-autenticacao.js';
//import { ServicoColeta } from './service/servico-coleta.js';
//import { ServicoEstoque } from './service/servico-estoque.js';
//import { ServicoImportacao } from './service/servico-importacao.js';
//import { ServicoLoja } from './service/servico-loja.js';
//import { ServicoProduto } from './service/servico-produto.js';

/*
async function iniciarServidor(): Promise<void> {
  const webhookUrl = process.env.ALERTA_WEBHOOK_URL;
  let banco: ReturnType<typeof abrirBanco> | undefined;

  if (!webhookUrl) {
    registrarLog('warn', 'alert.webhook_disabled', { variable: 'ALERTA_WEBHOOK_URL' });
  }

  try {
    const configuracao = lerConfiguracao();
    banco = abrirBanco(configuracao.caminhoBanco);

    const repositorioUsuario = new RepositorioUsuario(banco);
    const repositorioLoja = new RepositorioLoja(banco);
    const repositorioProduto = new RepositorioProduto(banco);
    const repositorioColeta = new RepositorioColeta(banco);
    const repositorioMovimento = new RepositorioMovimento(banco);

    const app = criarApp(
      {
        autenticacao: new ServicoAutenticacao(
          repositorioUsuario,
          new GerenciadorToken(configuracao.segredoJwt, configuracao.expiracaoToken),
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
      },
      { alertaWebhookUrl: webhookUrl },
    );

    const servidor = app.listen(configuracao.porta, () => {
      registrarLog('info', 'api.started', { port: configuracao.porta });
    });

    servidor.on('error', (erro: NodeJS.ErrnoException) => {
      const detalhesErro = descreverErro(erro);
      registrarLog('fatal', 'api.listen_failed', detalhesErro);
      void enviarAlertaWebhook(webhookUrl, {
        event: 'api.startup_failed',
        severity: 'critical',
        message: 'A API não conseguiu iniciar o servidor HTTP',
        errorType: detalhesErro.errorName,
      });
      banco?.close();
      process.exitCode = 1;
    });
  } catch (erro) {
    const detalhesErro = descreverErro(erro);
    registrarLog('fatal', 'api.startup_failed', {
      ...detalhesErro,
      bancoDesatualizado: erro instanceof ErroBancoDesatualizado,
    });
    banco?.close();
    await enviarAlertaWebhook(webhookUrl, {
      event: 'api.startup_failed',
      severity: 'critical',
      message: 'A API não conseguiu concluir a inicialização',
      errorType: detalhesErro.errorName,
    });
    process.exitCode = 1;
  }
}

void iniciarServidor();
*/
if (existsSync('.env')) loadEnvFile();
const configuracao = lerConfiguracao();
const porta = configuracao.porta;
const server = criarApp().listen(porta, () => {
  console.log('Servidor iniciado na porta', porta);
});
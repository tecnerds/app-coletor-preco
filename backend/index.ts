import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import { documentoOpenApi } from './api/documentacao.js';
import { criarMiddlewareAutenticar } from './api/middlewares/autenticar.js';
import { registrarRequisicoes } from './api/middlewares/registrar-requisicoes.js';
import { tratarErros, tratarRotaNaoEncontrada } from './api/middlewares/tratar-erros.js';
import { criarRotasAutenticacao } from './api/rotas/rotas-autenticacao.js';
import { criarRotasColetas } from './api/rotas/rotas-coletas.js';
import { criarRotasEstoque } from './api/rotas/rotas-estoque.js';
import {
  criarRotasCadastroProduto,
  criarRotasIdentificacoes,
  criarRotasIdentificacoesDaLoja,
} from './api/rotas/rotas-identificacoes.js';
import { criarRotasFrontend } from './api/rotas/rotas-frontend.js';
import { criarRotasArquivosImagem, criarRotasImagemProduto } from './api/rotas/rotas-imagens.js';
import { criarRotasPrecos } from './api/rotas/rotas-precos.js';
import { criarRotasAjustesLista, criarRotasListaColeta } from './api/rotas/rotas-lista-coleta.js';
import { criarRotasImportacoes } from './api/rotas/rotas-importacoes.js';
import { criarRotasLojas } from './api/rotas/rotas-lojas.js';
import { criarRotasCaixa, criarRotasNfce } from './api/rotas/rotas-nfce.js';
import { criarRotasProdutos } from './api/rotas/rotas-produtos.js';
import { criarRotasUsuarios } from './api/rotas/rotas-usuarios.js';
import { ArmazenamentoImagensDisco } from './infraestrutura/armazenamento-imagens.js';
import type { Banco } from './infraestrutura/banco.js';
import {
  LIMITE_DIARIO_IMAGENS_PADRAO,
  PASTA_FOTOS_IDENTIFICACAO_PADRAO,
  PASTA_IMAGENS_PADRAO,
} from './infraestrutura/configuracao.js';
import { CompositorEcommerceSharp } from './infraestrutura/compositor-ecommerce.js';
import { LeitorNfceXml } from './infraestrutura/nfce-xml.js';
import { LeitorRelatorioXls } from './infraestrutura/relatorio-gerenciador-xml.js';
import { CatalogoOpenFoodFacts } from './infraestrutura/open-food-facts.js';
import { GerenciadorToken } from './infraestrutura/token.js';
import { TransacaoSqlite } from './infraestrutura/transacao-sqlite.js';
import { RepositorioAlteracaoProduto } from './repository/repositorio-alteracao-produto.js';
import { RepositorioCodigoProdutoLoja } from './repository/repositorio-codigo-produto-loja.js';
import { RepositorioColeta } from './repository/repositorio-coleta.js';
import { RepositorioIdentificacao } from './repository/repositorio-identificacao.js';
import { RepositorioImagemProduto } from './repository/repositorio-imagem-produto.js';
import { RepositorioImportacao } from './repository/repositorio-importacao.js';
import { RepositorioListaColeta } from './repository/repositorio-lista-coleta.js';
import { RepositorioLoja } from './repository/repositorio-loja.js';
import { RepositorioMovimento } from './repository/repositorio-movimento.js';
import { RepositorioNfce } from './repository/repositorio-nfce.js';
import { RepositorioProduto } from './repository/repositorio-produto.js';
import { RepositorioUsuario } from './repository/repositorio-usuario.js';
import { ServicoAutenticacao } from './service/servico-autenticacao.js';
import { ServicoColeta } from './service/servico-coleta.js';
import type {
  CompositorEcommercePorta,
  LeitorEmbalagemPorta,
  RecortadorFundoPorta,
} from './service/portas/identificacao.js';
import type { ArmazenamentoImagensPorta, CatalogoImagensPorta } from './service/portas/imagens.js';
import { ServicoEstoque } from './service/servico-estoque.js';
import { ServicoIdentificacao } from './service/servico-identificacao.js';
import { ServicoImagemProduto } from './service/servico-imagem-produto.js';
import { ServicoImportacao } from './service/servico-importacao.js';
import { ServicoListaColeta } from './service/servico-lista-coleta.js';
import { ServicoLoja } from './service/servico-loja.js';
import { ServicoNfce } from './service/servico-nfce.js';
import { ServicoProduto } from './service/servico-produto.js';
import { ServicoUsuario } from './service/servico-usuario.js';

export interface Servicos {
  autenticacao: ServicoAutenticacao;
  usuarios: ServicoUsuario;
  lojas: ServicoLoja;
  produtos: ServicoProduto;
  coletas: ServicoColeta;
  listaColeta: ServicoListaColeta;
  estoque: ServicoEstoque;
  importacoes: ServicoImportacao;
  imagens: ServicoImagemProduto;
  identificacoes: ServicoIdentificacao;
  nfce: ServicoNfce;
}

/** Fotos dos produtos: onde guardar, onde buscar e quantas buscas por dia. */
export interface OpcoesImagens {
  catalogo: CatalogoImagensPorta;
  armazenamento: ArmazenamentoImagensPorta;
  limiteDiario: number;
  agora?: () => Date;
}

/** Identificação pela foto: a IA, quem monta a foto de e-commerce e onde ficam as fotos originais (privadas). */
export interface OpcoesIdentificacao {
  leitor: LeitorEmbalagemPorta | null;
  compositor: CompositorEcommercePorta;
  /** Recorte de fundo (Photoroom); sem ele, a foto de e-commerce sai pelo contorno da IA. */
  recortador?: RecortadorFundoPorta | null;
  fotos: ArmazenamentoImagensPorta;
  limiteDiarioIa: number;
}

/** Tamanho máximo do lote de XMLs da NFC-e já descompactado (cerca de 10 mil notas). */
const LIMITE_LOTE_NFCE = '100mb';

/** Raiz de composição: liga os repositórios SQLite aos serviços. */
export function criarServicos(
  banco: Banco,
  token: { segredoJwt: string; expiracaoToken: string },
  imagens: OpcoesImagens = {
    catalogo: new CatalogoOpenFoodFacts(),
    armazenamento: new ArmazenamentoImagensDisco(PASTA_IMAGENS_PADRAO),
    limiteDiario: LIMITE_DIARIO_IMAGENS_PADRAO,
  },
  // Sem IA por padrão (scripts de linha de comando); o servidor passa a de verdade.
  identificacao: OpcoesIdentificacao = {
    leitor: null,
    compositor: new CompositorEcommerceSharp(),
    fotos: new ArmazenamentoImagensDisco(PASTA_FOTOS_IDENTIFICACAO_PADRAO),
    limiteDiarioIa: 0,
  },
): Servicos {
  const repositorioUsuario = new RepositorioUsuario(banco);
  const repositorioLoja = new RepositorioLoja(banco);
  const repositorioProduto = new RepositorioProduto(banco);
  const repositorioColeta = new RepositorioColeta(banco);
  const repositorioMovimento = new RepositorioMovimento(banco);
  const repositorioImagem = new RepositorioImagemProduto(banco);
  const repositorioCodigo = new RepositorioCodigoProdutoLoja(banco);
  const repositorioImportacao = new RepositorioImportacao(banco);
  const repositorioAlteracao = new RepositorioAlteracaoProduto(banco);
  const transacao = new TransacaoSqlite(banco);

  return {
    autenticacao: new ServicoAutenticacao(
      repositorioUsuario,
      new GerenciadorToken(token.segredoJwt, token.expiracaoToken),
    ),
    usuarios: new ServicoUsuario(repositorioUsuario),
    lojas: new ServicoLoja(repositorioLoja),
    produtos: new ServicoProduto(repositorioProduto),
    coletas: new ServicoColeta(repositorioColeta, repositorioProduto, repositorioLoja),
    listaColeta: new ServicoListaColeta(
      new RepositorioListaColeta(banco),
      repositorioLoja,
      repositorioProduto,
      imagens.agora,
    ),
    estoque: new ServicoEstoque(repositorioMovimento, repositorioProduto, repositorioLoja),
    importacoes: new ServicoImportacao(
      repositorioLoja,
      repositorioProduto,
      repositorioCodigo,
      repositorioImportacao,
      repositorioMovimento,
      repositorioColeta,
      transacao,
    ),
    imagens: new ServicoImagemProduto(
      repositorioProduto,
      repositorioImagem,
      imagens.catalogo,
      imagens.armazenamento,
      imagens.limiteDiario,
      imagens.agora,
    ),
    identificacoes: new ServicoIdentificacao({
      repositorioLoja,
      repositorioProduto,
      repositorioColeta,
      repositorioImagem,
      repositorioIdentificacao: new RepositorioIdentificacao(banco),
      repositorioAlteracao,
      transacao,
      ...identificacao,
      recortador: identificacao.recortador ?? null,
      imagens: imagens.armazenamento,
      agora: imagens.agora,
    }),
    nfce: new ServicoNfce({
      leitor: new LeitorNfceXml(),
      leitorRelatorio: new LeitorRelatorioXls(),
      repositorioLoja,
      repositorioProduto,
      repositorioCodigo,
      repositorioNfce: new RepositorioNfce(banco),
      repositorioMovimento,
      repositorioColeta,
      repositorioAlteracao,
      repositorioImportacao,
      transacao,
      agora: imagens.agora,
    }),
  };
}

/** Só a API, com as rotas na raiz; quem a publica em /api é criarAppWeb. */
export function criarApp(servicos: Servicos): Express {
  const app = express();
  app.disable('x-powered-by'); // Não revela que a API usa Express.
  app.use(registrarRequisicoes);
  // Só as rotas de importação aceitam corpo grande; precisa vir antes do parser geral, que ignora corpo já lido.
  app.use('/lojas/:id/importacoes', express.json({ limit: '5mb' }));
  // O lote de XMLs chega em gzip; o limite vale para o JSON já descompactado.
  app.use('/lojas/:id/nfce', express.json({ limit: LIMITE_LOTE_NFCE }));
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
  app.use('/usuarios', autenticar, criarRotasUsuarios(servicos.usuarios));
  app.use('/lojas/:id/estoque', autenticar, criarRotasEstoque(servicos.estoque));
  app.use('/lojas/:id/importacoes', autenticar, criarRotasImportacoes(servicos.importacoes));
  app.use('/lojas/:id/nfce', autenticar, criarRotasNfce(servicos.nfce));
  app.use('/lojas/:id/produtos/:produtoId/caixa', autenticar, criarRotasCaixa(servicos.nfce));
  app.use('/lojas/:id/precos', autenticar, criarRotasPrecos(servicos.coletas));
  app.use('/lojas/:id/lista-coleta', autenticar, criarRotasListaColeta(servicos.listaColeta));
  app.use('/lojas/:id/identificacoes', autenticar, criarRotasIdentificacoesDaLoja(servicos.identificacoes));
  app.use('/lojas', autenticar, criarRotasLojas(servicos.lojas));
  app.use('/produtos/:id/imagem', autenticar, criarRotasImagemProduto(servicos.imagens));
  app.use('/produtos/:id/cadastro', autenticar, criarRotasCadastroProduto(servicos.identificacoes));
  app.use('/produtos', autenticar, criarRotasProdutos(servicos.produtos, servicos.coletas));
  app.use('/imagens', criarRotasArquivosImagem(servicos.imagens));
  app.use('/lista-coleta/ajustes', autenticar, criarRotasAjustesLista(servicos.listaColeta));
  app.use('/coletas', autenticar, criarRotasColetas(servicos.coletas));
  app.use('/identificacoes', autenticar, criarRotasIdentificacoes(servicos.identificacoes));

  app.use(tratarRotaNaoEncontrada);
  app.use(tratarErros);
  return app;
}

/**
 * O que o servidor publica: a API em /api e o frontend no resto. O prefixo é necessário porque a API
 * e as telas têm rotas iguais (/produtos). Sem frontend gerado (null), só a API.
 */
export function criarAppWeb(servicos: Servicos, pastaFrontend: string | null): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use('/api', criarApp(servicos));
  if (pastaFrontend) app.use(criarRotasFrontend(pastaFrontend));

  app.use(tratarRotaNaoEncontrada);
  app.use(tratarErros);
  return app;
}

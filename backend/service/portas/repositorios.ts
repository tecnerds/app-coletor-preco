import type {
  AlteracaoProduto,
  ColetaDetalhada,
  ColetaPreco,
  FiltroColetas,
  FiltroExtrato,
  FiltroSaldos,
  Identificacao,
  ImagemProduto,
  Importacao,
  ItemExtrato,
  Loja,
  MovimentoEstoque,
  NovaAlteracaoProduto,
  NovaColetaPreco,
  NovaIdentificacao,
  NovaImagemProduto,
  NovaImportacao,
  NovaLoja,
  NovoMovimento,
  NovoProduto,
  NovoUsuario,
  PrecoNaLoja,
  Produto,
  CadastroProduto,
  CamposCadastro,
  ParCategoria,
  SaldoProduto,
  TentativaImagem,
  Usuario,
  UltimoPrecoPorLoja,
} from '../tipos.js';

export interface RepositorioUsuarioPorta {
  inserir(novo: NovoUsuario): Usuario;
  buscarPorId(id: number): Usuario | undefined;
  buscarPorEmail(email: string): Usuario | undefined;
}

export interface RepositorioLojaPorta {
  inserir(nova: NovaLoja): Loja;
  listar(): Loja[];
  atualizar(id: number, campos: { propria: boolean }): Loja | undefined;
  buscarPorId(id: number): Loja | undefined;
}

export interface RepositorioProdutoPorta {
  inserir(novo: NovoProduto): Produto;
  buscarPorId(id: number): Produto | undefined;
  buscarPorEan(ean: string): Produto | undefined;
  pesquisarPorNome(termo: string): Produto[];
  buscarCadastro(id: number): CadastroProduto | undefined;
  /** Grava só os campos informados. */
  atualizarCadastro(id: number, campos: CamposCadastro): void;
  /** Pares categoria/subcategoria em uso no cadastro (as listas do ERP). */
  listarCategorias(): ParCategoria[];
}

export interface RepositorioColetaPorta {
  inserir(nova: NovaColetaPreco): ColetaPreco;
  listar(filtro: FiltroColetas): ColetaDetalhada[];
  ultimosPorLoja(produtoId: number): UltimoPrecoPorLoja[];
  /** Produtos cujo nome contém todos os termos, ou com este código da loja/EAN, com o último preço na loja. */
  pesquisarPrecosDaLoja(lojaId: number, termos: string[], codigo: string | null): PrecoNaLoja[];
  /** Só os produtos com este código da loja/EAN, ou este id, com o último preço na loja. */
  precosExatosNaLoja(lojaId: number, chave: { codigo: string | null; produtoId: number | null }): PrecoNaLoja[];
}

export interface RepositorioMovimentoPorta {
  inserir(novo: NovoMovimento): MovimentoEstoque;
  saldo(lojaId: number, produtoId: number): number;
  saldos(lojaId: number, filtro: FiltroSaldos): SaldoProduto[];
  saldoDoProduto(lojaId: number, produtoId: number): SaldoProduto | undefined;
  extrato(lojaId: number, produtoId: number, filtro: FiltroExtrato): ItemExtrato[];
}

export interface RepositorioImportacaoPorta {
  inserir(nova: NovaImportacao): Importacao;
  buscarPorHash(lojaId: number, hash: string): Importacao | undefined;
  listar(lojaId: number): Importacao[];
}

export interface RepositorioCodigoProdutoLojaPorta {
  buscar(lojaId: number, codigo: string): number | undefined;
  vincular(lojaId: number, codigo: string, produtoId: number): void;
}

export interface RepositorioImagemProdutoPorta {
  buscar(produtoId: number): ImagemProduto | undefined;
  inserir(nova: NovaImagemProduto): ImagemProduto;
  buscarTentativa(produtoId: number): TentativaImagem | undefined;
  /** Grava a última tentativa do produto, substituindo a anterior. */
  registrarTentativa(tentativa: TentativaImagem): void;
  contarTentativasDesde(inicio: string): number;
  /** Grava a foto do produto, trocando a que houver. */
  substituir(imagem: ImagemProduto): void;
  remover(produtoId: number): void;
}

export interface RepositorioIdentificacaoPorta {
  inserir(nova: NovaIdentificacao): Identificacao;
  buscar(id: number): Identificacao | undefined;
  gravarImagemEcommerce(id: number, arquivo: string): void;
  confirmar(id: number, dados: { produtoId: number; eanConfirmado: string; confirmadoEm: string }): void;
  marcarDesfeita(id: number): void;
  /** Identificações em que a IA foi chamada depois deste instante (limite diário). */
  contarChamadasIaDesde(inicio: string): number;
}

export interface RepositorioAlteracaoProdutoPorta {
  inserir(nova: NovaAlteracaoProduto): AlteracaoProduto;
  listarDaIdentificacao(identificacaoId: number): AlteracaoProduto[];
  marcarDesfeita(id: number, desfeitaEm: string): void;
}

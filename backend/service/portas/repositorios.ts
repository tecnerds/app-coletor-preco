import type { AjusteLista, AjusteListaDetalhado, ProdutoDaLista, VendasProduto } from '../lista-coleta.js';
import type { ItemVendido, NfceDetalhada, NfceGravada, NovaNfce, ResumoNfce, UltimaVendaNfce } from '../nfce.js';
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
  OrigemColeta,
} from '../tipos.js';

export interface RepositorioUsuarioPorta {
  inserir(novo: NovoUsuario): Usuario;
  buscarPorId(id: number): Usuario | undefined;
  buscarPorEmail(email: string): Usuario | undefined;
  /** Todas as contas, em ordem de nome. */
  listar(): Usuario[];
  /** Muda uma conta que existe. */
  atualizar(id: number, campos: Pick<Usuario, 'perfil' | 'ativo'>): Usuario;
  contar(): number;
  contarAdminsAtivos(): number;
}

export interface RepositorioLojaPorta {
  inserir(nova: NovaLoja): Loja;
  listar(): Loja[];
  atualizar(id: number, campos: { propria: boolean }): Loja | undefined;
  buscarPorId(id: number): Loja | undefined;
  definirCnpj(id: number, cnpj: string): void;
  buscarPorCnpj(cnpj: string): Loja | undefined;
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

/** Coleta excluída não aparece em nenhuma consulta. */
export interface RepositorioColetaPorta {
  inserir(nova: NovaColetaPreco): ColetaPreco;
  buscarPorId(id: number): ColetaPreco | undefined;
  /** Marca a coleta como excluída; o registro continua no banco, com quem excluiu e quando. */
  excluir(id: number, usuarioId: number, quando: string): void;
  /** Última coleta do produto na loja antes deste instante, de qualquer origem. */
  anterior(produtoId: number, lojaId: number, antesDe: string): ColetaPreco | undefined;
  /** Coleta mais recente do produto na loja feita por esta origem ('manual' é a da gôndola). */
  ultimaDaOrigem(produtoId: number, lojaId: number, origem: OrigemColeta): ColetaPreco | undefined;
  listar(filtro: FiltroColetas): ColetaDetalhada[];
  ultimosPorLoja(produtoId: number): UltimoPrecoPorLoja[];
  /** Produtos cujo nome contém todos os termos, ou com este código da loja/EAN, com o último preço na loja. */
  pesquisarPrecosDaLoja(lojaId: number, termos: string[], codigo: string | null): PrecoNaLoja[];
  /** Só os produtos com este código da loja/EAN, ou este id, com o último preço na loja. */
  precosExatosNaLoja(lojaId: number, chave: { codigo: string | null; produtoId: number | null }): PrecoNaLoja[];
}

export interface RepositorioListaColetaPorta {
  /** Quando foi a última venda nas lojas próprias; null se ainda não há vendas. */
  ultimaVendaEm(): string | null;
  /** Vendas de cada produto nas lojas próprias a partir deste instante (ISO UTC). */
  vendasDesde(desde: string): VendasProduto[];
  /** Os produtos com o preço e a situação deles na loja, na ordem recebida. */
  produtosNaLoja(lojaId: number, produtos: readonly number[]): ProdutoDaLista[];
  /** Grava a marcação, renovando a que houver. */
  marcarNaoEncontrado(lojaId: number, produtoId: number, usuarioId: number, quando: string): void;
  desmarcarNaoEncontrado(lojaId: number, produtoId: number): void;
  /** Em ordem de nome do produto. */
  listarAjustes(): AjusteListaDetalhado[];
  /** Grava o ajuste do produto, substituindo o que houver. */
  ajustar(ajuste: AjusteLista, usuarioId: number, quando: string): void;
  removerAjuste(produtoId: number): void;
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

export interface RepositorioNfcePorta {
  /** Loja e situação da nota, se ela já foi importada. */
  buscar(chave: string): NfceGravada | undefined;
  /** Grava a nota com os itens e os pagamentos. */
  inserir(nova: NovaNfce): void;
  marcarCancelada(chave: string, canceladaEm: string): void;
  /** Produto e quantidade de cada item da nota, para devolver ao estoque no cancelamento. */
  itensVendidos(chave: string): ItemVendido[];
  /** Notas da loja emitidas no intervalo [de, ate) (ISO UTC; null não limita), da mais nova para a mais antiga. */
  listar(
    lojaId: number,
    filtro: { de: string | null; ate: string | null; limite: number; deslocamento: number },
  ): ResumoNfce[];
  detalhar(chave: string): NfceDetalhada | undefined;
  /** Item da venda mais recente do produto em nota autorizada da loja. */
  ultimaVenda(lojaId: number, produtoId: number): UltimaVendaNfce | undefined;
  /** Quantidade do produto vendida em notas autorizadas da loja emitidas a partir deste instante (ISO UTC). */
  quantidadeVendida(lojaId: number, produtoId: number, desde: string): number;
  /** Valor total das notas da loja que estão entre estas chaves (as que não foram importadas não aparecem). */
  valoresDasNotas(lojaId: number, chaves: readonly string[]): { chave: string; valorTotalCentavos: number }[];
  /** Quantas notas da loja emitidas no intervalo [de, ate) (ISO UTC) não estão entre estas chaves. */
  contarForaDaLista(lojaId: number, intervalo: { de: string; ate: string }, chaves: readonly string[]): number;
}

export interface RepositorioAlteracaoProdutoPorta {
  inserir(nova: NovaAlteracaoProduto): AlteracaoProduto;
  listarDaIdentificacao(identificacaoId: number): AlteracaoProduto[];
  marcarDesfeita(id: number, desfeitaEm: string): void;
}

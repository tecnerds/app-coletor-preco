import type {
  ColetaDetalhada,
  ColetaPreco,
  FiltroColetas,
  FiltroExtrato,
  FiltroSaldos,
  Importacao,
  ItemExtrato,
  Loja,
  MovimentoEstoque,
  NovaColetaPreco,
  NovaImportacao,
  NovaLoja,
  NovoMovimento,
  NovoProduto,
  NovoUsuario,
  Produto,
  SaldoProduto,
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
}

export interface RepositorioColetaPorta {
  inserir(nova: NovaColetaPreco): ColetaPreco;
  listar(filtro: FiltroColetas): ColetaDetalhada[];
  ultimosPorLoja(produtoId: number): UltimoPrecoPorLoja[];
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

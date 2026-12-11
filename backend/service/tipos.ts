// Tipos de negócio compartilhados entre service e repository.
// Datas são strings ISO-8601 em UTC; preços são centavos inteiros.

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  hashSenha: string;
  criadoEm: string;
}
export type NovoUsuario = Omit<Usuario, 'id' | 'criadoEm'>;

export interface Loja {
  id: number;
  nome: string;
  rede: string | null;
  cidade: string | null;
  endereco: string | null;
  /** Loja própria: só ela tem estoque e importação de vendas. */
  propria: boolean;
  criadoEm: string;
}
export type NovaLoja = Omit<Loja, 'id' | 'criadoEm' | 'propria'> & { propria?: boolean };

export interface Produto {
  id: number;
  /** Null para produtos criados pela importação que só têm código interno da loja. */
  ean: string | null;
  nome: string;
  marca: string | null;
  unidade: string | null;
  ncm: string | null;
  criadoEm: string;
}
export type NovoProduto = Omit<Produto, 'id' | 'criadoEm' | 'ncm'> & { ncm?: string | null };

export interface ColetaPreco {
  id: number;
  produtoId: number;
  lojaId: number;
  precoCentavos: number;
  emPromocao: boolean;
  coletadoEm: string;
  coletadoPor: number;
  criadoEm: string;
}
export type NovaColetaPreco = Omit<ColetaPreco, 'id' | 'criadoEm'>;

/** Coleta com os nomes do produto e da loja, usada nas listagens. */
export interface ColetaDetalhada extends ColetaPreco {
  produtoNome: string;
  lojaNome: string;
}

export interface FiltroColetas {
  produtoId?: number;
  lojaId?: number;
  limite: number;
  deslocamento: number;
}

export interface UltimoPrecoPorLoja {
  lojaId: number;
  lojaNome: string;
  lojaRede: string | null;
  precoCentavos: number;
  emPromocao: boolean;
  coletadoEm: string;
}

/** Consulta de preço pelo código de barras: o produto e o último preço em cada loja. */
export interface ConsultaPreco {
  produto: Produto;
  precos: UltimoPrecoPorLoja[];
}

export type UsuarioPublico = Omit<Usuario, 'hashSenha'>;

// Estoque. Quantidades em milésimos inteiros (0.112 kg = 112); custos em centavos.

export type TipoMovimento = 'entrada' | 'venda' | 'inventario' | 'ajuste';

export interface MovimentoEstoque {
  id: number;
  lojaId: number;
  produtoId: number;
  tipo: TipoMovimento;
  /** Positivo entra, negativo sai. */
  quantidadeMilesimos: number;
  /** Só no inventário: o que foi contado. */
  quantidadeContadaMilesimos: number | null;
  custoUnitarioCentavos: number | null;
  documento: string | null;
  data: string;
  importacaoId: number | null;
  registradoPor: number;
  criadoEm: string;
}
export type NovoMovimento = Omit<MovimentoEstoque, 'id' | 'criadoEm'>;

export type SituacaoSaldo = 'negativo' | 'zerado' | 'positivo';

export interface FiltroSaldos {
  busca?: string;
  situacao?: SituacaoSaldo;
  limite: number;
  deslocamento: number;
}

export interface SaldoProduto {
  produtoId: number;
  nome: string;
  ean: string | null;
  unidade: string | null;
  /** Código do produto na loja, quando houver. */
  codigoLoja: string | null;
  saldoMilesimos: number;
  /** Null quando o produto ainda não teve movimento na loja. */
  ultimoMovimentoEm: string | null;
  ultimoInventarioEm: string | null;
}

export interface FiltroExtrato {
  limite: number;
  deslocamento: number;
}

export interface ItemExtrato extends MovimentoEstoque {
  saldoAcumuladoMilesimos: number;
}

export interface Importacao {
  id: number;
  lojaId: number;
  hash: string;
  origem: string | null;
  periodoInicio: string | null;
  periodoFim: string | null;
  totalProdutos: number;
  totalVendas: number;
  importadoPor: number;
  criadoEm: string;
}
export type NovaImportacao = Omit<Importacao, 'id' | 'criadoEm'>;

// Arquivo de importação de vendas (JSON gerado a partir do sistema da loja).

export interface ProdutoImportado {
  /** Código interno da loja. */
  codigo: string;
  ean: string | null;
  nome: string;
  unidade?: string | null;
  ncm?: string | null;
}

export interface VendaImportada {
  codigoProduto: string;
  numeroNota: string | number;
  data: string;
  quantidade: number | string;
  precoUnitario: string;
  valorTotal: string;
}

export interface AvisoImportacao {
  linha?: number;
  codigoProduto?: string;
  mensagem: string;
}

export interface ArquivoImportacao {
  produtos: ProdutoImportado[];
  vendas: VendaImportada[];
  avisos?: AvisoImportacao[];
  origem?: string | null;
  periodo?: { inicio: string; fim: string } | null;
  totais?: Record<string, number>;
  geradoEm?: string;
}

export interface ConflitoImportacao {
  codigoProduto: string;
  mensagem: string;
}

export interface PreviaImportacao {
  jaImportado: boolean;
  totais: {
    produtos: number;
    produtosNovos: number;
    produtosExistentes: number;
    semEan: number;
    vendas: number;
  };
  periodo: { inicio: string; fim: string } | null;
  avisos: AvisoImportacao[];
  conflitos: ConflitoImportacao[];
}

export interface ResultadoImportacao {
  importacaoId: number;
  produtosCriados: number;
  produtosExistentes: number;
  movimentos: number;
  coletas: number;
}

// Contrato da API de estoque e importação (ver docs/plano-estoque.md).
// Quantidades e saldos: texto decimal com 3 casas ('0.112', '-4.000'). Custos e preços: 2 casas ('2.50').

export type TipoMovimento = 'entrada' | 'venda' | 'inventario' | 'ajuste'
/** nao_inventariado: negativo de um item nunca contado; negativo: só itens já contados. */
export type SituacaoSaldo = 'negativo' | 'zerado' | 'positivo' | 'nao_inventariado'

/** GET /lojas/:id/estoque (lista) e GET /lojas/:id/estoque/:produtoId (um produto; saldo '0.000' se não houver movimento). */
export interface SaldoProduto {
  produtoId: number
  nome: string
  ean: string | null
  unidade: string | null
  codigoLoja: string | null
  saldo: string
  ultimoMovimentoEm: string | null
  ultimoInventarioEm: string | null
}

export interface FiltroSaldos {
  busca?: string
  situacao?: SituacaoSaldo
  limite?: number
  deslocamento?: number
}

/** Resposta de POST entradas / inventario / ajustes. */
export interface Movimento {
  id: number
  lojaId: number
  produtoId: number
  tipo: TipoMovimento
  quantidade: string
  quantidadeContada: string | null
  custoUnitario: string | null
  documento: string | null
  data: string
  importacaoId: number | null
  registradoPor: number
  criadoEm: string
}

/** GET /lojas/:id/estoque/:produtoId/movimentos (mais recente primeiro). */
export interface ItemExtrato extends Movimento {
  saldoAcumulado: string
}

export interface NovaEntrada {
  produtoId: number
  quantidade: string
  custoUnitario?: string
  documento?: string
  data?: string
}

export interface NovoInventario {
  produtoId: number
  quantidadeContada: string
}

export interface NovoAjuste {
  produtoId: number
  /** Com sinal: '-1.000' tira, '2.000' põe. */
  quantidade: string
  motivo: string
}

/** Corpo de POST /lojas/:id/importacoes(/previa): o JSON gerado a partir da planilha. */
export interface ArquivoImportacao {
  origem?: string
  geradoEm?: string
  periodo?: { inicio: string; fim: string }
  totais?: Record<string, number>
  avisos?: { linha: number; codigoProduto: string; mensagem: string }[]
  produtos: { codigo: string; ean: string | null; nome: string; unidade: string; ncm: string }[]
  vendas: {
    codigoProduto: string
    numeroNota: number
    data: string
    quantidade: number
    precoUnitario: string
    valorTotal: string
  }[]
}

/** Resposta de POST /lojas/:id/importacoes/previa. */
export interface PreviaImportacao {
  jaImportado: boolean
  totais: { produtos: number; produtosNovos: number; produtosExistentes: number; semEan: number; vendas: number }
  periodo: { inicio: string; fim: string } | null
  avisos: { linha: number; codigoProduto: string; mensagem: string }[]
  conflitos: { codigoProduto: string; mensagem: string }[]
}

/** Resposta 201 de POST /lojas/:id/importacoes. */
export interface ResultadoImportacao {
  importacaoId: number
  produtosCriados: number
  produtosExistentes: number
  movimentos: number
  coletas: number
}

/** GET /lojas/:id/importacoes */
export interface Importacao {
  id: number
  origem: string | null
  periodoInicio: string | null
  periodoFim: string | null
  totalProdutos: number
  totalVendas: number
  importadoPor: number
  criadoEm: string
}

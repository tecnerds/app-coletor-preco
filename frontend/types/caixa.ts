/** Resposta de GET /lojas/:id/produtos/:produtoId/caixa (preços como texto decimal). */
export interface CaixaProduto {
  ultimaVenda: { preco: string; vendidoEm: string; emPromocao: boolean } | null
  /** Quantidade vendida nos últimos 7 dias, com 3 casas ('32.000'). */
  vendidos7Dias: string
  unidade: string | null
  gondola: { preco: string; coletadoEm: string; emPromocao: boolean } | null
  divergencia: 'caixa_acima' | 'caixa_abaixo' | null
}

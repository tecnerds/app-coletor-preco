import type { ClienteApi } from '~/utils/cliente-api'
import type { FiltroSaldos, ItemExtrato, SaldoProduto } from '~/types/estoque'

/** Remove campos indefinidos ou vazios para não poluir a query. */
function limparQuery<T extends object>(filtro: T) {
  return Object.fromEntries(Object.entries(filtro).filter(([, v]) => v !== undefined && v !== ''))
}

export function listarSaldos(api: ClienteApi, lojaId: number, filtro: FiltroSaldos = {}) {
  return api<SaldoProduto[]>(`/lojas/${lojaId}/estoque`, { query: limparQuery(filtro) })
}

export function obterExtrato(
  api: ClienteApi,
  lojaId: number,
  produtoId: number,
  paginacao: { limite?: number; deslocamento?: number } = {},
) {
  return api<ItemExtrato[]>(`/lojas/${lojaId}/estoque/${produtoId}/movimentos`, { query: limparQuery(paginacao) })
}

export function obterSaldo(api: ClienteApi, lojaId: number, produtoId: number) {
  return api<SaldoProduto>(`/lojas/${lojaId}/estoque/${produtoId}`)
}

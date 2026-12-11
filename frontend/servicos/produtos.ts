import type { ClienteApi } from '~/utils/cliente-api'
import type { ConsultaPreco, NovoProduto, Produto, UltimoPreco } from '~/types/api'

export function buscarProdutos(api: ClienteApi, busca: string) {
  return api<Produto[]>('/produtos', { query: { busca } })
}

export function buscarProdutoPorEan(api: ClienteApi, ean: string) {
  return api<Produto>(`/produtos/ean/${ean}`)
}

export function criarProduto(api: ClienteApi, dados: NovoProduto) {
  return api<Produto>('/produtos', { method: 'POST', body: dados })
}

export function obterProduto(api: ClienteApi, id: number) {
  return api<Produto>(`/produtos/${id}`)
}

export function listarUltimosPrecos(api: ClienteApi, produtoId: number) {
  return api<UltimoPreco[]>(`/produtos/${produtoId}/ultimos-precos`)
}

/** Consulta de preço ao bipar: produto e último preço em cada loja numa única chamada. */
export function consultarPrecoPorEan(api: ClienteApi, ean: string) {
  return api<ConsultaPreco>(`/produtos/ean/${ean}/precos`)
}

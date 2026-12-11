import type { ClienteApi } from '~/utils/cliente-api'
import type { PrecoNaLoja } from '~/types/api'

/** Consulta de preço na loja: produtos por nome, código da loja ou EAN, com o último preço nela. */
export function pesquisarPrecosDaLoja(api: ClienteApi, lojaId: number, busca: string) {
  return api<PrecoNaLoja[]>(`/lojas/${lojaId}/precos`, { query: { busca } })
}

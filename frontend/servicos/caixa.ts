import type { ClienteApi } from '~/utils/cliente-api'
import type { CaixaProduto } from '~/types/caixa'

export function obterCaixaProduto(api: ClienteApi, lojaId: number, produtoId: number) {
  return api<CaixaProduto>(`/lojas/${lojaId}/produtos/${produtoId}/caixa`)
}

import type { ClienteApi } from '~/utils/cliente-api'
import type { ImagemProduto } from '~/types/api'

/** Foto do produto. Se ainda não houver, a API tenta o Open Food Facts nesta hora (aos poucos, com limite diário). */
export function obterImagemProduto(api: ClienteApi, produtoId: number) {
  return api<{ imagem: ImagemProduto | null }>(`/produtos/${produtoId}/imagem`)
}

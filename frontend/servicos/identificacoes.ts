import type {
  AlteracaoCadastro,
  CadastroProduto,
  CampoRecusavel,
  Identificacao,
  PreviaCadastro,
  SituacaoCadastro,
} from '~/types/api'
import type { ClienteApi } from '~/utils/cliente-api'

/**
 * Foto da frente do produto: a IA lê e a API procura no cadastro (EAN impresso, código da etiqueta, nome).
 * Com o produto já escolhido, a IA só confere se a foto é dele. O corpo é o próprio arquivo.
 */
export function identificarPorFoto(api: ClienteApi, lojaId: number, foto: Blob, produtoId?: number) {
  return api<Identificacao>(`/lojas/${lojaId}/identificacoes`, {
    method: 'POST',
    body: foto,
    headers: { 'Content-Type': foto.type },
    query: produtoId === undefined ? {} : { produtoId },
  })
}

/** Monta a foto para e-commerce (1200x1200, fundo branco): recorte do Photoroom ou, se ele faltar ou falhar, o contorno que a IA marcou. */
export function prepararImagemEcommerce(api: ClienteApi, identificacaoId: number) {
  return api<{ imagem: string }>(`/identificacoes/${identificacaoId}/imagem`, { method: 'POST' })
}

/** Checagens do código de barras lido e o que seria preenchido, sem gravar. */
export function previaCadastro(api: ClienteApi, identificacaoId: number, pedido: { produtoId: number; ean: string }) {
  return api<PreviaCadastro>(`/identificacoes/${identificacaoId}/previa`, { method: 'POST', body: pedido })
}

export function confirmarCadastro(
  api: ClienteApi,
  identificacaoId: number,
  pedido: { produtoId: number; ean: string; recusados: CampoRecusavel[] },
) {
  return api<{ produto: CadastroProduto; alteracoes: AlteracaoCadastro[] }>(
    `/identificacoes/${identificacaoId}/confirmar`,
    { method: 'POST', body: pedido },
  )
}

export function desfazerCadastro(api: ClienteApi, identificacaoId: number) {
  return api<{ produto: CadastroProduto; desfeitas: number }>(`/identificacoes/${identificacaoId}/desfazer`, {
    method: 'POST',
  })
}

/** O cadastro do produto e o que ainda falta nele. */
export function obterSituacaoCadastro(api: ClienteApi, produtoId: number) {
  return api<SituacaoCadastro>(`/produtos/${produtoId}/cadastro`)
}

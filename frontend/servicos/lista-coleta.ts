import type { ClienteApi } from '~/utils/cliente-api'
import type { AjusteLista, ListaColeta, TipoAjusteLista } from '~/types/api'

/** O que conferir na visita a esta loja, com a situação de cada produto nela. */
export function obterListaColeta(api: ClienteApi, lojaId: number) {
  return api<ListaColeta>(`/lojas/${lojaId}/lista-coleta`)
}

export function marcarNaoEncontrado(api: ClienteApi, lojaId: number, produtoId: number) {
  return api<void>(`/lojas/${lojaId}/lista-coleta/${produtoId}/nao-encontrado`, { method: 'PUT' })
}

export function desmarcarNaoEncontrado(api: ClienteApi, lojaId: number, produtoId: number) {
  return api<void>(`/lojas/${lojaId}/lista-coleta/${produtoId}/nao-encontrado`, { method: 'DELETE' })
}

// Ajustes do administrador, que valem para todas as lojas.

export function listarAjustes(api: ClienteApi) {
  return api<AjusteLista[]>('/lista-coleta/ajustes')
}

export function ajustarLista(api: ClienteApi, produtoId: number, tipo: TipoAjusteLista) {
  return api<void>(`/lista-coleta/ajustes/${produtoId}`, { method: 'PUT', body: { tipo } })
}

export function removerAjuste(api: ClienteApi, produtoId: number) {
  return api<void>(`/lista-coleta/ajustes/${produtoId}`, { method: 'DELETE' })
}

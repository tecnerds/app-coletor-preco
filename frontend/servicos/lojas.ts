import type { ClienteApi } from '~/utils/cliente-api'
import type { Loja, NovaLoja } from '~/types/api'

export function listarLojas(api: ClienteApi) {
  return api<Loja[]>('/lojas')
}

export function criarLoja(api: ClienteApi, dados: NovaLoja) {
  return api<Loja>('/lojas', { method: 'POST', body: dados })
}

export function obterLoja(api: ClienteApi, id: number) {
  return api<Loja>(`/lojas/${id}`)
}

export function atualizarLoja(api: ClienteApi, id: number, dados: { propria: boolean }) {
  return api<Loja>(`/lojas/${id}`, { method: 'PATCH', body: dados })
}

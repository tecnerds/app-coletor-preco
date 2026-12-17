import type { ClienteApi } from '~/utils/cliente-api'
import type { Coleta, ColetaDetalhada, FiltroColetas, NovaColeta } from '~/types/api'

export function criarColeta(api: ClienteApi, dados: NovaColeta) {
  return api<Coleta>('/coletas', { method: 'POST', body: dados })
}

export function listarColetas(api: ClienteApi, filtro: FiltroColetas = {}) {
  return api<ColetaDetalhada[]>('/coletas', { query: { ...filtro } })
}

export function excluirColeta(api: ClienteApi, id: number) {
  return api<void>(`/coletas/${id}`, { method: 'DELETE' })
}

import type { ClienteApi } from '~/utils/cliente-api'
import type { ArquivoImportacao, Importacao, PreviaImportacao, ResultadoImportacao } from '~/types/estoque'

export function previaImportacao(api: ClienteApi, lojaId: number, arquivo: ArquivoImportacao) {
  return api<PreviaImportacao>(`/lojas/${lojaId}/importacoes/previa`, { method: 'POST', body: arquivo })
}

export function importarVendas(api: ClienteApi, lojaId: number, arquivo: ArquivoImportacao) {
  return api<ResultadoImportacao>(`/lojas/${lojaId}/importacoes`, { method: 'POST', body: arquivo })
}

export function listarImportacoes(api: ClienteApi, lojaId: number) {
  return api<Importacao[]>(`/lojas/${lojaId}/importacoes`)
}

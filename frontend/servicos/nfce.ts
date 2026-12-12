import type { ClienteApi } from '~/utils/cliente-api'
import type { ConferenciaNfce, LoteNfce, PreviaNfce, ResultadoNfce } from '~/types/nfce'

/** Corpo do lote: JSON compactado em gzip no navegador (XML comprime muito); sem CompressionStream, JSON puro. */
async function montarCorpo(lote: LoteNfce): Promise<{ body: Blob | string; headers: Record<string, string> }> {
  const json = JSON.stringify(lote)
  if (typeof CompressionStream === 'undefined') {
    return { body: json, headers: { 'Content-Type': 'application/json' } }
  }
  const fluxo = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))
  const body = await new Response(fluxo).blob()
  return { body, headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' } }
}

export async function previaNfce(api: ClienteApi, lojaId: number, lote: LoteNfce) {
  return api<PreviaNfce>(`/lojas/${lojaId}/nfce/previa`, { method: 'POST', ...(await montarCorpo(lote)) })
}

export async function importarNfce(api: ClienteApi, lojaId: number, lote: LoteNfce) {
  return api<ResultadoNfce>(`/lojas/${lojaId}/nfce`, { method: 'POST', ...(await montarCorpo(lote)) })
}

/** O corpo é o próprio .xls, em bytes crus; o tipo vai explícito porque File.type pode vir vazio. */
export function conferirRelatorioNfce(api: ClienteApi, lojaId: number, planilha: File) {
  return api<ConferenciaNfce>(`/lojas/${lojaId}/nfce/conferencia`, {
    method: 'POST',
    body: planilha,
    headers: { 'Content-Type': 'application/vnd.ms-excel' },
  })
}

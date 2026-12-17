import type { UltimoPreco } from '~/types/api'

export interface ErroTraduzido {
  status: number | null
  mensagem: string
  campos: Record<string, string>
}

interface ErroFetch {
  status?: number
  statusCode?: number
  data?: { erro?: string; detalhes?: { campo: string; mensagem: string }[] }
}

/** Converte um erro do $fetch (ofetch) em status, mensagem para o usuário e erros por campo. */
export function traduzirErroApi(erro: unknown): ErroTraduzido {
  const e = (typeof erro === 'object' && erro !== null ? erro : {}) as ErroFetch
  const status = e.status ?? e.statusCode ?? null
  if (status === null) {
    return { status: null, mensagem: 'Sem conexão com o servidor. Tente de novo.', campos: {} }
  }
  // 503 com motivo vem da própria API: serviço externo (como a IA) fora do ar ou sem crédito.
  if (status === 503 && e.data?.erro) {
    return { status, mensagem: e.data.erro, campos: {} }
  }
  if (status >= 500) {
    return { status, mensagem: 'Erro no servidor. Tente de novo.', campos: {} }
  }
  const campos: Record<string, string> = {}
  for (const detalhe of e.data?.detalhes ?? []) campos[detalhe.campo] = detalhe.mensagem
  return { status, mensagem: e.data?.erro ?? 'Erro inesperado.', campos }
}

/** 409 preco_suspeito: o preço está longe do último conhecido (a referência); null se o erro for outro. */
export function lerPrecoSuspeito(erro: unknown): { referencia: UltimoPreco | null } | null {
  const dados = (erro as { data?: { codigo?: string; referencia?: UltimoPreco | null } } | null | undefined)?.data
  return dados?.codigo === 'preco_suspeito' ? { referencia: dados.referencia ?? null } : null
}

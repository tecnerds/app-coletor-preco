export interface OpcoesClienteApi {
  obterToken: () => string | null | undefined
  aoExpirarSessao: () => void
  /** Permite injetar um $fetch alternativo (usado nos testes). */
  fetchBase?: typeof $fetch
}

const ROTAS_PUBLICAS = ['/auth/login', '/auth/cadastro']

export type ClienteApi = ReturnType<typeof criarClienteApi>

export function criarClienteApi({ obterToken, aoExpirarSessao, fetchBase }: OpcoesClienteApi) {
  return (fetchBase ?? $fetch).create({
    baseURL: '/api',
    onRequest({ options }) {
      const token = obterToken()
      if (!token) return
      const cabecalhos = new Headers(options.headers)
      cabecalhos.set('Authorization', `Bearer ${token}`)
      options.headers = cabecalhos
    },
    onResponseError({ request, response }) {
      if (response.status !== 401) return
      const caminho = String(request)
      if (ROTAS_PUBLICAS.some((rota) => caminho.endsWith(rota))) return
      aoExpirarSessao()
    },
  })
}

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ofetch } from 'ofetch'
import { criarClienteApi } from '~/utils/cliente-api'

interface Chamada {
  url: string
  headers: Headers
}

describe('criarClienteApi', () => {
  let chamadas: Chamada[]
  let statusResposta: number
  const aoExpirarSessao = vi.fn()

  beforeEach(() => {
    chamadas = []
    statusResposta = 200
    aoExpirarSessao.mockReset()
  })

  function criar(token: string | null | undefined) {
    const fetchFalso = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      chamadas.push({ url: String(url), headers: new Headers(init?.headers) })
      return new Response(JSON.stringify({ erro: 'x' }), {
        status: statusResposta,
        headers: { 'content-type': 'application/json' },
      })
    })
    return criarClienteApi({
      obterToken: () => token,
      aoExpirarSessao,
      fetchBase: ofetch.create({}, { fetch: fetchFalso as typeof fetch }) as typeof $fetch,
    })
  }

  it('envia o Authorization com Bearer quando há token', async () => {
    await criar('abc')('/lojas')
    expect(chamadas[0]!.url).toBe('/api/lojas')
    expect(chamadas[0]!.headers.get('authorization')).toBe('Bearer abc')
  })

  it('não envia o Authorization sem token', async () => {
    await criar(null)('/lojas')
    expect(chamadas[0]!.headers.has('authorization')).toBe(false)
  })

  it('401 em rota protegida chama aoExpirarSessao', async () => {
    statusResposta = 401
    await expect(criar('abc')('/lojas')).rejects.toMatchObject({ status: 401 })
    expect(aoExpirarSessao).toHaveBeenCalledOnce()
  })

  it.each(['/auth/login', '/auth/cadastro'])('401 em %s não chama aoExpirarSessao', async (rota) => {
    statusResposta = 401
    await expect(criar(null)(rota, { method: 'POST', body: {} })).rejects.toMatchObject({ status: 401 })
    expect(aoExpirarSessao).not.toHaveBeenCalled()
  })

  it('outros erros não chamam aoExpirarSessao', async () => {
    statusResposta = 500
    await expect(criar('abc')('/lojas')).rejects.toMatchObject({ status: 500 })
    expect(aoExpirarSessao).not.toHaveBeenCalled()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { ofetch } from 'ofetch'
import { criarClienteApi } from '~/utils/cliente-api'

describe('criarClienteApi com corpo Blob', () => {
  it('repassa o Blob e os cabeçalhos próprios, somando o Authorization', async () => {
    let init: RequestInit | undefined
    const fetchFalso = vi.fn(async (_url: RequestInfo | URL, i?: RequestInit) => {
      init = i
      return new Response('{}', { headers: { 'content-type': 'application/json' } })
    })
    const api = criarClienteApi({
      obterToken: () => 'abc',
      aoExpirarSessao: vi.fn(),
      fetchBase: ofetch.create({}, { fetch: fetchFalso as typeof fetch }) as typeof $fetch,
    })
    const blob = new Blob([new Uint8Array([31, 139, 8, 0])])

    await api('/lojas/3/nfce', {
      method: 'POST',
      body: blob,
      headers: { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' },
    })

    expect(init?.body).toBe(blob)
    const cab = new Headers(init?.headers)
    expect(cab.get('content-encoding')).toBe('gzip')
    expect(cab.get('content-type')).toBe('application/json')
    expect(cab.get('authorization')).toBe('Bearer abc')
  })
})

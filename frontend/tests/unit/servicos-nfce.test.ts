import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { importarNfce, previaNfce } from '../../servicos/nfce'

const api = vi.fn()
const clienteApi = api as never
const lote = { arquivos: [{ nome: 'pasta/n1.xml', conteudo: '<nfeProc>ação</nfeProc>' }] }

async function descompactar(corpo: Blob) {
  return new Response(corpo.stream().pipeThrough(new DecompressionStream('gzip'))).text()
}

beforeEach(() => {
  api.mockReset()
  api.mockResolvedValue('resposta')
})
afterEach(() => vi.unstubAllGlobals())

describe('servicos/nfce', () => {
  it('previaNfce faz POST /lojas/:id/nfce/previa com o lote em gzip', async () => {
    expect(await previaNfce(clienteApi, 3, lote)).toBe('resposta')
    const [url, opcoes] = api.mock.calls[0]!
    expect(url).toBe('/lojas/3/nfce/previa')
    expect(opcoes.method).toBe('POST')
    expect(opcoes.headers).toEqual({ 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' })
    expect(opcoes.body).toBeInstanceOf(Blob)
    expect(JSON.parse(await descompactar(opcoes.body))).toEqual(lote)
  })

  it('importarNfce faz POST /lojas/:id/nfce com o lote em gzip', async () => {
    await importarNfce(clienteApi, 3, lote)
    const [url, opcoes] = api.mock.calls[0]!
    expect(url).toBe('/lojas/3/nfce')
    expect(opcoes.headers['Content-Encoding']).toBe('gzip')
    expect(JSON.parse(await descompactar(opcoes.body))).toEqual(lote)
  })

  it('sem CompressionStream envia o JSON puro, sem Content-Encoding', async () => {
    vi.stubGlobal('CompressionStream', undefined)
    await previaNfce(clienteApi, 3, lote)
    const [, opcoes] = api.mock.calls[0]!
    expect(opcoes.headers).toEqual({ 'Content-Type': 'application/json' })
    expect(opcoes.body).toBe(JSON.stringify(lote))
  })
})

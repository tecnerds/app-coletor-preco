import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { createApp, defineEventHandler, toWebHandler } from 'h3'
import { afterEach, describe, expect, it } from 'vitest'
import { proxyApi } from '../../server/utils/proxy-api'

let api: Server | undefined

afterEach(async () => {
  api?.closeAllConnections()
  await new Promise((resolve) => api?.close(resolve) ?? resolve(undefined))
  api = undefined
})

// API falsa: como o Express, responde em HTTP/1.1 com Connection e Keep-Alive.
async function subirApiQueEcoa() {
  api = createServer((req, res) => {
    let corpo = ''
    req.setEncoding('utf8')
    req.on('data', (parte) => (corpo += parte))
    req.on('end', () => {
      res.setHeader('content-type', 'application/json')
      res.end(
        JSON.stringify({
          metodo: req.method,
          caminho: req.url,
          autorizacao: req.headers.authorization ?? null,
          corpo,
        }),
      )
    })
  })
  await new Promise<void>((resolve) => api!.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(api.address() as AddressInfo).port}`
}

// No dev, o CLI do Nuxt recebe a resposta do Nitro como Response e a reenvia ao navegador
// (em HTTP/2 quando há HTTPS).
function chamarNuxt(urlApi: string, caminho: string, init?: RequestInit) {
  const app = createApp().use(defineEventHandler((event) => proxyApi(event, urlApi)))
  return toWebHandler(app)(new Request(`http://nuxt${caminho}`, init))
}

describe('proxyApi', () => {
  it('repassa a chamada para a API com o mesmo caminho, que já começa com /api', async () => {
    const resposta = await chamarNuxt(await subirApiQueEcoa(), '/api/health?x=1')

    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({ metodo: 'GET', caminho: '/api/health?x=1' })
  })

  it('repassa método, Authorization e corpo', async () => {
    const resposta = await chamarNuxt(await subirApiQueEcoa(), '/api/lojas', {
      method: 'POST',
      headers: { authorization: 'Bearer abc', 'content-type': 'application/json' },
      body: '{"nome":"Loja 1"}',
    })

    expect(await resposta.json()).toEqual({
      metodo: 'POST',
      caminho: '/api/lojas',
      autorizacao: 'Bearer abc',
      corpo: '{"nome":"Loja 1"}',
    })
  })

  it('não devolve os cabeçalhos de conexão da API, que o HTTP/2 recusa', async () => {
    const resposta = await chamarNuxt(await subirApiQueEcoa(), '/api/health')

    expect(resposta.headers.get('connection')).toBeNull()
    expect(resposta.headers.get('keep-alive')).toBeNull()
  })
})

describe('proxyApi com corpo binário (lote de NFC-e em gzip)', () => {
  it('repassa os bytes e o Content-Encoding sem alterar', async () => {
    let recebido: { encoding?: string; tipo?: string; bytes: Buffer } | undefined
    api = createServer((req, res) => {
      const partes: Buffer[] = []
      req.on('data', (p) => partes.push(p))
      req.on('end', () => {
        recebido = { encoding: req.headers['content-encoding'], tipo: req.headers['content-type'], bytes: Buffer.concat(partes) }
        res.setHeader('content-type', 'application/json')
        res.end('{}')
      })
    })
    await new Promise<void>((resolve) => api!.listen(0, '127.0.0.1', resolve))
    const urlApi = `http://127.0.0.1:${(api.address() as AddressInfo).port}`

    const original = JSON.stringify({ arquivos: [{ nome: 'a.xml', conteudo: '<x>ação</x>'.repeat(500) }] })
    const gzip = await new Response(new Blob([original]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
    const bytes = new Uint8Array(await gzip.arrayBuffer())

    await chamarNuxt(urlApi, '/api/lojas/3/nfce', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'content-encoding': 'gzip' },
      body: bytes,
    })

    expect(recebido?.encoding).toBe('gzip')
    expect(recebido?.tipo).toBe('application/json')
    expect(Buffer.compare(recebido!.bytes, Buffer.from(bytes))).toBe(0)
  })
})

describe('proxyApi com a planilha .xls (bytes crus)', () => {
  it('repassa os bytes e o Content-Type application/vnd.ms-excel sem alterar', async () => {
    let recebido: { tipo?: string; encoding?: string; bytes: Buffer } | undefined
    api = createServer((req, res) => {
      const partes: Buffer[] = []
      req.on('data', (p) => partes.push(p))
      req.on('end', () => {
        recebido = { tipo: req.headers['content-type'], encoding: req.headers['content-encoding'], bytes: Buffer.concat(partes) }
        res.setHeader('content-type', 'application/json')
        res.end('{}')
      })
    })
    await new Promise<void>((resolve) => api!.listen(0, '127.0.0.1', resolve))
    const urlApi = `http://127.0.0.1:${(api.address() as AddressInfo).port}`
    // Bytes que não são texto válido em UTF-8 (cabeçalho OLE2 do .xls) e passam de 64 KB.
    const bytes = new Uint8Array(70_000).map((_, i) => (i * 31 + 0xd0) % 256)

    await chamarNuxt(urlApi, '/api/lojas/3/nfce/conferencia', {
      method: 'POST',
      headers: { 'content-type': 'application/vnd.ms-excel' },
      body: bytes,
    })

    expect(recebido?.tipo).toBe('application/vnd.ms-excel')
    expect(recebido?.encoding).toBeUndefined()
    expect(Buffer.compare(recebido!.bytes, Buffer.from(bytes))).toBe(0)
  })
})

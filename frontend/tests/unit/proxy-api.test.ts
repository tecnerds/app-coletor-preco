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
  it('repassa a chamada para a API sem o prefixo /api', async () => {
    const resposta = await chamarNuxt(await subirApiQueEcoa(), '/api/health?x=1')

    expect(resposta.status).toBe(200)
    expect(await resposta.json()).toMatchObject({ metodo: 'GET', caminho: '/health?x=1' })
  })

  it('repassa método, Authorization e corpo', async () => {
    const resposta = await chamarNuxt(await subirApiQueEcoa(), '/api/lojas', {
      method: 'POST',
      headers: { authorization: 'Bearer abc', 'content-type': 'application/json' },
      body: '{"nome":"Loja 1"}',
    })

    expect(await resposta.json()).toEqual({
      metodo: 'POST',
      caminho: '/lojas',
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

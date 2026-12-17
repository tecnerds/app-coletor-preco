import { proxyRequest, type H3Event } from 'h3'

// Cabeçalhos de conexão (hop-by-hop) valem só entre o Nuxt e a API. Repassados ao navegador,
// quebram a resposta em HTTP/2, que o dev server usa quando roda com HTTPS.
const CABECALHOS_DE_CONEXAO = ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade']

export function proxyApi(event: H3Event, urlApi: string) {
  // A API também responde em /api, então o caminho vai igual.
  const destino = urlApi.replace(/\/+$/, '') + event.path
  return proxyRequest(event, destino, {
    onResponse(event) {
      for (const nome of CABECALHOS_DE_CONEXAO) event.node.res.removeHeader(nome)
    },
  })
}

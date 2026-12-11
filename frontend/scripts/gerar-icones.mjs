// Gera os ícones PNG do app (fundo azul com listras brancas de código de barras).
// Usa só módulos nativos do Node: o deflate vem do zlib e o CRC32 do PNG é calculado aqui.
import { mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const AZUL = [0x15, 0x65, 0xc0]
const BRANCO = [0xff, 0xff, 0xff]
// Larguras relativas (barra, espaço, barra, espaço...) do desenho do código de barras.
const BARRAS = [3, 2, 1, 2, 2, 1, 4, 2, 1, 1, 3, 2, 2, 3, 1, 2, 4, 1, 2, 2, 3]
const MARGEM = 0.22 // fração do lado reservada em cada borda (área segura)

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})

function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) c = TABELA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function bloco(tipo, dados) {
  const tipoEDados = Buffer.concat([Buffer.from(tipo, 'ascii'), dados])
  const comprimento = Buffer.alloc(4)
  comprimento.writeUInt32BE(dados.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(tipoEDados))
  return Buffer.concat([comprimento, tipoEDados, crc])
}

function desenhar(lado) {
  const margem = Math.round(lado * MARGEM)
  const largura = lado - 2 * margem
  const total = BARRAS.reduce((soma, parte) => soma + parte, 0)
  // Para cada coluna, diz se é barra branca (posições pares de BARRAS são barras).
  const coluna = new Array(lado).fill(false)
  let acumulado = 0
  BARRAS.forEach((parte, indice) => {
    const inicio = margem + Math.round((acumulado / total) * largura)
    const fim = margem + Math.round(((acumulado + parte) / total) * largura)
    if (indice % 2 === 0) for (let x = inicio; x < fim; x++) coluna[x] = true
    acumulado += parte
  })
  const topo = margem
  const base = lado - margem
  const linhas = []
  for (let y = 0; y < lado; y++) {
    const linha = Buffer.alloc(1 + lado * 3) // primeiro byte = filtro 0 (sem filtro)
    for (let x = 0; x < lado; x++) {
      const cor = y >= topo && y < base && coluna[x] ? BRANCO : AZUL
      linha.set(cor, 1 + x * 3)
    }
    linhas.push(linha)
  }
  return Buffer.concat(linhas)
}

function gerarPng(lado) {
  const cabecalho = Buffer.alloc(13)
  cabecalho.writeUInt32BE(lado, 0)
  cabecalho.writeUInt32BE(lado, 4)
  cabecalho[8] = 8 // 8 bits por canal
  cabecalho[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('IDAT', deflateSync(desenhar(lado), { level: 9 })),
    bloco('IEND', Buffer.alloc(0)),
  ])
}

const pasta = new URL('../public/icones/', import.meta.url)
mkdirSync(pasta, { recursive: true })
for (const [nome, lado] of [
  ['icone-192.png', 192],
  ['icone-512.png', 512],
  ['apple-touch-icon.png', 180],
]) {
  writeFileSync(new URL(nome, pasta), gerarPng(lado))
  console.log(`${nome} (${lado}x${lado})`)
}

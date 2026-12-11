import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const publico = (caminho: string) => readFileSync(new URL(`../../public/${caminho}`, import.meta.url))
const manifesto = () => JSON.parse(publico('manifest.webmanifest').toString())

function dimensoesPng(arquivo: Buffer) {
  expect(arquivo.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
  return { largura: arquivo.readUInt32BE(16), altura: arquivo.readUInt32BE(20) }
}

describe('PWA mínima', () => {
  it('manifest tem nome, início, exibição, idioma e cores do tema', () => {
    expect(manifesto()).toMatchObject({
      name: 'Coletor de Preço',
      short_name: 'Coletor',
      start_url: '/consultar',
      display: 'standalone',
      lang: 'pt-BR',
      theme_color: '#1565C0',
    })
    expect(manifesto().background_color).toMatch(/^#[0-9A-Fa-f]{6}$/)
  })

  it('manifest referencia ícones 192 e 512 que existem com essas dimensões', () => {
    const icones = manifesto().icons as { src: string; sizes: string; type: string }[]
    expect(icones.map((i) => i.sizes).sort()).toEqual(['192x192', '512x512'])
    for (const icone of icones) {
      expect(icone.type).toBe('image/png')
      const [lado] = icone.sizes.split('x').map(Number)
      expect(dimensoesPng(publico(icone.src.replace(/^\//, '')))).toEqual({ largura: lado, altura: lado })
    }
  })

  it('apple-touch-icon tem 180x180', () => {
    expect(dimensoesPng(publico('icones/apple-touch-icon.png'))).toEqual({ largura: 180, altura: 180 })
  })
})

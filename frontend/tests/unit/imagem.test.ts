import { describe, expect, it } from 'vitest'
import { dimensoesReduzidas, enderecoImagem } from '../../utils/imagem'

describe('enderecoImagem', () => {
  it('passa pelo proxy /api do Nuxt', () => {
    expect(enderecoImagem('/imagens/123.jpg')).toBe('/api/imagens/123.jpg')
  })
})

describe('dimensoesReduzidas', () => {
  it('reduz o lado maior para o limite, mantendo a proporção', () => {
    expect(dimensoesReduzidas(4000, 3000, 1280)).toEqual({ largura: 1280, altura: 960 })
    expect(dimensoesReduzidas(3000, 4000, 1280)).toEqual({ largura: 960, altura: 1280 })
    expect(dimensoesReduzidas(1001, 333, 500)).toEqual({ largura: 500, altura: 166 })
  })

  it('foto menor que o limite fica como está', () => {
    expect(dimensoesReduzidas(800, 600, 1280)).toEqual({ largura: 800, altura: 600 })
  })
})

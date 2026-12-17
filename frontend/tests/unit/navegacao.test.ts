import { describe, expect, it } from 'vitest'
import { itensNavegacao, PAGINA_INICIAL } from '../../utils/navegacao'

describe('itensNavegacao', () => {
  it('na loja própria: Preço, Coleta, Estoque e Perfil, com Preço primeiro', () => {
    expect(itensNavegacao(true).map((i) => [i.titulo, i.para])).toEqual([
      ['Preço', '/consultar'],
      ['Coleta', '/coletar'],
      ['Estoque', '/estoque'],
      ['Perfil', '/perfil'],
    ])
    expect(itensNavegacao(true).every((i) => i.icone && i.titulo)).toBe(true)
  })

  it('em loja concorrente não há estoque: Preço, Coleta e Perfil', () => {
    expect(itensNavegacao(false).map((i) => i.titulo)).toEqual(['Preço', 'Coleta', 'Perfil'])
  })

  it('a página inicial é a consulta de preço', () => {
    expect(PAGINA_INICIAL).toBe('/consultar')
  })
})

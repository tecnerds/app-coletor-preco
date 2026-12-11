import { describe, expect, it } from 'vitest'
import { itensNavegacao, PAGINA_INICIAL } from '../../utils/navegacao'

describe('itensNavegacao', () => {
  it('lista as cinco seções na ordem, com Preço primeiro', () => {
    expect(itensNavegacao.map((i) => [i.titulo, i.para])).toEqual([
      ['Preço', '/consultar'],
      ['Coletar', '/coletar'],
      ['Estoque', '/estoque'],
      ['Histórico', '/historico'],
      ['Perfil', '/perfil'],
    ])
    expect(itensNavegacao.every((i) => i.icone && i.titulo)).toBe(true)
  })

  it('a página inicial é a consulta de preço', () => {
    expect(PAGINA_INICIAL).toBe('/consultar')
  })
})

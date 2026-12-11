import { describe, expect, it } from 'vitest'
import { itensNavegacao } from '../../app/utils/navegacao'

describe('itensNavegacao', () => {
  it('lista as seis seções na ordem, com Consultar logo depois de Coletar', () => {
    expect(itensNavegacao.map((i) => i.para)).toEqual([
      '/coletar',
      '/consultar',
      '/estoque',
      '/produtos',
      '/historico',
      '/perfil',
    ])
    expect(itensNavegacao.every((i) => i.icone && i.titulo)).toBe(true)
  })
})

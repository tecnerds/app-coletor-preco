import { describe, expect, it } from 'vitest'
import { eanValido } from '../../app/utils/ean'

describe('eanValido', () => {
  it.each(['96385074', '036000291452', '7891000100103', '10012345678902'])(
    'aceita o GTIN válido %s',
    (ean) => expect(eanValido(ean)).toBe(true),
  )
  it('rejeita dígito verificador errado', () => {
    expect(eanValido('7891000100104')).toBe(false)
  })
  it('rejeita tamanho inválido', () => {
    expect(eanValido('123456789')).toBe(false)
    expect(eanValido('')).toBe(false)
  })
  it('rejeita caracteres não numéricos', () => {
    expect(eanValido('789100010010a')).toBe(false)
    expect(eanValido('7891000 100103')).toBe(false)
  })
})

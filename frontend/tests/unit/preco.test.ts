import { describe, expect, it } from 'vitest'
import { formatarPreco, normalizarPreco } from '../../app/utils/preco'

describe('normalizarPreco', () => {
  it.each([
    ['12,90', '12.90'],
    ['12.90', '12.90'],
    ['12', '12.00'],
    ['5,5', '5.50'],
    ['1.234,50', '1234.50'],
    ['1.234.567,89', '1234567.89'],
    ['  7,00  ', '7.00'],
    ['0,99', '0.99'],
  ])('converte %s em %s', (entrada, esperado) => {
    expect(normalizarPreco(entrada)).toBe(esperado)
  })

  it.each(['', '   ', '0', '0,00', '-5,00', 'abc', '12,345', '1.234', '1,2,3', '12,5a', '1.234,5,0', ',5'])(
    'rejeita %j',
    (entrada) => expect(normalizarPreco(entrada)).toBeNull(),
  )
})

describe('formatarPreco', () => {
  it('formata em reais', () => {
    expect(formatarPreco('5.89').replace(/\s/g, ' ')).toBe('R$ 5,89')
    expect(formatarPreco('1234.50').replace(/\s/g, ' ')).toBe('R$ 1.234,50')
  })
})

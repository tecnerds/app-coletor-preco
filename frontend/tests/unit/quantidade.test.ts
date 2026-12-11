import { describe, expect, it } from 'vitest'
import { formatarQuantidade, normalizarQuantidade } from '../../app/utils/quantidade'

describe('normalizarQuantidade', () => {
  it.each([
    ['0,112', '0.112'],
    ['0.112', '0.112'],
    ['4', '4.000'],
    ['0,5', '0.500'],
    ['1.234,5', '1234.500'],
    [' 2 ', '2.000'],
  ])('converte "%s" para "%s"', (texto, esperado) => {
    expect(normalizarQuantidade(texto)).toBe(esperado)
  })

  it.each(['', '0', '0,000', '-1', '1,2345', 'abc', '1,2,3', ',5'])('rejeita "%s"', (texto) => {
    expect(normalizarQuantidade(texto)).toBeNull()
  })

  it('aceita zero quando permitido (contagem de inventário)', () => {
    expect(normalizarQuantidade('0', { permitirZero: true })).toBe('0.000')
    expect(normalizarQuantidade('-1', { permitirZero: true })).toBeNull()
  })
})

describe('formatarQuantidade', () => {
  it.each([
    ['0.112', 'KG', '0,112 kg'],
    ['1.500', 'KG', '1,5 kg'],
    ['4.000', 'UN', '4 un'],
    ['-4.000', 'UN', '-4 un'],
    ['1234.000', 'UN', '1.234 un'],
    ['2.000', null, '2'],
  ])('formata "%s" %s como "%s"', (quantidade, unidade, esperado) => {
    expect(formatarQuantidade(quantidade, unidade)).toBe(esperado)
  })
})

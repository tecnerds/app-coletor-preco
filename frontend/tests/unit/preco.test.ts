import { describe, expect, it } from 'vitest'
import { formatarPreco, mascararCentavos, normalizarPreco, partesDoPreco } from '../../utils/preco'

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

describe('mascararCentavos (os dígitos entram pelos centavos, como no caixa)', () => {
  it.each([
    ['1', '0,01'],
    ['15', '0,15'],
    ['1500', '15,00'],
    ['150000', '1.500,00'],
    ['0,001', '0,01'],
    ['15,000', '150,00'],
    ['15,0', '1,50'],
    ['12.90', '12,90'],
    ['R$ 12,90', '12,90'],
    ['12a', '0,12'],
    ['123456789', '123.456,78'],
  ])('%s vira %s', (digitado, mostrado) => {
    expect(mascararCentavos(digitado)).toBe(mostrado)
  })

  it.each(['', 'abc', ',', '0', '0,00', '000'])('%j fica vazio: apagar tudo limpa o campo', (digitado) => {
    expect(mascararCentavos(digitado)).toBe('')
  })

  it('o resultado é aceito por normalizarPreco', () => {
    expect(normalizarPreco(mascararCentavos('1500'))).toBe('15.00')
    expect(normalizarPreco(mascararCentavos('123456789'))).toBe('123456.78')
  })
})

describe('formatarPreco', () => {
  it('formata em reais', () => {
    expect(formatarPreco('5.89').replace(/\s/g, ' ')).toBe('R$ 5,89')
    expect(formatarPreco('1234.50').replace(/\s/g, ' ')).toBe('R$ 1.234,50')
  })
})

describe('partesDoPreco (etiqueta de gôndola: R$ pequeno, centavos no alto)', () => {
  it.each([
    ['15.99', { moeda: 'R$', inteiros: '15', centavos: '99' }],
    ['1234.5', { moeda: 'R$', inteiros: '1.234', centavos: '50' }],
    ['0.99', { moeda: 'R$', inteiros: '0', centavos: '99' }],
    ['7', { moeda: 'R$', inteiros: '7', centavos: '00' }],
  ])('%s', (preco, partes) => {
    expect(partesDoPreco(preco)).toEqual(partes)
  })
})

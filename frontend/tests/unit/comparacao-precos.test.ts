import { describe, expect, it } from 'vitest'
import type { UltimoPreco } from '../../types/api'
import { compararPrecos } from '../../utils/comparacao-precos'

const AQUI = 3
const preco = (lojaId: number, lojaNome: string, valor: string): UltimoPreco => ({
  lojaId,
  lojaNome,
  lojaRede: null,
  preco: valor,
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
})
const atacadao = preco(5, 'Atacadão', '10.99')
const aqui = preco(AQUI, 'Supermercado Vanusa', '11.99')
const carrefour = preco(9, 'Carrefour', '12.49')

describe('compararPrecos', () => {
  it('sem pelo menos dois preços não há o que comparar', () => {
    expect(compararPrecos([], AQUI)).toBeNull()
    expect(compararPrecos([aqui], AQUI)).toBeNull()
  })

  it('ordena do menor para o maior e põe cada loja na faixa, de 0 (menor) a 1 (maior)', () => {
    const comparacao = compararPrecos([carrefour, aqui, atacadao], AQUI)!

    expect(comparacao.itens.map((item) => item.preco.lojaNome)).toEqual(['Atacadão', 'Supermercado Vanusa', 'Carrefour'])
    expect(comparacao.itens.map((item) => item.posicao)).toEqual([0, 0.6667, 1])
    expect(comparacao.itens.map((item) => item.atual)).toEqual([false, true, false])
    expect(comparacao.itens.map((item) => item.menor)).toEqual([true, false, false])
    expect(comparacao).toMatchObject({ menor: '10.99', maior: '12.49' })
  })

  it('diferença de cada loja para o preço desta, em centavos exatos (positivo: mais caro que aqui)', () => {
    const comparacao = compararPrecos([carrefour, aqui, atacadao], AQUI)!

    expect(comparacao.itens.map((item) => item.diferenca)).toEqual(['-1.00', null, '0.50'])
  })

  it('esta loja acima do menor preço: quanto acima e qual loja tem o menor', () => {
    expect(compararPrecos([carrefour, aqui, atacadao], AQUI)!.resumo).toEqual({
      situacao: 'acima',
      diferenca: '1.00',
      lojaMenor: 'Atacadão',
    })
  })

  it('esta loja com o menor preço entre todas, sozinha ou empatada', () => {
    const barato = { ...aqui, preco: '9.90' }
    expect(compararPrecos([carrefour, barato, atacadao], AQUI)!.resumo).toEqual({
      situacao: 'menor',
      lojas: 3,
      empate: false,
    })

    const empatado = { ...aqui, preco: '10.99' }
    expect(compararPrecos([empatado, atacadao], AQUI)!.resumo).toEqual({ situacao: 'menor', lojas: 2, empate: true })
  })

  it('sem preço nesta loja: o menor preço entre as outras', () => {
    const comparacao = compararPrecos([carrefour, atacadao], AQUI)!

    expect(comparacao.resumo).toEqual({ situacao: 'sem_preco', menorPreco: '10.99', lojaMenor: 'Atacadão' })
    expect(comparacao.itens.every((item) => item.diferenca === null && !item.atual)).toBe(true)
  })

  it('todas com o mesmo preço ficam no meio da faixa', () => {
    const comparacao = compararPrecos([{ ...atacadao, preco: '11.99' }, aqui], AQUI)!

    expect(comparacao.itens.map((item) => item.posicao)).toEqual([0.5, 0.5])
    expect(comparacao.itens.map((item) => item.diferenca)).toEqual(['0.00', null])
  })

  it('preços iguais ficam em ordem alfabética, para a lista não pular', () => {
    const comparacao = compararPrecos([preco(9, 'Carrefour', '10.99'), atacadao, aqui], AQUI)!

    expect(comparacao.itens.map((item) => item.preco.lojaNome)).toEqual(['Atacadão', 'Carrefour', 'Supermercado Vanusa'])
    expect(comparacao.itens.map((item) => item.menor)).toEqual([true, true, false])
  })
})

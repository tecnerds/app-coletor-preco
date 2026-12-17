import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ItemSaldo from '~/components/ItemSaldo.vue'
import type { SaldoProduto } from '~/types/estoque'

const base: SaldoProduto = {
  produtoId: 1,
  nome: 'Arroz 5kg',
  ean: '7891000100103',
  unidade: 'UN',
  codigoLoja: '123',
  saldo: '4.000',
  ultimoMovimentoEm: null,
  ultimoInventarioEm: null,
}
const montar = (saldo: Partial<SaldoProduto> = {}) => mountSuspended(ItemSaldo, { props: { saldo: { ...base, ...saldo } } })

describe('ItemSaldo', () => {
  it('mostra nome, EAN e saldo formatado', async () => {
    const texto = (await montar()).text()
    for (const t of ['Arroz 5kg', '7891000100103', '4 un']) expect(texto).toContain(t)
  })

  it('sem EAN mostra o código da loja', async () => {
    const texto = (await montar({ ean: null })).text()
    expect(texto).toContain('Cód. 123')
    expect(texto).not.toContain('null')
  })

  it('saldo fracionado usa vírgula e a unidade em minúsculas', async () => {
    expect((await montar({ saldo: '0.112', unidade: 'KG' })).text()).toContain('0,112 kg')
  })

  it('saldo negativo sem nenhuma contagem mostra Não inventariado, sem o número e sem vermelho', async () => {
    const w = await montar({ saldo: '-30.000' })
    expect(w.find('.saldo').text()).toBe('Não inventariado')
    expect(w.text()).not.toContain('-30')
    expect(w.text()).not.toContain('Sem inventário')
    expect(w.find('.saldo').classes()).not.toContain('text-error')
  })

  it('saldo negativo já contado fica em vermelho e o positivo não', async () => {
    const negativo = await montar({ saldo: '-4.000', ultimoInventarioEm: '2026-12-01T15:00:00.000Z' })
    expect(negativo.find('.saldo').classes()).toContain('text-error')
    expect(negativo.text()).toContain('-4 un')
    expect((await montar()).find('.saldo').classes()).not.toContain('text-error')
  })

  it('mostra a data do último inventário ou Sem inventário', async () => {
    expect((await montar()).text()).toContain('Sem inventário')
    const comData = await montar({ ultimoInventarioEm: '2026-12-01T15:00:00.000Z' })
    expect(comData.text()).toMatch(/Inventário: \d{2}\/\d{2}\/2026/)
    expect(comData.text()).not.toContain('Sem inventário')
  })
})

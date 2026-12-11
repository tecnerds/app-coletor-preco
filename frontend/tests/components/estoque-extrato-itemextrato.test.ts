import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ItemExtratoComponente from '~/components/ItemExtrato.vue'
import type { ItemExtrato } from '~/types/estoque'

const base: ItemExtrato = {
  id: 1,
  lojaId: 3,
  produtoId: 7,
  tipo: 'entrada',
  quantidade: '10.000',
  quantidadeContada: null,
  custoUnitario: null,
  documento: null,
  data: '2026-12-01T15:00:00.000Z',
  importacaoId: null,
  registradoPor: 1,
  criadoEm: '2026-12-01T15:00:00.000Z',
  saldoAcumulado: '14.000',
}
const montar = (item: Partial<ItemExtrato> = {}, unidade: string | null = 'UN') =>
  mountSuspended(ItemExtratoComponente, { props: { item: { ...base, ...item }, unidade } })

describe('ItemExtrato', () => {
  it.each([
    ['entrada', 'Entrada'],
    ['venda', 'Venda'],
    ['inventario', 'Inventário'],
    ['ajuste', 'Ajuste'],
  ] as const)('rotula o tipo %s como %s', async (tipo, rotulo) => {
    expect((await montar({ tipo })).text()).toContain(rotulo)
  })

  it('entrada mostra +quantidade em verde', async () => {
    const w = await montar()
    expect(w.find('.quantidade').text()).toBe('+10 un')
    expect(w.find('.quantidade').classes()).toContain('text-success')
  })

  it('venda mostra a quantidade negativa em vermelho', async () => {
    const w = await montar({ tipo: 'venda', quantidade: '-0.112' }, 'KG')
    expect(w.find('.quantidade').text()).toBe('-0,112 kg')
    expect(w.find('.quantidade').classes()).toContain('text-error')
  })

  it('inventário mostra Contado: X', async () => {
    const w = await montar({ tipo: 'inventario', quantidade: '-2.000', quantidadeContada: '3.000' })
    expect(w.text()).toContain('Contado: 3 un')
    expect((await montar()).text()).not.toContain('Contado')
  })

  it('mostra saldo acumulado, data e documento', async () => {
    const w = await montar({ documento: 'NF 123' })
    expect(w.text()).toContain('Saldo: 14 un')
    expect(w.text()).toMatch(/\d{2}\/12\/2026/)
    expect(w.text()).toContain('NF 123')
  })
})

import { beforeAll, describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ItemColeta from '~/components/ItemColeta.vue'

const coleta = {
  id: 1,
  produtoId: 7,
  lojaId: 3,
  preco: '12.90',
  emPromocao: false,
  coletadoEm: '2026-12-01T17:30:00.000Z',
  coletadoPor: 1,
  origem: 'manual' as const,
  criadoEm: '2026-12-01T17:30:00.000Z',
  produtoNome: 'Leite integral',
  lojaNome: 'Mercado Central',
  coletadoPorNome: 'Ana',
  podeExcluir: true,
}

describe('ItemColeta', () => {
  beforeAll(() => {
    process.env.TZ = 'America/Sao_Paulo'
  })

  it('mostra produto, loja, preço formatado e data e hora', async () => {
    const texto = (await mountSuspended(ItemColeta, { props: { coleta } })).text().replace(/\s/g, ' ')
    expect(texto).toContain('Leite integral')
    expect(texto).toContain('Mercado Central')
    expect(texto).toContain('R$ 12,90')
    expect(texto).toContain('01/12/2026 14:30')
  })

  it('mostra o chip Promoção só quando em promoção', async () => {
    expect((await mountSuspended(ItemColeta, { props: { coleta } })).text()).not.toContain('Promoção')
    const com = await mountSuspended(ItemColeta, { props: { coleta: { ...coleta, emPromocao: true } } })
    expect(com.text()).toContain('Promoção')
  })
})

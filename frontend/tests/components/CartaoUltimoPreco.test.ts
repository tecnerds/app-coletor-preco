import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CartaoUltimoPreco from '~/components/CartaoUltimoPreco.vue'

const base = {
  lojaId: 1,
  lojaNome: 'Mercado Central',
  lojaRede: 'Rede Azul',
  preco: '5.89',
  emPromocao: false,
  coletadoEm: '2026-12-01T12:00:00.000Z',
}

describe('CartaoUltimoPreco', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T15:00:00.000Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('mostra loja, rede, preço formatado e data relativa', async () => {
    const texto = (await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: base } })).text().replace(/\s/g, ' ')
    expect(texto).toContain('Mercado Central')
    expect(texto).toContain('Rede Azul')
    expect(texto).toContain('R$ 5,89')
    expect(texto).toContain('há 3 h')
  })

  it('sem rede, não mostra separador', async () => {
    const wrapper = await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: { ...base, lojaRede: null } } })
    expect(wrapper.text()).not.toContain('·')
  })

  it('mostra o chip Promoção só quando em promoção', async () => {
    const sem = await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: base } })
    expect(sem.text()).not.toContain('Promoção')
    const com = await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: { ...base, emPromocao: true } } })
    expect(com.text()).toContain('Promoção')
  })

  it('com destaque mostra Menor preço', async () => {
    const sem = await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: base } })
    expect(sem.text()).not.toContain('Menor preço')
    const com = await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: base, destaque: true } })
    expect(com.text()).toContain('Menor preço')
  })

  it('com atual mostra o chip Loja atual', async () => {
    const sem = await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: base } })
    expect(sem.text()).not.toContain('Loja atual')
    const com = await mountSuspended(CartaoUltimoPreco, { props: { ultimoPreco: base, atual: true } })
    expect(com.text()).toContain('Loja atual')
  })
})

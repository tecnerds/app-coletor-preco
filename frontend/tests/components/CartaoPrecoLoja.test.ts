import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CartaoPrecoLoja from '~/components/CartaoPrecoLoja.vue'

const produto = {
  id: 7,
  ean: '7894900701517',
  ncm: null,
  nome: 'COCA COLA ZERO PET 2L',
  marca: null,
  unidade: 'UN',
  criadoEm: '2026-01-01T00:00:00.000Z',
}
const preco = {
  lojaId: 1,
  lojaNome: 'Supermercado Vanusa',
  lojaRede: null,
  preco: '11.99',
  emPromocao: false,
  coletadoEm: '2026-12-01T12:00:00.000Z',
}

async function montar(props: Record<string, unknown>) {
  const wrapper = await mountSuspended(CartaoPrecoLoja, { props: { produto, preco, ...props } })
  return { wrapper, texto: wrapper.text().replace(/\s/g, ' ') }
}

describe('CartaoPrecoLoja', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-01T15:00:00.000Z'))
  })
  afterEach(() => vi.useRealTimers())

  it('mostra o produto, o código da loja, o EAN e o preço em destaque', async () => {
    const { wrapper, texto } = await montar({ codigo: '002482' })
    expect(texto).toContain('COCA COLA ZERO PET 2L')
    expect(texto).toContain('Cód. 002482')
    expect(texto).toContain('EAN 7894900701517')
    expect(wrapper.find('[data-testid="preco-loja"]').text().replace(/\s/g, ' ')).toBe('R$ 11,99')
  })

  it('mostra quando o preço foi atualizado', async () => {
    expect((await montar({})).texto).toContain('Atualizado há 3 h')
    expect((await montar({ preco: { ...preco, coletadoEm: '2026-11-20T12:00:00.000Z' } })).texto).toContain(
      'Atualizado em 20/11/2026',
    )
  })

  it('sem código nem EAN, não mostra esses campos', async () => {
    const { texto } = await montar({ produto: { ...produto, ean: null }, codigo: null })
    expect(texto).not.toContain('Cód.')
    expect(texto).not.toContain('EAN')
  })

  it('mostra os selos Promoção e Menor preço só quando indicados', async () => {
    const sem = await montar({})
    expect(sem.texto).not.toContain('Promoção')
    expect(sem.texto).not.toContain('Menor preço')
    const com = await montar({ preco: { ...preco, emPromocao: true }, menorPreco: true })
    expect(com.texto).toContain('Promoção')
    expect(com.texto).toContain('Menor preço')
  })

  it('sem preço nesta loja, avisa em vez de mostrar um valor', async () => {
    const { wrapper, texto } = await montar({ preco: null })
    expect(texto).toContain('Sem preço registrado nesta loja')
    expect(wrapper.find('[data-testid="preco-loja"]').exists()).toBe(false)
    expect(texto).not.toContain('Atualizado')
  })
})

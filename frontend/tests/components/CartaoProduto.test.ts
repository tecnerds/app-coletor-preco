import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import CartaoProduto from '~/components/CartaoProduto.vue'

const produto = { id: 1, ean: '7891000100103', ncm: null, nome: 'Leite', marca: 'Marca X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }

describe('CartaoProduto', () => {
  it('mostra nome, marca, unidade e EAN', async () => {
    const wrapper = await mountSuspended(CartaoProduto, { props: { produto } })
    for (const texto of ['Leite', 'Marca X', 'L', '7891000100103']) expect(wrapper.text()).toContain(texto)
  })

  it('omite marca e unidade ausentes', async () => {
    const wrapper = await mountSuspended(CartaoProduto, { props: { produto: { ...produto, marca: null, unidade: null } } })
    expect(wrapper.text()).toContain('Leite')
    expect(wrapper.text()).not.toContain('null')
  })

  it('ean-nulo: mostra Sem EAN quando o produto não tem EAN', async () => {
    const wrapper = await mountSuspended(CartaoProduto, { props: { produto: { ...produto, ean: null } } })
    expect(wrapper.text()).toContain('Sem EAN')
    expect(wrapper.text()).not.toContain('null')
  })
})

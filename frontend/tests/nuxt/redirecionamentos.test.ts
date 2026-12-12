import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { registerEndpoint } from '@nuxt/test-utils/runtime'

registerEndpoint('/api/lojas', { method: 'GET', handler: () => [] })

const rotaAtual = () => useRouter().currentRoute.value

// A tela Preço abre o produto pela query (?ean= ou ?produto=): ver consultar.test.ts.
describe('endereços antigos levam à tela Preço', () => {
  beforeEach(() => {
    useTokenAcesso().value = 'tok'
    useLojaAtual().definir({ id: 1, nome: 'A', rede: null })
  })

  it('/coletar vai para /consultar', async () => {
    await navigateTo('/coletar')
    await flushPromises()
    expect(rotaAtual().path).toBe('/consultar')
    expect(rotaAtual().query).toEqual({})
  })

  it('/coletar?ean= vai para /consultar com o código', async () => {
    await navigateTo('/coletar?ean=7891000100103')
    await flushPromises()
    expect(rotaAtual().path).toBe('/consultar')
    expect(rotaAtual().query).toEqual({ ean: '7891000100103' })
  })

  it('/produtos/:id vai para /consultar?produto=:id', async () => {
    await navigateTo('/produtos/42')
    await flushPromises()
    expect(rotaAtual().path).toBe('/consultar')
    expect(rotaAtual().query).toEqual({ produto: '42' })
  })

  it('sem loja escolhida, /coletar ainda pede a loja', async () => {
    useLojaAtual().limpar()
    await navigateTo('/coletar')
    await flushPromises()
    expect(rotaAtual().path).toBe('/loja')
  })
})

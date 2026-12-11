import { beforeEach, describe, expect, it } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { registerEndpoint } from '@nuxt/test-utils/runtime'

registerEndpoint('/api/lojas', { method: 'GET', handler: () => [] })

describe('rota /coletar sem loja', () => {
  beforeEach(() => {
    useTokenAcesso().value = 'tok'
    useLojaAtual().limpar()
  })

  it('redireciona para /loja', async () => {
    await navigateTo('/coletar')
    await flushPromises()
    expect(useRouter().currentRoute.value.path).toBe('/loja')
  })

  it('com loja escolhida permanece em /coletar', async () => {
    useLojaAtual().definir({ id: 1, nome: 'A', rede: null })
    await navigateTo('/coletar')
    await flushPromises()
    expect(useRouter().currentRoute.value.path).toBe('/coletar')
  })
})

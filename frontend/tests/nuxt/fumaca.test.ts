import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ColetarPagina from '~/pages/coletar.vue'

describe('fumaça', () => {
  it('monta a página Coletar com a loja atual e a ação Trocar', async () => {
    useLojaAtual().definir({ id: 1, nome: 'Mercado Fumaça', rede: null })
    const componente = await mountSuspended(ColetarPagina)
    expect(componente.text()).toContain('Mercado Fumaça')
    expect(componente.text()).toContain('Trocar')
  })
})

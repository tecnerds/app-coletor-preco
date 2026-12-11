import { describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ProdutosPagina from '~/pages/produtos/index.vue'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)

describe('página /produtos', () => {
  it('foi unificada com a consulta de preço: redireciona para /consultar', async () => {
    useTokenAcesso().value = 'token'
    await mountSuspended(ProdutosPagina, { route: '/produtos' })
    expect(navegarPara).toHaveBeenCalledWith('/consultar', { replace: true })
  })
})

import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended, registerEndpoint } from '@nuxt/test-utils/runtime'

mockNuxtImport('navigateTo', () => vi.fn())

const autorizacoesRecebidas: (string | null)[] = []
registerEndpoint('/api/auth/login', { method: 'POST', handler: () => ({ tokenAcesso: 'tok-real' }) })
registerEndpoint('/api/auth/perfil', {
  method: 'GET',
  handler: (evento) => {
    const autorizacao = evento.node.req.headers.authorization ?? null
    autorizacoesRecebidas.push(autorizacao)
    if (autorizacao !== 'Bearer tok-real') {
      evento.node.res.statusCode = 401
      return { erro: 'Não autenticado' }
    }
    return { id: 1, nome: 'Ana', email: 'ana@x.com', criadoEm: '2026-01-01T00:00:00.000Z' }
  },
})

describe('bug: token perdido entre o login e o perfil', () => {
  it('o perfil é pedido já com o Bearer e o usuário é carregado', async () => {
    let auth!: ReturnType<typeof useAutenticacao>
    const Teste = defineComponent({
      setup() {
        auth = useAutenticacao()
        return () => h('button', { onClick: () => auth.entrar('ana@x.com', 'senha1234') }, 'entrar')
      },
    })
    const wrapper = await mountSuspended(Teste)
    await wrapper.find('button').trigger('click')
    await vi.waitFor(() => expect(autorizacoesRecebidas.length).toBeGreaterThan(0))
    await flushPromises()

    expect(autorizacoesRecebidas[0]).toBe('Bearer tok-real')
    expect(auth.usuario.value).toMatchObject({ nome: 'Ana' })
  })
})

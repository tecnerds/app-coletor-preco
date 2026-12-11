import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { mockNuxtImport, registerEndpoint } from '@nuxt/test-utils/runtime'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)

registerEndpoint('/api/lojas', {
  method: 'GET',
  handler: (evento) => {
    evento.node.res.statusCode = 401
    return { erro: 'Não autenticado' }
  },
})

describe('useLojaAtual', () => {
  beforeEach(() => useLojaAtual().limpar())

  it('começa sem loja', () => {
    const { loja, temLoja } = useLojaAtual()
    expect(loja.value).toBeNull()
    expect(temLoja.value).toBe(false)
  })

  it('definir guarda só id, nome, rede e propria', () => {
    const { loja, temLoja, definir } = useLojaAtual()
    definir({ id: 3, nome: 'Mercado A', rede: 'Rede A', propria: true, cidade: 'SP' } as never)
    expect(loja.value).toEqual({ id: 3, nome: 'Mercado A', rede: 'Rede A', propria: true })
    expect(temLoja.value).toBe(true)
  })

  it('loja-propria: ehPropria só é true com propria true; cookie antigo sem o campo conta como false', () => {
    const { loja, ehPropria, definir } = useLojaAtual()
    expect(ehPropria.value).toBe(false)
    loja.value = { id: 1, nome: 'Antiga', rede: null } as never
    expect(ehPropria.value).toBe(false)
    definir({ id: 1, nome: 'Minha', rede: null, propria: true })
    expect(ehPropria.value).toBe(true)
  })

  it('limpar remove a loja', () => {
    const { loja, definir, limpar } = useLojaAtual()
    definir({ id: 3, nome: 'Mercado A', rede: null })
    limpar()
    expect(loja.value).toBeNull()
  })

  it('compartilha o estado entre chamadas', () => {
    useLojaAtual().definir({ id: 1, nome: 'X', rede: null })
    expect(useLojaAtual().loja.value?.id).toBe(1)
  })
})

describe('plugin de sessão', () => {
  beforeEach(() => {
    navegarPara.mockReset()
    useTokenAcesso().value = null
    useLojaAtual().limpar()
  })

  it('grava o token e a loja nos cookies quando o estado muda', async () => {
    useTokenAcesso().value = 'abc'
    useLojaAtual().definir({ id: 2, nome: 'Loja', rede: null })
    await nextTick()
    expect(useCookie('token_acesso').value).toBe('abc')
    expect(useCookie<{ id: number }>('loja_atual').value?.id).toBe(2)
  })

  it('401 em rota protegida limpa token e loja e vai para /login?expirou=1', async () => {
    useTokenAcesso().value = 'abc'
    useLojaAtual().definir({ id: 2, nome: 'Loja', rede: null })
    await expect(useNuxtApp().$api('/lojas')).rejects.toMatchObject({ status: 401 })
    expect(useTokenAcesso().value).toBeNull()
    expect(useLojaAtual().loja.value).toBeNull()
    expect(navegarPara).toHaveBeenCalledWith('/login?expirou=1')
  })
})

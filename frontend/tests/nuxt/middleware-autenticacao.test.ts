import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { RouteLocationNormalized } from 'vue-router'
import middleware from '~/middleware/autenticacao.global'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn((destino: unknown) => destino) }))
mockNuxtImport('navigateTo', () => navegarPara)

function rota(fullPath: string): RouteLocationNormalized {
  return { path: fullPath.split('?')[0], fullPath } as RouteLocationNormalized
}

describe('middleware de autenticação', () => {
  beforeEach(() => {
    navegarPara.mockClear()
    useTokenAcesso().value = null
  })

  it('sem token em rota privada vai para /login com redirecionar', () => {
    middleware(rota('/produtos?busca=leite'), rota('/'))
    expect(navegarPara).toHaveBeenCalledWith({ path: '/login', query: { redirecionar: '/produtos?busca=leite' } })
  })

  it.each(['/login', '/cadastro'])('sem token em %s deixa passar', (caminho) => {
    expect(middleware(rota(caminho), rota('/'))).toBeUndefined()
    expect(navegarPara).not.toHaveBeenCalled()
  })

  it.each(['/login', '/cadastro'])('com token em %s vai para a página inicial', (caminho) => {
    useTokenAcesso().value = 'tok'
    middleware(rota(caminho), rota('/'))
    expect(navegarPara).toHaveBeenCalledWith('/consultar')
  })

  it('com token em rota privada deixa passar', () => {
    useTokenAcesso().value = 'tok'
    expect(middleware(rota('/produtos'), rota('/'))).toBeUndefined()
    expect(navegarPara).not.toHaveBeenCalled()
  })
})

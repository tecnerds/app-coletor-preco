import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { RouteLocationNormalized } from 'vue-router'
import middleware from '~/middleware/loja-selecionada'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn((destino: unknown) => destino) }))
mockNuxtImport('navigateTo', () => navegarPara)

const rota = { path: '/consultar', fullPath: '/consultar' } as RouteLocationNormalized

describe('middleware loja-selecionada', () => {
  beforeEach(() => {
    navegarPara.mockClear()
    useLojaAtual().limpar()
  })

  it('sem loja vai para /loja', () => {
    middleware(rota, rota)
    expect(navegarPara).toHaveBeenCalledWith('/loja')
  })

  it('com loja deixa passar', () => {
    useLojaAtual().definir({ id: 1, nome: 'A', rede: null })
    expect(middleware(rota, rota)).toBeUndefined()
    expect(navegarPara).not.toHaveBeenCalled()
  })
})

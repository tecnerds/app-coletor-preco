import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import type { RouteLocationNormalized } from 'vue-router'
import middleware from '~/middleware/somente-admin'
import * as autenticacao from '~/servicos/autenticacao'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn((destino: unknown) => destino) }))
mockNuxtImport('navigateTo', () => navegarPara)
vi.mock('~/servicos/autenticacao', () => ({ entrar: vi.fn(), cadastrar: vi.fn(), obterPerfil: vi.fn() }))

const rota = { path: '/usuarios', fullPath: '/usuarios' } as RouteLocationNormalized
const conta = (perfil: 'admin' | 'repositor') => ({ id: 1, nome: 'Ana', email: 'a@x.com', perfil, ativo: true, criadoEm: '' })

describe('middleware somente-admin', () => {
  beforeEach(() => {
    navegarPara.mockClear()
    useState('usuario').value = null
    vi.mocked(autenticacao.obterPerfil).mockReset()
  })

  it('administrador passa', async () => {
    useState('usuario').value = conta('admin')
    expect(await middleware(rota, rota)).toBeUndefined()
    expect(autenticacao.obterPerfil).not.toHaveBeenCalled()
  })

  it('repositor vai para o Perfil', async () => {
    useState('usuario').value = conta('repositor')
    await middleware(rota, rota)
    expect(navegarPara).toHaveBeenCalledWith('/perfil')
  })

  it('depois de recarregar a página, busca o perfil antes de decidir', async () => {
    vi.mocked(autenticacao.obterPerfil).mockResolvedValue(conta('admin'))
    expect(await middleware(rota, rota)).toBeUndefined()
    expect(autenticacao.obterPerfil).toHaveBeenCalledOnce()
  })

  it('sem conseguir o perfil, não abre a tela', async () => {
    vi.mocked(autenticacao.obterPerfil).mockRejectedValue(new TypeError('Failed to fetch'))
    await middleware(rota, rota)
    expect(navegarPara).toHaveBeenCalledWith('/perfil')
  })
})

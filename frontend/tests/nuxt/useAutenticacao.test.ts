import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import * as servico from '~/servicos/autenticacao'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)

vi.mock('~/servicos/autenticacao', () => ({
  entrar: vi.fn(),
  cadastrar: vi.fn(),
  obterPerfil: vi.fn(),
}))

const usuarioAna = {
  id: 1,
  nome: 'Ana',
  email: 'ana@x.com',
  perfil: 'repositor' as const,
  ativo: true,
  criadoEm: '2026-01-01T00:00:00.000Z',
}

describe('useAutenticacao', () => {
  beforeEach(() => {
    vi.mocked(servico.entrar).mockReset().mockResolvedValue({ tokenAcesso: 'tok123' })
    vi.mocked(servico.cadastrar).mockReset().mockResolvedValue(usuarioAna)
    vi.mocked(servico.obterPerfil).mockReset().mockResolvedValue(usuarioAna)
    navegarPara.mockReset()
    const auth = useAutenticacao()
    auth.token.value = null
    auth.usuario.value = null
    useLojaAtual().limpar()
  })

  it('começa deslogado', () => {
    const auth = useAutenticacao()
    expect(auth.estaLogado.value).toBe(false)
    expect(auth.usuario.value).toBeNull()
  })

  it('entrar grava o token e carrega o perfil', async () => {
    const auth = useAutenticacao()
    await auth.entrar('ana@x.com', 'senha1234')
    expect(servico.entrar).toHaveBeenCalledWith(expect.anything(), { email: 'ana@x.com', senha: 'senha1234' })
    expect(auth.token.value).toBe('tok123')
    expect(auth.estaLogado.value).toBe(true)
    expect(auth.usuario.value).toEqual(usuarioAna)
  })

  it('cadastrar faz o cadastro e depois entra', async () => {
    const auth = useAutenticacao()
    await auth.cadastrar({ nome: 'Ana', email: 'ana@x.com', senha: 'senha1234' })
    expect(servico.cadastrar).toHaveBeenCalledWith(expect.anything(), {
      nome: 'Ana',
      email: 'ana@x.com',
      senha: 'senha1234',
    })
    expect(servico.entrar).toHaveBeenCalled()
    expect(auth.estaLogado.value).toBe(true)
  })

  it('carregarPerfil preenche o usuário', async () => {
    const auth = useAutenticacao()
    await auth.carregarPerfil()
    expect(auth.usuario.value).toEqual(usuarioAna)
  })

  it('sair limpa token, usuário e loja atual e vai para /login', async () => {
    const auth = useAutenticacao()
    await auth.entrar('ana@x.com', 'senha1234')
    useLojaAtual().definir({ id: 5, nome: 'Loja', rede: null })
    await auth.sair()
    expect(auth.token.value).toBeFalsy()
    expect(auth.usuario.value).toBeNull()
    expect(useLojaAtual().loja.value).toBeNull()
    expect(navegarPara).toHaveBeenCalledWith('/login')
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import PerfilPagina from '~/pages/perfil.vue'
import * as autenticacao from '~/servicos/autenticacao'
import * as lojas from '~/servicos/lojas'

const { navegarPara, tela } = vi.hoisted(() => ({ navegarPara: vi.fn(), tela: { mobile: false } }))
mockNuxtImport('navigateTo', () => navegarPara)
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/autenticacao', () => ({ entrar: vi.fn(), cadastrar: vi.fn(), obterPerfil: vi.fn() }))
vi.mock('~/servicos/lojas', () => ({ listarLojas: vi.fn(), criarLoja: vi.fn(), obterLoja: vi.fn(), atualizarLoja: vi.fn() }))

const ana = {
  id: 1,
  nome: 'Ana Souza',
  email: 'ana@x.com',
  perfil: 'repositor' as const,
  ativo: true,
  criadoEm: '2026-01-01T00:00:00.000Z',
}

async function montar() {
  const wrapper = await mountSuspended(PerfilPagina, { route: '/perfil' })
  await flushPromises()
  return wrapper
}
const botao = (w: Awaited<ReturnType<typeof montar>>, texto: string) =>
  w.findAllComponents({ name: 'VBtn' }).find((b) => b.text().includes(texto))

describe('página /perfil', () => {
  beforeEach(() => {
    tela.mobile = false
    navegarPara.mockReset()
    useTokenAcesso().value = 'token'
    useState('usuario').value = ana
    useLojaAtual().limpar()
    vi.mocked(autenticacao.obterPerfil).mockReset().mockResolvedValue(ana)
    vi.mocked(lojas.atualizarLoja).mockReset()
  })

  it('Minhas coletas leva ao histórico de preços registrados', async () => {
    const wrapper = await montar()
    const item = wrapper.findAllComponents({ name: 'VListItem' }).find((i) => i.text().includes('Minhas coletas'))!
    expect(item.props('to')).toBe('/historico')
  })

  it('Usuários só aparece para o administrador', async () => {
    const item = (w: Awaited<ReturnType<typeof montar>>) =>
      w.findAllComponents({ name: 'VListItem' }).find((i) => i.text().includes('Usuários'))
    expect(item(await montar())).toBeUndefined()

    useState('usuario').value = { ...ana, perfil: 'admin' }
    expect(item(await montar())!.props('to')).toBe('/usuarios')
  })

  describe('loja própria', () => {
    it('loja concorrente oferece marcar como própria, o que libera o Estoque no menu', async () => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null, propria: false })
      vi.mocked(lojas.atualizarLoja).mockResolvedValue({
        id: 3, nome: 'Mercado Central', rede: null, cidade: null, endereco: null, propria: true, criadoEm: '',
      })
      const wrapper = await montar()

      await botao(wrapper, 'Marcar como loja própria')!.trigger('click')
      await flushPromises()

      expect(lojas.atualizarLoja).toHaveBeenCalledWith(expect.anything(), 3, { propria: true })
      expect(useLojaAtual().ehPropria.value).toBe(true)
      expect(botao(wrapper, 'Marcar como loja própria')).toBeUndefined()
      expect(wrapper.text()).toContain('Loja própria: com estoque')
    })

    it('erro ao marcar mostra a mensagem', async () => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null, propria: false })
      vi.mocked(lojas.atualizarLoja).mockRejectedValue(new TypeError('Failed to fetch'))
      const wrapper = await montar()

      await botao(wrapper, 'Marcar como loja própria')!.trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain('Sem conexão com o servidor')
      expect(useLojaAtual().ehPropria.value).toBe(false)
    })

    it('sem loja, não oferece marcar', async () => {
      const wrapper = await montar()
      expect(botao(wrapper, 'Marcar como loja própria')).toBeUndefined()
    })
  })

  it('mostra nome e e-mail do usuário sem recarregar o perfil', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Ana Souza')
    expect(wrapper.text()).toContain('ana@x.com')
    expect(autenticacao.obterPerfil).not.toHaveBeenCalled()
  })

  it('sem usuário carregado, chama carregarPerfil e mostra os dados', async () => {
    useState('usuario').value = null
    const wrapper = await montar()
    expect(autenticacao.obterPerfil).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Ana Souza')
  })

  it('com loja mostra o nome e a ação Trocar para /loja', async () => {
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: 'Rede Azul' })
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Mercado Central')
    expect(botao(wrapper, 'Trocar')!.props('to')).toBe('/loja')
  })

  it('sem loja mostra Nenhuma loja escolhida', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Nenhuma loja escolhida')
    expect(botao(wrapper, 'Trocar')).toBeUndefined()
  })

  it('Sair limpa a sessão e vai para /login', async () => {
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
    const wrapper = await montar()
    const sair = botao(wrapper, 'Sair')!
    expect(sair.props('color')).toBe('error')
    expect(sair.props('variant')).toBe('tonal')
    await sair.trigger('click')
    await flushPromises()
    expect(useTokenAcesso().value).toBeNull()
    expect(useLojaAtual().loja.value).toBeNull()
    expect(navegarPara).toHaveBeenCalledWith('/login')
  })

  it('o botão Sair ocupa a largura toda só no celular', async () => {
    expect(botao(await montar(), 'Sair')!.props('block')).toBe(false)
    tela.mobile = true
    expect(botao(await montar(), 'Sair')!.props('block')).toBe(true)
  })
})

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import HistoricoPagina from '~/pages/historico.vue'
import * as servico from '~/servicos/coletas'
import type { ColetaDetalhada } from '~/types/api'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)
vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn() }))

const coleta = (id: number, produtoId = id): ColetaDetalhada => ({
  id,
  produtoId,
  lojaId: 3,
  preco: '5.00',
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
  coletadoPor: 1,
  criadoEm: '2026-12-01T10:00:00.000Z',
  produtoNome: `Produto ${id}`,
  lojaNome: 'Mercado Central',
})
const pagina = (inicio: number, n: number) => Array.from({ length: n }, (_, i) => coleta(inicio + i))

async function montar() {
  const wrapper = await mountSuspended(HistoricoPagina, { route: '/historico' })
  await flushPromises()
  return wrapper
}
const botao = (w: Awaited<ReturnType<typeof montar>>, texto: string) => w.findAll('button').find((b) => b.text().includes(texto))

describe('página /historico', () => {
  beforeEach(() => {
    navegarPara.mockReset()
    useTokenAcesso().value = 'token'
    useLojaAtual().limpar()
    vi.mocked(servico.listarColetas).mockReset().mockResolvedValue(pagina(1, 3))
  })

  it('lista as coletas com produto e loja', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Produto 1')
    expect(wrapper.text()).toContain('Produto 3')
    expect(wrapper.text()).toContain('Mercado Central')
  })

  it('é Minhas coletas, aberta pelo Perfil, com Voltar', async () => {
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Minhas coletas')
    const voltar = wrapper.findAllComponents({ name: 'VBtn' }).find((b) => b.text().includes('Voltar'))!
    expect(voltar.props('to')).toBe('/perfil')
  })

  it('tocar numa coleta abre o produto na tela Preço', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValue([coleta(1, 42)])
    const wrapper = await montar()
    await wrapper.find('.v-list-item').trigger('click')
    expect(navegarPara).toHaveBeenCalledWith('/consultar?produto=42')
  })

  it('mostra o estado vazio', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValue([])
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Nenhuma coleta registrada')
  })

  it('Carregar mais só aparece com página cheia e acrescenta os itens', async () => {
    expect(botao(await montar(), 'Carregar mais')).toBeUndefined()
    vi.mocked(servico.listarColetas).mockResolvedValueOnce(pagina(1, 20)).mockResolvedValueOnce(pagina(21, 2))
    const wrapper = await montar()
    await botao(wrapper, 'Carregar mais')!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Produto 22')
    expect(botao(wrapper, 'Carregar mais')).toBeUndefined()
  })

  it('mostra o erro de carregamento', async () => {
    vi.mocked(servico.listarColetas).mockRejectedValue(new TypeError('x'))
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem conexão com o servidor')
  })

  it('o erro oferece Tentar de novo, que recarrega a lista', async () => {
    vi.mocked(servico.listarColetas).mockRejectedValueOnce(new TypeError('x')).mockResolvedValue(pagina(1, 2))
    const wrapper = await montar()
    await botao(wrapper, 'Tentar de novo')!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Produto 2')
    expect(wrapper.text()).not.toContain('Sem conexão com o servidor')
  })

  it('lista vazia mostra o estado vazio', async () => {
    vi.mocked(servico.listarColetas).mockResolvedValue([])
    const wrapper = await montar()
    expect(wrapper.find('.estado-vazio').exists()).toBe(true)
    expect(wrapper.text()).toContain('Nenhuma coleta registrada')
  })

  describe('filtro Só a loja atual', () => {
    it('não aparece sem loja escolhida', async () => {
      const wrapper = await montar()
      expect(wrapper.text()).not.toContain('Só a loja atual')
    })

    it('com loja, alterna o filtro por loja e volta a todas', async () => {
      useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
      const wrapper = await montar()
      expect(wrapper.text()).toContain('Só a loja atual')
      await wrapper.find('input[type="checkbox"]').setValue(true)
      await flushPromises()
      expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { lojaId: 3, limite: 20, deslocamento: 0 })
      await wrapper.find('input[type="checkbox"]').setValue(false)
      await flushPromises()
      expect(servico.listarColetas).toHaveBeenLastCalledWith(expect.anything(), { limite: 20, deslocamento: 0 })
    })
  })
})

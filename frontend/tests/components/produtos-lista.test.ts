import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ProdutosPagina from '~/pages/produtos/index.vue'
import EanManual from '~/components/EanManual.vue'
import * as servico from '~/servicos/produtos'

const { navegarPara, tela } = vi.hoisted(() => ({ navegarPara: vi.fn(), tela: { mobile: false } }))
mockNuxtImport('navigateTo', () => navegarPara)
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))

const EAN = '7891000100103'
const leite = { id: 7, ean: EAN, ncm: null, nome: 'Leite integral', marca: 'Marca X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const arroz = { id: 8, ean: '7891000100202', ncm: null, nome: 'Arroz', marca: null, unidade: 'kg', criadoEm: '2026-01-01T00:00:00.000Z' }

async function montar() {
  const wrapper = await mountSuspended(ProdutosPagina, { route: '/produtos', attachTo: document.body })
  await vi.waitFor(() => expect(servico.buscarProdutos).toHaveBeenCalled())
  await flushPromises()
  return wrapper
}
const botao = (w: Awaited<ReturnType<typeof montar>>, texto: string) =>
  w.findAll('button').find((b) => b.text().includes(texto))

describe('página /produtos', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    tela.mobile = false
    navegarPara.mockReset()
    useTokenAcesso().value = 'token'
    vi.mocked(servico.buscarProdutos).mockReset().mockResolvedValue([leite, arroz])
    vi.mocked(servico.buscarProdutoPorEan).mockReset().mockResolvedValue(leite)
  })

  it('lista os produtos com nome, marca e EAN ao abrir', async () => {
    const wrapper = await montar()
    const texto = wrapper.text()
    for (const parte of ['Leite integral', 'Marca X', EAN, 'Arroz']) expect(texto).toContain(parte)
  })

  it('ean-nulo: produto sem EAN mostra Sem EAN na lista', async () => {
    vi.mocked(servico.buscarProdutos).mockResolvedValue([{ ...arroz, ean: null }])
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem EAN')
    expect(wrapper.text()).not.toContain('EAN null')
  })

  it('o erro oferece Tentar de novo, que refaz a busca', async () => {
    vi.mocked(servico.buscarProdutos).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue([arroz])
    const wrapper = await mountSuspended(ProdutosPagina, { route: '/produtos', attachTo: document.body })
    await vi.waitFor(() => expect(botao(wrapper, 'Tentar de novo')).toBeDefined())
    await botao(wrapper, 'Tentar de novo')!.trigger('click')
    await vi.waitFor(() => expect(wrapper.text()).toContain('Arroz'))
  })

  it('lista vazia mostra o estado vazio', async () => {
    vi.mocked(servico.buscarProdutos).mockResolvedValue([])
    const wrapper = await montar()
    expect(wrapper.find('.estado-vazio').exists()).toBe(true)
  })

  it('clicar num produto leva a /produtos/:id', async () => {
    const wrapper = await montar()
    await wrapper.findAll('.v-list-item').find((i) => i.text().includes('Arroz'))!.trigger('click')
    expect(navegarPara).toHaveBeenCalledWith('/produtos/8')
  })

  it('digitar busca com debounce e usa o texto digitado', async () => {
    const wrapper = await montar()
    vi.mocked(servico.buscarProdutos).mockClear()
    await wrapper.find('input[type="text"]').setValue('arroz')
    expect(servico.buscarProdutos).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(servico.buscarProdutos).toHaveBeenCalledWith(expect.anything(), 'arroz'))
  })

  it('campo de busca é limpável', async () => {
    const wrapper = await montar()
    expect(wrapper.findComponent({ name: 'VTextField' }).props('clearable')).toBe(true)
  })

  it('mostra o estado vazio quando nada é encontrado', async () => {
    vi.mocked(servico.buscarProdutos).mockResolvedValue([])
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Nenhum produto encontrado')
  })

  it('mostra a barra de carregamento enquanto busca', async () => {
    let abrirPorta!: () => void
    const porta = new Promise<void>((r) => (abrirPorta = r))
    vi.mocked(servico.buscarProdutos).mockImplementation(() => porta.then(() => []))
    const wrapper = await mountSuspended(ProdutosPagina, { route: '/produtos' })
    await flushPromises()
    expect(wrapper.find('.carregando-lista').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('Nenhum produto encontrado')
    abrirPorta()
    await vi.waitFor(() => expect(wrapper.find('.carregando-lista').exists()).toBe(false))
    expect(wrapper.text()).toContain('Nenhum produto encontrado')
  })

  it('mostra o erro da busca', async () => {
    vi.mocked(servico.buscarProdutos).mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem conexão com o servidor')
  })

  describe('buscar por código', () => {
    async function abrirDialogo(mobile: boolean) {
      tela.mobile = mobile
      const wrapper = await montar()
      await botao(wrapper, 'Buscar por código')!.trigger('click')
      await flushPromises()
      return wrapper
    }

    it('abre o EanManual num modal no notebook e em tela cheia no celular', async () => {
      const notebook = await abrirDialogo(false)
      expect(notebook.findComponent(EanManual).exists()).toBe(true)
      expect(notebook.findComponent({ name: 'VDialog' }).props('fullscreen')).toBe(false)
      document.body.innerHTML = ''
      const celular = await abrirDialogo(true)
      expect(celular.findComponent({ name: 'VDialog' }).props('fullscreen')).toBe(true)
    })

    it('encontrou: fecha e leva a /produtos/:id', async () => {
      const wrapper = await abrirDialogo(false)
      wrapper.findComponent(EanManual).vm.$emit('buscar', EAN)
      await flushPromises()
      expect(servico.buscarProdutoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(navegarPara).toHaveBeenCalledWith('/produtos/7')
    })

    it('EAN inválido mostra o erro no campo', async () => {
      const wrapper = await abrirDialogo(false)
      wrapper.findComponent(EanManual).vm.$emit('buscar', '123')
      await flushPromises()
      expect(wrapper.findComponent(EanManual).props('erro')).toBe('Código de barras inválido')
      expect(navegarPara).not.toHaveBeenCalled()
    })

    it('404: mostra Produto não cadastrado e Cadastrar na coleta leva a /coletar?ean=', async () => {
      vi.mocked(servico.buscarProdutoPorEan).mockRejectedValue({ status: 404, data: { erro: 'x' } })
      const wrapper = await abrirDialogo(false)
      wrapper.findComponent(EanManual).vm.$emit('buscar', EAN)
      await flushPromises()
      expect(document.body.textContent).toContain('Produto não cadastrado')
      const cadastrar = wrapper.findAllComponents({ name: 'VBtn' }).find((b) => b.text().includes('Cadastrar na coleta'))!
      expect(cadastrar.props('to')).toBe(`/coletar?ean=${EAN}`)
    })
  })
})

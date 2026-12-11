import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ColetarPagina from '~/pages/coletar.vue'
import LeitorCodigoBarras from '~/components/LeitorCodigoBarras.vue'
import * as produtos from '~/servicos/produtos'
import * as coletas from '~/servicos/coletas'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))
vi.mock('~/servicos/coletas', () => ({ criarColeta: vi.fn(), listarColetas: vi.fn() }))
vi.mock('vue-qrcode-reader', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    QrcodeStream: defineComponent({ name: 'QrcodeStreamFalso', setup: () => () => h('div') }),
    setZXingModuleOverrides: vi.fn(),
  }
})
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/x.wasm' }))

const EAN = '7891000100103'
const produto = { id: 7, ean: EAN, nome: 'Leite integral', marca: 'Marca X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const erroHttp = (status: number) => ({ status, data: { erro: 'x' } })

type Wrapper = Awaited<ReturnType<typeof mountSuspended>>

async function montar(mobile: boolean) {
  tela.mobile = mobile
  const wrapper = await mountSuspended(ColetarPagina, { route: '/coletar', attachTo: document.body })
  await flushPromises()
  return wrapper
}
const botao = (w: Wrapper, texto: string) => w.findAll('button').find((b) => b.text().includes(texto))
const botaoComLink = (w: Wrapper, destino: string) =>
  w.findAllComponents({ name: 'VBtn' }).find((b) => b.props('to') === destino)
const campoEan = (w: Wrapper) => w.find('input[inputmode="numeric"]')
const campoPreco = (w: Wrapper) => w.find('input[inputmode="decimal"]')

async function digitarEan(w: Wrapper, ean: string) {
  await campoEan(w).setValue(ean)
  await campoEan(w).trigger('keydown.enter')
  await flushPromises()
}

describe('página /coletar', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.mocked(produtos.buscarProdutoPorEan).mockReset().mockResolvedValue(produto)
    vi.mocked(produtos.criarProduto).mockReset().mockResolvedValue(produto)
    vi.mocked(coletas.criarColeta).mockReset().mockResolvedValue({} as never)
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: 'Rede Azul' })
  })

  it('mostra a loja atual num chip com a ação Trocar para /loja', async () => {
    const wrapper = await montar(false)
    expect(wrapper.find('.v-chip').text()).toContain('Mercado Central')
    expect(botaoComLink(wrapper, '/loja')!.text()).toContain('Trocar')
  })

  describe('com ?ean= na rota', () => {
    async function montarComEan(ean: string) {
      tela.mobile = false
      useTokenAcesso().value = 'token' // senão o middleware global redireciona para o login
      const wrapper = await mountSuspended(ColetarPagina, { route: `/coletar?ean=${ean}`, attachTo: document.body })
      await flushPromises()
      return wrapper
    }

    it('busca o produto ao montar e depois limpa a query', async () => {
      const wrapper = await montarComEan(EAN)
      expect(produtos.buscarProdutoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.text()).toContain('Leite integral')
      await vi.waitFor(() => expect(useRoute().query.ean).toBeUndefined())
    })

    it('EAN inválido na query mostra o erro e também limpa a query', async () => {
      const wrapper = await montarComEan('123')
      expect(produtos.buscarProdutoPorEan).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('Código de barras inválido')
      await vi.waitFor(() => expect(useRoute().query.ean).toBeUndefined())
    })

    it('sem ?ean= não busca nada', async () => {
      await montar(false)
      expect(produtos.buscarProdutoPorEan).not.toHaveBeenCalled()
    })
  })

  describe('notebook', () => {
    it('mostra o campo de EAN em foco e o botão Usar webcam, sem Escanear código', async () => {
      const wrapper = await montar(false)
      await vi.waitFor(() => expect(document.activeElement).toBe(campoEan(wrapper).element))
      expect(botao(wrapper, 'Usar webcam')).toBeDefined()
      expect(botao(wrapper, 'Escanear código')).toBeUndefined()
    })

    it('Usar webcam abre o leitor num diálogo modal de ~560px', async () => {
      const wrapper = await montar(false)
      await botao(wrapper, 'Usar webcam')!.trigger('click')
      await flushPromises()
      const dialogo = wrapper.findComponent({ name: 'VDialog' })
      expect(dialogo.props('fullscreen')).toBe(false)
      expect(Number(dialogo.props('maxWidth'))).toBe(560)
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(true)
    })

    it('fluxo completo: Enter no EAN, produto encontrado, salvar, snackbar, reinício e foco no EAN', async () => {
      const wrapper = await montar(false)
      await digitarEan(wrapper, EAN)

      expect(produtos.buscarProdutoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.text()).toContain('Leite integral')
      expect(botaoComLink(wrapper, '/produtos/7')!.text()).toContain('Ver preços nas lojas')

      await campoPreco(wrapper).setValue('12,90')
      await wrapper.find('input[type="checkbox"]').setValue(true)
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(coletas.criarColeta).toHaveBeenCalledWith(expect.anything(), {
        produtoId: 7,
        lojaId: 3,
        preco: '12.90',
        emPromocao: true,
      })
      expect(document.body.textContent).toContain('Preço salvo')
      expect(wrapper.text()).not.toContain('Leite integral')
      await vi.waitFor(() => expect(document.activeElement).toBe(campoEan(wrapper).element))
    })

    it('EAN inválido mostra o erro e não chama a API', async () => {
      const wrapper = await montar(false)
      await digitarEan(wrapper, '123')
      expect(wrapper.text()).toContain('Código de barras inválido')
      expect(produtos.buscarProdutoPorEan).not.toHaveBeenCalled()
    })

    it('produto novo: aviso, cadastro e depois o preço', async () => {
      vi.mocked(produtos.buscarProdutoPorEan).mockRejectedValue(erroHttp(404))
      const wrapper = await montar(false)
      await digitarEan(wrapper, EAN)

      expect(wrapper.text()).toContain('Produto não cadastrado')
      const nome = wrapper.findAll('input').find((i) => i.attributes('readonly') === undefined && !i.attributes('inputmode'))!
      await nome.setValue('Leite integral')
      await wrapper.find('form').trigger('submit')
      await flushPromises()

      expect(produtos.criarProduto).toHaveBeenCalledWith(expect.anything(), {
        ean: EAN,
        nome: 'Leite integral',
        marca: null,
        unidade: null,
      })
      expect(campoPreco(wrapper).exists()).toBe(true)
      expect(wrapper.text()).toContain('Leite integral')
    })

    it('erro de rede aparece num alerta que pode ser fechado', async () => {
      vi.mocked(produtos.buscarProdutoPorEan).mockRejectedValue(new TypeError('Failed to fetch'))
      const wrapper = await montar(false)
      await digitarEan(wrapper, EAN)
      expect(wrapper.text()).toContain('Sem conexão com o servidor')
      await wrapper.find('.v-alert .v-alert__close button').trigger('click')
      await flushPromises()
      expect(wrapper.text()).not.toContain('Sem conexão com o servidor')
    })
  })

  describe('celular', () => {
    it('mostra o botão Escanear código e o link Digitar o código, sem o campo de EAN', async () => {
      const wrapper = await montar(true)
      expect(botao(wrapper, 'Escanear código')).toBeDefined()
      expect(botao(wrapper, 'Digitar o código')).toBeDefined()
      expect(botao(wrapper, 'Usar webcam')).toBeUndefined()
      expect(campoEan(wrapper).exists()).toBe(false)
    })

    it('Digitar o código mostra o campo de EAN', async () => {
      const wrapper = await montar(true)
      await botao(wrapper, 'Digitar o código')!.trigger('click')
      expect(campoEan(wrapper).exists()).toBe(true)
    })

    it('Escanear código abre o leitor em tela cheia; o código detectado fecha e busca', async () => {
      const wrapper = await montar(true)
      expect(botao(wrapper, 'Escanear código')!.classes()).toContain('v-btn--size-x-large')
      await botao(wrapper, 'Escanear código')!.trigger('click')
      await flushPromises()
      expect(wrapper.findComponent({ name: 'VDialog' }).props('fullscreen')).toBe(true)

      wrapper.findComponent(LeitorCodigoBarras).vm.$emit('detectado', EAN)
      await flushPromises()
      expect(produtos.buscarProdutoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
      expect(wrapper.text()).toContain('Leite integral')
    })

    it('"Digitar o código" dentro do leitor fecha o diálogo e mostra o campo de EAN', async () => {
      const wrapper = await montar(true)
      await botao(wrapper, 'Escanear código')!.trigger('click')
      await flushPromises()
      wrapper.findComponent(LeitorCodigoBarras).vm.$emit('usar-manual')
      await flushPromises()
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
      expect(campoEan(wrapper).exists()).toBe(true)
    })

    it('depois de salvar a câmera não reabre sozinha', async () => {
      const wrapper = await montar(true)
      await botao(wrapper, 'Digitar o código')!.trigger('click')
      await digitarEan(wrapper, EAN)
      await campoPreco(wrapper).setValue('5')
      await wrapper.find('form').trigger('submit')
      await flushPromises()
      expect(document.body.textContent).toContain('Preço salvo')
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
    })
  })
})

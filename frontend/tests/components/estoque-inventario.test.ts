import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import InventarioPagina from '~/pages/estoque/inventario.vue'
import * as produtos from '~/servicos/produtos'
import * as movimentos from '~/servicos/movimentos'
import * as estoque from '~/servicos/estoque'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))
vi.mock('~/servicos/estoque', () => ({ obterSaldo: vi.fn() }))
vi.mock('~/servicos/movimentos', () => ({
  registrarEntrada: vi.fn(),
  registrarInventario: vi.fn(),
  registrarAjuste: vi.fn(),
}))
vi.mock('vue-qrcode-reader', async () => {
  const { defineComponent, h } = await import('vue')
  return {
    QrcodeStream: defineComponent({ name: 'QrcodeStreamFalso', setup: () => () => h('div') }),
    setZXingModuleOverrides: vi.fn(),
  }
})
vi.mock('zxing-wasm/reader/zxing_reader.wasm?url', () => ({ default: '/x.wasm' }))

const EAN = '7891000100103'
const produto = { id: 7, ean: EAN, nome: 'Leite integral', marca: 'Marca X', ncm: null, unidade: 'UN', criadoEm: '2026-01-01T00:00:00.000Z' }
const semEan = { id: 8, ean: null, nome: 'Pão a granel', marca: null, ncm: null, unidade: 'KG', criadoEm: '2026-01-01T00:00:00.000Z' }
const saldo = (extra = {}) => ({
  produtoId: 7, nome: 'Leite integral', ean: EAN, unidade: 'UN', codigoLoja: null,
  saldo: '4.000', ultimoMovimentoEm: null, ultimoInventarioEm: null, ...extra,
})

type Wrapper = VueWrapper

async function montar(mobile: boolean) {
  tela.mobile = mobile
  useTokenAcesso().value = 'token'
  const wrapper = await mountSuspended(InventarioPagina, { route: '/estoque/inventario', attachTo: document.body })
  await flushPromises()
  return wrapper
}
const botao = (w: Wrapper, texto: string) => w.findAll('button').find((b) => b.text().includes(texto))
const campoEan = (w: Wrapper) => w.find('input[inputmode="numeric"]')
const campoQuantidade = (w: Wrapper) => w.find('input[inputmode="decimal"]')

async function digitarEan(w: Wrapper, ean: string) {
  await campoEan(w).setValue(ean)
  await campoEan(w).trigger('keydown.enter')
  await flushPromises()
}

describe('página /estoque/inventario', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.mocked(produtos.buscarProdutoPorEan).mockReset().mockResolvedValue(produto)
    vi.mocked(produtos.buscarProdutos).mockReset().mockResolvedValue([produto, semEan])
    vi.mocked(estoque.obterSaldo).mockReset().mockResolvedValue(saldo())
    vi.mocked(movimentos.registrarInventario).mockReset().mockResolvedValue({} as never)
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
  })

  it('produto vendido sem nunca ter sido contado aparece como Não inventariado, e não com saldo negativo', async () => {
    vi.mocked(estoque.obterSaldo).mockResolvedValue(saldo({ saldo: '-30.000' }))
    const wrapper = await montar(false)
    await digitarEan(wrapper, EAN)
    expect(wrapper.text()).toContain('Não inventariado')
    expect(wrapper.text()).not.toContain('-30')
    await campoQuantidade(wrapper).setValue('50')
    expect(wrapper.text()).not.toContain('Diferença')
  })

  it('tem um botão de voltar para /estoque', async () => {
    const wrapper = await montar(false)
    expect(wrapper.findAllComponents({ name: 'VBtn' }).some((b) => b.props('to') === '/estoque')).toBe(true)
  })

  describe('notebook', () => {
    it('mostra o EAN em foco e Usar webcam', async () => {
      const wrapper = await montar(false)
      await vi.waitFor(() => expect(document.activeElement).toBe(campoEan(wrapper).element))
      expect(botao(wrapper, 'Usar webcam')).toBeDefined()
      expect(botao(wrapper, 'Escanear código')).toBeUndefined()
    })

    it('fluxo: EAN → saldo e diferença → salvar → snackbar → foco no EAN', async () => {
      const wrapper = await montar(false)
      await digitarEan(wrapper, EAN)

      expect(wrapper.text()).toContain('Leite integral')
      expect(wrapper.text()).toContain('Saldo no sistema: 4 un')
      await vi.waitFor(() => expect(document.activeElement).toBe(campoQuantidade(wrapper).element))

      await campoQuantidade(wrapper).setValue('6')
      expect(wrapper.text()).toContain('Diferença: +2 un')

      await botao(wrapper, 'Salvar contagem')!.trigger('click')
      await flushPromises()

      expect(movimentos.registrarInventario).toHaveBeenCalledWith(expect.anything(), 3, { produtoId: 7, quantidadeContada: '6.000' })
      expect(document.body.textContent).toContain('Contagem salva')
      expect(wrapper.text()).not.toContain('Saldo no sistema')
      await vi.waitFor(() => expect(document.activeElement).toBe(campoEan(wrapper).element))
    })

    it('quantidade inválida mostra o erro e não chama a API', async () => {
      const wrapper = await montar(false)
      await digitarEan(wrapper, EAN)
      await campoQuantidade(wrapper).setValue('abc')
      await botao(wrapper, 'Salvar contagem')!.trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('Quantidade inválida')
      expect(movimentos.registrarInventario).not.toHaveBeenCalled()
    })

    it('produto não cadastrado mostra o aviso', async () => {
      vi.mocked(produtos.buscarProdutoPorEan).mockRejectedValue({ status: 404, data: { erro: 'x' } })
      const wrapper = await montar(false)
      await digitarEan(wrapper, EAN)
      expect(wrapper.text()).toContain('Produto não cadastrado')
    })

    it('loja não própria mostra a mensagem com link para /estoque', async () => {
      vi.mocked(estoque.obterSaldo).mockRejectedValue({ status: 422, data: { erro: 'Estoque só existe para loja própria' } })
      const wrapper = await montar(false)
      await digitarEan(wrapper, EAN)
      expect(wrapper.find('.v-alert').text()).toContain('Estoque só existe para loja própria')
      expect(wrapper.find('.v-alert').findAllComponents({ name: 'VBtn' }).some((b: VueWrapper<any>) => b.props('to') === '/estoque')).toBe(true)
    })
  })

  describe('buscar por nome', () => {
    it('lista os resultados, mostra "Sem EAN" e escolher um abre a contagem', async () => {
      const wrapper = await montar(false)
      await wrapper.find('input[type="search"]').setValue('pão')
      await wrapper.find('input[type="search"]').trigger('keydown.enter')
      await flushPromises()

      expect(produtos.buscarProdutos).toHaveBeenCalledWith(expect.anything(), 'pão')
      expect(wrapper.text()).toContain('Sem EAN')
      const item = wrapper.findAll('.v-list-item').find((i) => i.text().includes('Pão a granel'))!
      vi.mocked(estoque.obterSaldo).mockResolvedValue(saldo({ produtoId: 8, nome: 'Pão a granel', ean: null, unidade: 'KG', saldo: '0.100' }))
      await item.trigger('click')
      await flushPromises()

      expect(estoque.obterSaldo).toHaveBeenCalledWith(expect.anything(), 3, 8)
      expect(wrapper.text()).toContain('Saldo no sistema: 0,1 kg')
      expect(wrapper.text()).toContain('Sem EAN')
    })
  })

  describe('celular', () => {
    it('mostra Escanear código e Digitar o código, sem o campo de EAN', async () => {
      const wrapper = await montar(true)
      expect(botao(wrapper, 'Escanear código')).toBeDefined()
      expect(botao(wrapper, 'Digitar o código')).toBeDefined()
      expect(campoEan(wrapper).exists()).toBe(false)
    })

    it('depois de salvar não reabre a câmera nem foca o EAN', async () => {
      const wrapper = await montar(true)
      await botao(wrapper, 'Digitar o código')!.trigger('click')
      await digitarEan(wrapper, EAN)
      await campoQuantidade(wrapper).setValue('4')
      await botao(wrapper, 'Salvar contagem')!.trigger('click')
      await flushPromises()
      expect(document.body.textContent).toContain('Contagem salva')
      expect(wrapper.findComponent({ name: 'LeitorCodigoBarras' }).exists()).toBe(false)
    })
  })
})

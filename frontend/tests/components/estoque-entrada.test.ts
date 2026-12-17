import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, type VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import EntradaPagina from '~/pages/estoque/entrada.vue'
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
  const wrapper = await mountSuspended(EntradaPagina, { route: '/estoque/entrada', attachTo: document.body })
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

describe('página /estoque/entrada', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    vi.mocked(produtos.buscarProdutoPorEan).mockReset().mockResolvedValue(produto)
    vi.mocked(produtos.buscarProdutos).mockReset().mockResolvedValue([produto, semEan])
    vi.mocked(estoque.obterSaldo).mockReset().mockResolvedValue(saldo())
    vi.mocked(movimentos.registrarEntrada).mockReset().mockResolvedValue({} as never)
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
  })

  it('tem botão de voltar para /estoque e o EAN em foco no notebook', async () => {
    const wrapper = await montar(false)
    expect(wrapper.findAllComponents({ name: 'VBtn' }).some((b) => b.props('to') === '/estoque')).toBe(true)
    await vi.waitFor(() => expect(document.activeElement).toBe(campoEan(wrapper).element))
  })

  it('fluxo: EAN → saldo → quantidade, custo e documento → salvar → snackbar → foco no EAN', async () => {
    const wrapper = await montar(false)
    await digitarEan(wrapper, EAN)
    expect(wrapper.text()).toContain('Saldo no sistema: 4 un')

    await wrapper.find('input[aria-label="Quantidade"], input[inputmode="decimal"]').setValue('10')
    // O custo usa a mesma máscara do preço: 250 é R$ 2,50.
    await wrapper.findComponent({ name: 'CampoPreco' }).find('input').setValue('250')
    const documento = wrapper.findAll('input').find((i) => !i.attributes('inputmode') && i.attributes('type') !== 'search')!
    await documento.setValue('NF 123')
    expect(wrapper.text()).toContain('R$')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(movimentos.registrarEntrada).toHaveBeenCalledWith(expect.anything(), 3, {
      produtoId: 7, quantidade: '10.000', custoUnitario: '2.50', documento: 'NF 123',
    })
    expect(document.body.textContent).toContain('Entrada registrada')
    expect(wrapper.text()).not.toContain('Saldo no sistema')
    await vi.waitFor(() => expect(document.activeElement).toBe(campoEan(wrapper).element))
  })

  it('quantidade inválida mostra o erro', async () => {
    const wrapper = await montar(false)
    await digitarEan(wrapper, EAN)
    await wrapper.find('input[inputmode="decimal"]').setValue('0')
    await wrapper.find('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Quantidade inválida')
    expect(movimentos.registrarEntrada).not.toHaveBeenCalled()
  })

  it('produto sem EAN escolhido pela busca por nome', async () => {
    const wrapper = await montar(false)
    await wrapper.find('input[type="search"]').setValue('pão')
    await wrapper.find('input[type="search"]').trigger('keydown.enter')
    await flushPromises()
    await wrapper.findAll('.v-list-item').find((i) => i.text().includes('Pão a granel'))!.trigger('click')
    await flushPromises()
    expect(estoque.obterSaldo).toHaveBeenCalledWith(expect.anything(), 3, 8)
    expect(wrapper.text()).toContain('Sem EAN')
  })

  it('loja não própria mostra a mensagem com link para /estoque', async () => {
    vi.mocked(estoque.obterSaldo).mockRejectedValue({ status: 422, data: { erro: 'Estoque só existe para loja própria' } })
    const wrapper = await montar(false)
    await digitarEan(wrapper, EAN)
    expect(wrapper.find('.v-alert').text()).toContain('Estoque só existe para loja própria')
    expect(wrapper.find('.v-alert').findAllComponents({ name: 'VBtn' }).some((b: VueWrapper<any>) => b.props('to') === '/estoque')).toBe(true)
  })

  it('celular: Escanear código e Digitar o código, sem o campo de EAN', async () => {
    const wrapper = await montar(true)
    expect(botao(wrapper, 'Escanear código')).toBeDefined()
    expect(campoEan(wrapper).exists()).toBe(false)
  })
})

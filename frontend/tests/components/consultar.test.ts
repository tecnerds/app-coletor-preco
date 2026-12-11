import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import ConsultarPagina from '~/pages/consultar.vue'
import CartaoUltimoPreco from '~/components/CartaoUltimoPreco.vue'
import LeitorCodigoBarras from '~/components/LeitorCodigoBarras.vue'
import * as produtos from '~/servicos/produtos'

const { tela } = vi.hoisted(() => ({ tela: { mobile: false } }))
mockNuxtImport('useDisplay', () => () => ({ mobile: ref(tela.mobile) }))
vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
  consultarPrecoPorEan: vi.fn(),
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
const OUTRO_EAN = '7891000315507'
const produto = { id: 7, ean: EAN, ncm: null, nome: 'Leite integral', marca: 'Marca X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const preco = (lojaId: number, lojaNome: string, valor: string, emPromocao = false) => ({
  lojaId,
  lojaNome,
  lojaRede: null,
  preco: valor,
  emPromocao,
  coletadoEm: '2026-12-01T10:00:00.000Z',
})
const consulta = {
  produto,
  precos: [preco(5, 'Atacadão', '4.49', true), preco(3, 'Mercado Central', '4.99'), preco(9, 'Carrefour', '5.29')],
}
const erroHttp = (status: number) => ({ status, data: { erro: 'x' } })

type Wrapper = Awaited<ReturnType<typeof mountSuspended>>

async function montar(mobile: boolean) {
  tela.mobile = mobile
  const wrapper = await mountSuspended(ConsultarPagina, { route: '/consultar', attachTo: document.body })
  await flushPromises()
  return wrapper
}
const texto = (w: Wrapper) => w.text().replace(/\s/g, ' ')
const botao = (w: Wrapper, rotulo: string) => w.findAll('button').find((b) => b.text().includes(rotulo))
const botaoComLink = (w: Wrapper, destino: string) =>
  w.findAllComponents({ name: 'VBtn' }).find((b) => b.props('to') === destino)
const campoEan = (w: Wrapper) => w.find('input[inputmode="numeric"]')
const cartoes = (w: Wrapper) => w.findAllComponents(CartaoUltimoPreco)

async function biparEan(w: Wrapper, ean: string) {
  await campoEan(w).setValue(ean)
  await campoEan(w).trigger('keydown.enter')
  await flushPromises()
}

describe('página /consultar', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    useTokenAcesso().value = 'token' // senão o middleware global redireciona para o login
    vi.mocked(produtos.consultarPrecoPorEan).mockReset().mockResolvedValue(consulta)
    useLojaAtual().definir({ id: 3, nome: 'Mercado Central', rede: null })
  })

  describe('notebook', () => {
    it('mostra o campo de EAN em foco e o botão Usar webcam, sem Escanear código', async () => {
      const wrapper = await montar(false)
      expect(wrapper.text()).toContain('Consultar preço')
      await vi.waitFor(() => expect(document.activeElement).toBe(campoEan(wrapper).element))
      expect(botao(wrapper, 'Usar webcam')).toBeDefined()
      expect(botao(wrapper, 'Escanear código')).toBeUndefined()
    })

    it('ao bipar mostra o produto e os preços por loja, o menor em destaque e a loja atual marcada', async () => {
      const wrapper = await montar(false)
      await biparEan(wrapper, EAN)

      expect(produtos.consultarPrecoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.text()).toContain('Leite integral')
      expect(texto(wrapper)).toContain('R$ 4,49')
      expect(cartoes(wrapper).map((c) => c.props('ultimoPreco').lojaNome)).toEqual(['Atacadão', 'Mercado Central', 'Carrefour'])
      expect(cartoes(wrapper).map((c) => c.props('destaque'))).toEqual([true, false, false])
      expect(cartoes(wrapper).map((c) => c.props('atual'))).toEqual([false, true, false])
    })

    it('o campo continua pronto para o próximo código, que substitui o resultado', async () => {
      const wrapper = await montar(false)
      await biparEan(wrapper, EAN)
      expect((campoEan(wrapper).element as HTMLInputElement).value).toBe('')

      vi.mocked(produtos.consultarPrecoPorEan).mockResolvedValue({
        produto: { ...produto, id: 8, ean: OUTRO_EAN, nome: 'Arroz 5kg' },
        precos: [],
      })
      await biparEan(wrapper, OUTRO_EAN)

      expect(wrapper.text()).toContain('Arroz 5kg')
      expect(wrapper.text()).not.toContain('Leite integral')
    })

    it('produto sem coleta avisa que ainda não há preço', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockResolvedValue({ produto, precos: [] })
      const wrapper = await montar(false)
      await biparEan(wrapper, EAN)
      expect(cartoes(wrapper)).toHaveLength(0)
      expect(wrapper.text()).toContain('Nenhum preço coletado ainda')
    })

    it('oferece Coletar preço deste produto, levando à coleta com o EAN', async () => {
      const wrapper = await montar(false)
      await biparEan(wrapper, EAN)
      expect(botaoComLink(wrapper, `/coletar?ean=${EAN}`)!.text()).toContain('Coletar preço')
    })

    it('EAN não cadastrado mostra o aviso e o atalho para cadastrar na coleta', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(erroHttp(404))
      const wrapper = await montar(false)
      await biparEan(wrapper, EAN)
      expect(wrapper.text()).toContain('Produto não cadastrado')
      expect(wrapper.text()).toContain(EAN)
      expect(botaoComLink(wrapper, `/coletar?ean=${EAN}`)!.text()).toContain('Cadastrar na coleta')
    })

    it('EAN inválido mostra o erro e não chama a API', async () => {
      const wrapper = await montar(false)
      await biparEan(wrapper, '123')
      expect(wrapper.text()).toContain('Código de barras inválido')
      expect(produtos.consultarPrecoPorEan).not.toHaveBeenCalled()
    })

    it('erro de rede aparece num alerta que pode ser fechado', async () => {
      vi.mocked(produtos.consultarPrecoPorEan).mockRejectedValue(new TypeError('Failed to fetch'))
      const wrapper = await montar(false)
      await biparEan(wrapper, EAN)
      expect(wrapper.text()).toContain('Sem conexão com o servidor')
      await wrapper.find('.v-alert .v-alert__close button').trigger('click')
      await flushPromises()
      expect(wrapper.text()).not.toContain('Sem conexão com o servidor')
    })

    it('funciona sem loja escolhida, sem marcar loja atual', async () => {
      useLojaAtual().limpar()
      const wrapper = await montar(false)
      await biparEan(wrapper, EAN)
      expect(cartoes(wrapper)).toHaveLength(3)
      expect(cartoes(wrapper).every((c) => !c.props('atual'))).toBe(true)
    })
  })

  describe('celular', () => {
    it('mostra Escanear código e Digitar o código, sem o campo de EAN', async () => {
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

    it('Escanear código abre o leitor em tela cheia; o código detectado fecha e consulta', async () => {
      const wrapper = await montar(true)
      await botao(wrapper, 'Escanear código')!.trigger('click')
      await flushPromises()
      expect(wrapper.findComponent({ name: 'VDialog' }).props('fullscreen')).toBe(true)

      wrapper.findComponent(LeitorCodigoBarras).vm.$emit('detectado', EAN)
      await flushPromises()
      expect(produtos.consultarPrecoPorEan).toHaveBeenCalledWith(expect.anything(), EAN)
      expect(wrapper.findComponent(LeitorCodigoBarras).exists()).toBe(false)
      expect(wrapper.text()).toContain('Leite integral')
      // Pronto para bipar o próximo sem voltar de tela.
      expect(botao(wrapper, 'Escanear código')).toBeDefined()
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
  })
})

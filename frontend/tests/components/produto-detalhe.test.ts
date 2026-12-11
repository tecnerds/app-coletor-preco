import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import DetalhePagina from '~/pages/produtos/[id].vue'
import CartaoUltimoPreco from '~/components/CartaoUltimoPreco.vue'
import * as servico from '~/servicos/produtos'

const { navegarPara } = vi.hoisted(() => ({ navegarPara: vi.fn() }))
mockNuxtImport('navigateTo', () => navegarPara)
vi.mock('~/servicos/produtos', () => ({
  buscarProdutos: vi.fn(),
  buscarProdutoPorEan: vi.fn(),
  criarProduto: vi.fn(),
  obterProduto: vi.fn(),
  listarUltimosPrecos: vi.fn(),
}))

const EAN = '7891000100103'
const leite = { id: 7, ean: EAN, ncm: null, nome: 'Leite integral', marca: 'Marca X', unidade: 'L', criadoEm: '2026-01-01T00:00:00.000Z' }
const preco = (lojaId: number, lojaNome: string, valor: string) => ({
  lojaId,
  lojaNome,
  lojaRede: null,
  preco: valor,
  emPromocao: false,
  coletadoEm: '2026-12-01T10:00:00.000Z',
})

async function montar(id = 7) {
  const wrapper = await mountSuspended(DetalhePagina, { route: `/produtos/${id}` })
  await flushPromises()
  return wrapper
}
const botaoComLink = (w: Awaited<ReturnType<typeof montar>>, destino: string) =>
  w.findAllComponents({ name: 'VBtn' }).find((b) => b.props('to') === destino)

describe('página /produtos/:id', () => {
  beforeEach(() => {
    useTokenAcesso().value = 'token'
    vi.mocked(servico.obterProduto).mockReset().mockResolvedValue(leite)
    vi.mocked(servico.listarUltimosPrecos).mockReset().mockResolvedValue([preco(1, 'Mercado A', '4.50'), preco(2, 'Mercado B', '5.90')])
  })

  it('mostra os dados do produto', async () => {
    const wrapper = await montar()
    for (const t of ['Leite integral', 'Marca X', 'L', EAN]) expect(wrapper.text()).toContain(t)
    expect(servico.obterProduto).toHaveBeenCalledWith(expect.anything(), 7)
  })

  it('lista os preços por loja e destaca só o primeiro (o mais barato)', async () => {
    const wrapper = await montar()
    const cartoes = wrapper.findAllComponents(CartaoUltimoPreco)
    expect(cartoes.map((c) => c.props('ultimoPreco').lojaNome)).toEqual(['Mercado A', 'Mercado B'])
    expect(cartoes.map((c) => !!c.props('destaque'))).toEqual([true, false])
  })

  it('usa duas colunas (md 5 e md 7) que empilham no celular', async () => {
    const wrapper = await montar()
    const colunas = wrapper.findAllComponents({ name: 'VCol' })
    expect(colunas.map((c) => [c.props('cols'), c.props('md')])).toEqual([
      ['12', '5'],
      ['12', '7'],
    ])
  })

  it('sem coletas mostra Sem coletas ainda', async () => {
    vi.mocked(servico.listarUltimosPrecos).mockResolvedValue([])
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem coletas ainda')
  })

  it('ean-nulo: sem EAN mostra Sem EAN e não oferece coletar por EAN', async () => {
    vi.mocked(servico.obterProduto).mockResolvedValue({ ...leite, ean: null })
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem EAN')
    expect(wrapper.text()).not.toContain('Coletar preço deste produto')
  })

  it('Coletar preço deste produto leva a /coletar?ean=', async () => {
    const wrapper = await montar()
    const botao = botaoComLink(wrapper, `/coletar?ean=${EAN}`)!
    expect(botao.text()).toContain('Coletar preço deste produto')
  })

  it('404 mostra Produto não encontrado e um botão de voltar para a consulta de preço', async () => {
    vi.mocked(servico.obterProduto).mockRejectedValue({ status: 404, data: { erro: 'x' } })
    const wrapper = await montar(99)
    expect(wrapper.find('.v-alert').text()).toContain('Produto não encontrado')
    expect(botaoComLink(wrapper, '/consultar')!.text()).toContain('Voltar')
    expect(wrapper.findAllComponents(CartaoUltimoPreco)).toHaveLength(0)
  })

  it('erro de rede mostra a mensagem', async () => {
    vi.mocked(servico.obterProduto).mockRejectedValue(new TypeError('Failed to fetch'))
    const wrapper = await montar()
    expect(wrapper.text()).toContain('Sem conexão com o servidor')
  })
})

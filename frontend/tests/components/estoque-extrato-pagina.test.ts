import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ExtratoPagina from '~/pages/estoque/[produtoId].vue'
import * as estoque from '~/servicos/estoque'
import type { ItemExtrato, SaldoProduto } from '~/types/estoque'

vi.mock('~/servicos/estoque', () => ({ listarSaldos: vi.fn(), obterExtrato: vi.fn(), obterSaldo: vi.fn() }))

const produto: SaldoProduto = {
  produtoId: 7,
  nome: 'Leite integral',
  ean: '7891000100103',
  unidade: 'UN',
  codigoLoja: '77',
  saldo: '5.000',
  ultimoMovimentoEm: null,
  ultimoInventarioEm: null,
}
const item = (id: number, extra: Partial<ItemExtrato> = {}): ItemExtrato => ({
  id,
  lojaId: 3,
  produtoId: 7,
  tipo: 'venda',
  quantidade: '-1.000',
  quantidadeContada: null,
  custoUnitario: null,
  documento: `Doc ${id}`,
  data: '2026-12-01T15:00:00.000Z',
  importacaoId: null,
  registradoPor: 1,
  criadoEm: '2026-12-01T15:00:00.000Z',
  saldoAcumulado: '4.000',
  ...extra,
})
const pagina = (inicio: number, n: number) => Array.from({ length: n }, (_, i) => item(inicio + i))

async function montar(id: number | string = 7) {
  const wrapper = await mountSuspended(ExtratoPagina, { route: `/estoque/${id}` })
  await flushPromises()
  return wrapper
}
type Wrapper = Awaited<ReturnType<typeof montar>>
const botao = (w: Wrapper, texto: string) =>
  w.findAllComponents({ name: 'VBtn' }).find((b) => b.text().includes(texto))

describe('página /estoque/:produtoId', () => {
  beforeEach(() => {
    useTokenAcesso().value = 'token'
    useLojaAtual().definir({ id: 3, nome: 'Minha Loja', rede: null, propria: true })
    vi.mocked(estoque.obterSaldo).mockReset().mockResolvedValue(produto)
    vi.mocked(estoque.obterExtrato).mockReset().mockResolvedValue([item(2, { saldoAcumulado: '4.000' }), item(1, { tipo: 'entrada', quantidade: '5.000', saldoAcumulado: '5.000' })])
  })

  it('o cabeçalho mostra nome, EAN e o saldo atual (saldoAcumulado do primeiro item)', async () => {
    const wrapper = await montar()
    const cabecalho = wrapper.find('.cabecalho-produto').text()
    for (const t of ['Leite integral', '7891000100103', '4 un']) expect(cabecalho).toContain(t)
    expect(estoque.obterSaldo).toHaveBeenCalledWith(expect.anything(), 3, 7)
  })

  it('negativo sem nenhuma contagem: o cabeçalho diz Não inventariado', async () => {
    vi.mocked(estoque.obterSaldo).mockResolvedValue({ ...produto, saldo: '-30.000' })
    vi.mocked(estoque.obterExtrato).mockResolvedValue([item(2, { saldoAcumulado: '-30.000' })])
    const cabecalho = (await montar()).find('.cabecalho-produto')
    expect(cabecalho.text()).toContain('Não inventariado')
    expect(cabecalho.text()).not.toContain('-30')
    expect(cabecalho.find('.text-error').exists()).toBe(false)
  })

  it('negativo já contado: o cabeçalho mostra o número em vermelho', async () => {
    vi.mocked(estoque.obterSaldo).mockResolvedValue({ ...produto, saldo: '-3.000', ultimoInventarioEm: '2026-12-01T15:00:00.000Z' })
    vi.mocked(estoque.obterExtrato).mockResolvedValue([item(2, { saldoAcumulado: '-3.000' })])
    expect((await montar()).find('.cabecalho-produto .text-error').text()).toBe('-3 un')
  })

  it('sem EAN o cabeçalho mostra o código da loja', async () => {
    vi.mocked(estoque.obterSaldo).mockResolvedValue({ ...produto, ean: null })
    expect((await montar()).find('.cabecalho-produto').text()).toContain('Cód. 77')
  })

  it('lista o extrato com um ItemExtrato por linha', async () => {
    const wrapper = await montar()
    expect(wrapper.findAllComponents({ name: 'ItemExtrato' })).toHaveLength(2)
    expect(wrapper.text()).toContain('Venda')
    expect(wrapper.text()).toContain('Entrada')
  })

  it('sem movimentos mostra o estado vazio', async () => {
    vi.mocked(estoque.obterExtrato).mockResolvedValue([])
    expect((await montar()).text()).toContain('Nenhum movimento neste produto')
  })

  it('Voltar leva a /estoque', async () => {
    expect(botao(await montar(), 'Voltar')!.props('to')).toBe('/estoque')
  })

  it('Carregar mais acrescenta a próxima página', async () => {
    vi.mocked(estoque.obterExtrato).mockResolvedValueOnce(pagina(1, 30)).mockResolvedValueOnce([item(99, { documento: 'Doc 99' })])
    const wrapper = await montar()
    await botao(wrapper, 'Carregar mais')!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('Doc 99')
    expect(botao(wrapper, 'Carregar mais')).toBeUndefined()
  })

  it('produto inexistente mostra Produto não encontrado', async () => {
    vi.mocked(estoque.obterSaldo).mockRejectedValue({ status: 404, data: { erro: 'x' } })
    expect((await montar(99)).text()).toContain('Produto não encontrado')
  })

  it('mostra o erro de carregamento', async () => {
    vi.mocked(estoque.obterExtrato).mockRejectedValue(new TypeError('x'))
    expect((await montar()).text()).toContain('Sem conexão com o servidor')
  })
})

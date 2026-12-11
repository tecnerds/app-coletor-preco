import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as estoque from '~/servicos/estoque'
import type { ItemExtrato, SaldoProduto } from '~/types/estoque'

vi.mock('~/servicos/estoque', () => ({ listarSaldos: vi.fn(), obterExtrato: vi.fn(), obterSaldo: vi.fn() }))

const saldo: SaldoProduto = {
  produtoId: 7,
  nome: 'Leite',
  ean: null,
  unidade: 'UN',
  codigoLoja: '77',
  saldo: '5.000',
  ultimoMovimentoEm: null,
  ultimoInventarioEm: null,
}
const item = (id: number, saldoAcumulado = '1.000'): ItemExtrato => ({
  id,
  lojaId: 3,
  produtoId: 7,
  tipo: 'venda',
  quantidade: '-1.000',
  quantidadeContada: null,
  custoUnitario: null,
  documento: null,
  data: '2026-12-01T10:00:00.000Z',
  importacaoId: null,
  registradoPor: 1,
  criadoEm: '2026-12-01T10:00:00.000Z',
  saldoAcumulado,
})
const pagina = (inicio: number, n: number) => Array.from({ length: n }, (_, i) => item(inicio + i))

describe('useExtrato', () => {
  beforeEach(() => {
    useLojaAtual().definir({ id: 3, nome: 'Minha Loja', rede: null, propria: true })
    vi.mocked(estoque.obterSaldo).mockReset().mockResolvedValue(saldo)
    vi.mocked(estoque.obterExtrato).mockReset().mockResolvedValue([])
  })

  it('carregar busca o produto e a primeira página do extrato (limite 30)', async () => {
    vi.mocked(estoque.obterExtrato).mockResolvedValue(pagina(1, 2))
    const x = useExtrato()
    const promessa = x.carregar(7)
    expect(x.carregando.value).toBe(true)
    await promessa
    expect(x.carregando.value).toBe(false)
    expect(estoque.obterSaldo).toHaveBeenCalledWith(expect.anything(), 3, 7)
    expect(estoque.obterExtrato).toHaveBeenCalledWith(expect.anything(), 3, 7, { limite: 30, deslocamento: 0 })
    expect(x.produto.value?.nome).toBe('Leite')
    expect(x.itens.value).toHaveLength(2)
  })

  it('o saldo atual é o saldoAcumulado do primeiro item; sem movimentos usa o saldo do produto', async () => {
    vi.mocked(estoque.obterExtrato).mockResolvedValue([item(2, '4.000'), item(1, '5.000')])
    const x = useExtrato()
    await x.carregar(7)
    expect(x.saldoAtual.value).toBe('4.000')
    vi.mocked(estoque.obterExtrato).mockResolvedValue([])
    await x.carregar(7)
    expect(x.saldoAtual.value).toBe('5.000')
  })

  it('carregar mais acrescenta a próxima página só com página cheia', async () => {
    vi.mocked(estoque.obterExtrato).mockResolvedValueOnce(pagina(1, 30)).mockResolvedValueOnce(pagina(31, 1))
    const x = useExtrato()
    await x.carregar(7)
    expect(x.temMais.value).toBe(true)
    await x.carregarMais()
    expect(estoque.obterExtrato).toHaveBeenLastCalledWith(expect.anything(), 3, 7, { limite: 30, deslocamento: 30 })
    expect(x.itens.value).toHaveLength(31)
    expect(x.temMais.value).toBe(false)
  })

  it('id inválido marca naoEncontrado sem chamar a API', async () => {
    const x = useExtrato()
    await x.carregar(Number('abc'))
    expect(x.naoEncontrado.value).toBe(true)
    expect(estoque.obterSaldo).not.toHaveBeenCalled()
  })

  it('404 marca naoEncontrado', async () => {
    vi.mocked(estoque.obterSaldo).mockRejectedValue({ status: 404, data: { erro: 'x' } })
    const x = useExtrato()
    await x.carregar(7)
    expect(x.naoEncontrado.value).toBe(true)
  })

  it('mostra o erro traduzido', async () => {
    vi.mocked(estoque.obterExtrato).mockRejectedValue(new TypeError('x'))
    const x = useExtrato()
    await x.carregar(7)
    expect(x.erro.value).toContain('Sem conexão com o servidor')
  })
})

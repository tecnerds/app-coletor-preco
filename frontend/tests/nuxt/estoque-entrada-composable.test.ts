import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as produtos from '~/servicos/produtos'
import * as movimentos from '~/servicos/movimentos'
import * as estoque from '~/servicos/estoque'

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

const EAN = '7891000100103'
const produto = { id: 7, ean: EAN, nome: 'Leite', marca: null, ncm: null, unidade: 'UN', criadoEm: '2026-01-01T00:00:00.000Z' }
const saldo = {
  produtoId: 7, nome: 'Leite', ean: EAN, unidade: 'UN', codigoLoja: null,
  saldo: '4.000', ultimoMovimentoEm: null, ultimoInventarioEm: null,
}
const erroHttp = (status: number, data: unknown = { erro: 'x' }) => ({ status, data })

describe('useEntradaEstoque', () => {
  beforeEach(() => {
    vi.mocked(produtos.buscarProdutoPorEan).mockReset().mockResolvedValue(produto)
    vi.mocked(estoque.obterSaldo).mockReset().mockResolvedValue(saldo)
    vi.mocked(movimentos.registrarEntrada).mockReset().mockResolvedValue({} as never)
    useLojaAtual().definir({ id: 3, nome: 'Mercado A', rede: null })
  })

  async function comProduto() {
    const e = useEntradaEstoque()
    await e.buscarPorEan(EAN)
    return e
  }

  it('busca produto e saldo como o inventário', async () => {
    const e = await comProduto()
    expect(e.etapa.value).toBe('produto_encontrado')
    expect(e.saldo.value).toEqual(saldo)
  })

  it('quantidade inválida ou zero grava erro e não chama a API', async () => {
    const e = await comProduto()
    expect(await e.salvarEntrada({ quantidade: '0', custo: '', documento: '' })).toBe(false)
    expect(e.erros.value.quantidade).toBe('Quantidade inválida')
    expect(movimentos.registrarEntrada).not.toHaveBeenCalled()
  })

  it('custo inválido grava erro', async () => {
    const e = await comProduto()
    expect(await e.salvarEntrada({ quantidade: '2', custo: 'abc', documento: '' })).toBe(false)
    expect(e.erros.value.custoUnitario).toBe('Custo inválido')
  })

  it('registra só a quantidade quando custo e documento estão vazios', async () => {
    const e = await comProduto()
    expect(await e.salvarEntrada({ quantidade: '2,5', custo: ' ', documento: ' ' })).toBe(true)
    expect(movimentos.registrarEntrada).toHaveBeenCalledWith(expect.anything(), 3, { produtoId: 7, quantidade: '2.500' })
    expect(e.etapa.value).toBe('inicial')
  })

  it('envia custo normalizado e documento sem espaços', async () => {
    const e = await comProduto()
    await e.salvarEntrada({ quantidade: '10', custo: '2,5', documento: ' NF 123 ' })
    expect(movimentos.registrarEntrada).toHaveBeenCalledWith(expect.anything(), 3, {
      produtoId: 7, quantidade: '10.000', custoUnitario: '2.50', documento: 'NF 123',
    })
  })

  it('erro da API volta a produto_encontrado com a mensagem', async () => {
    vi.mocked(movimentos.registrarEntrada).mockRejectedValue(erroHttp(500))
    const e = await comProduto()
    expect(await e.salvarEntrada({ quantidade: '1', custo: '', documento: '' })).toBe(false)
    expect(e.etapa.value).toBe('produto_encontrado')
    expect(e.mensagemErro.value).toBe('Erro no servidor. Tente de novo.')
  })
})
